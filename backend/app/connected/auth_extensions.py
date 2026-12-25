"""Verified-phone enrollment, OTP login and password recovery.
Only an account owner who knows their password can enroll/change a phone.
Verification codes are checked by the provider, not generated or stored here.
"""
import hashlib, re, secrets
from typing import Literal
from fastapi import APIRouter, Request, HTTPException, Depends
from fastapi.security import HTTPBearer
from pydantic import BaseModel, Field
from .db import *
from .security import actor, verify_password, password_hash, session, token_hash
from . import providers
from .api import throttle
from .validation import fail

router=APIRouter(prefix="/auth",tags=["Phone verification"])
bearer=Depends(HTTPBearer(auto_error=False))
Role=Literal["customer","partner","rider","admin"]

class Start(BaseModel):
    role:Role
    phone:str=Field(min_length=8,max_length=20)
    purpose:Literal["login","reset","enroll"]
    password:str|None=Field(default=None,max_length=128)
class Verify(BaseModel):
    challenge_id:str=Field(min_length=32,max_length=100)
    code:str=Field(pattern=r"^[0-9]{4,10}$")
    new_password:str|None=Field(default=None,min_length=8,max_length=128)

def phone_number(raw):
    phone=re.sub(r"[\s()-]","",raw)
    if re.fullmatch(r"[6-9]\d{9}",phone):phone="+91"+phone
    if not re.fullmatch(r"\+[1-9]\d{7,14}",phone):raise HTTPException(422,"Use a valid mobile number with country code")
    return phone

@router.get("/phone",dependencies=[bearer])
def phone_status(request:Request):
    with transaction() as db:
        user=actor(db,request); p=one(db,"SELECT phone,verified_at FROM verified_phones WHERE user_id=?",(user["id"],))
        return {"verified":bool(p),"masked":("••••"+p["phone"][-4:]) if p else None,"enabled":providers.otp_enabled()}

@router.post("/otp/start")
def otp_start(body:Start,request:Request):
    throttle(request,"otp-start",8)
    if not providers.otp_enabled():raise HTTPException(503,"SMS verification is not configured")
    phone=phone_number(body.phone); digest=hashlib.sha256(phone.encode()).hexdigest()
    challenge=secrets.token_urlsafe(32); t=now()
    with transaction(True) as db:
        db.execute("DELETE FROM otp_challenges WHERE expires<?",(t-24*60*60*1000,))
        last=one(db,"SELECT COUNT(*) n, MAX(created_at) latest FROM otp_challenges WHERE phone_digest=? AND created_at>?",(digest,t-3600000))
        if last["n"]>=5 or (last["latest"] and t-last["latest"]<60000):raise HTTPException(429,"Please wait before requesting another code")
        if body.purpose=="enroll":
            u=actor(db,request,body.role)
            if not body.password or not verify_password(body.password,u["password"]):raise HTTPException(403,"Re-enter your current password")
            existing=one(db,"SELECT user_id FROM verified_phones WHERE phone=?",(phone,))
            if existing and existing["user_id"]!=u["id"]:raise HTTPException(409,"Phone cannot be enrolled")
        else:
            # Unknown recipients are not sent SMS. A matching generic response avoids account enumeration.
            u=one(db,"SELECT u.* FROM verified_phones p JOIN users u ON u.id=p.user_id WHERE p.phone=? AND u.role=? AND u.blocked=0",(phone,body.role))
        uid=u["id"] if u else None
        db.execute("UPDATE otp_challenges SET used=1 WHERE phone_digest=? AND used=0",(digest,))
        db.execute("INSERT INTO otp_challenges(id,user_id,role,phone_digest,phone,purpose,expires,created_at) VALUES(?,?,?,?,?,?,?,?)",
                   (challenge,uid,body.role,digest,phone,body.purpose,t+5*60*1000,t))
    if uid is not None:
        result=providers.verify_api("Verifications",{"To":phone,"Channel":"sms"})
        sid=result.get("sid","")
        if not re.fullmatch(r"VE[a-fA-F0-9]{32}",sid) or result.get("status")!="pending":raise HTTPException(502,"Verification could not be started")
        with transaction(True) as db:db.execute("UPDATE otp_challenges SET provider_sid=? WHERE id=? AND used=0",(sid,challenge))
    return {"challenge_id":challenge,"expires_in":300,"message":"If eligible, a verification code was requested."}

@router.post("/otp/verify")
def otp_verify(body:Verify,request:Request):
    throttle(request,"otp-verify",20)
    if not providers.otp_enabled():raise HTTPException(503,"SMS verification is not configured")
    with transaction(True) as db:
        c=one(db,"SELECT * FROM otp_challenges WHERE id=?",(body.challenge_id,))
        if not c or c["purpose"] not in ("enroll","login","reset") or c["used"] or c["expires"]<now() or c["attempts"]>=5:raise HTTPException(400,"Invalid or expired verification")
        if c["purpose"]=="enroll":
            u=actor(db,request,c["role"])
            if u["id"]!=c["user_id"]:raise HTTPException(404,"Verification not found")
        if c["purpose"]=="reset" and not body.new_password:raise HTTPException(422,"Enter a new password")
        db.execute("UPDATE otp_challenges SET attempts=attempts+1 WHERE id=?",(c["id"],))
    if not c["user_id"] or not c["provider_sid"]:raise HTTPException(400,"Invalid or expired verification")
    verified=providers.verify_api("VerificationCheck",{"VerificationSid":c["provider_sid"],"Code":body.code})
    if verified.get("status")!="approved" or verified.get("sid")!=c["provider_sid"] or verified.get("to")!=c["phone"]:
        raise HTTPException(400,"Invalid or expired verification")
    with transaction(True) as db:
        # Single consumption even if two requests race.
        if not db.execute("UPDATE otp_challenges SET used=1 WHERE id=? AND used=0 AND expires>?",(c["id"],now())).rowcount:raise HTTPException(409,"Verification already used or expired")
        u=one(db,"SELECT * FROM users WHERE id=? AND role=? AND blocked=0",(c["user_id"],c["role"]))
        if not u:raise HTTPException(400,"Account unavailable")
        if c["purpose"]=="enroll":
            current=actor(db,request,c["role"])
            if current["id"]!=u["id"]:raise HTTPException(403,"Account changed")
            other=one(db,"SELECT user_id FROM verified_phones WHERE phone=? AND user_id<>?",(c["phone"],u["id"]))
            if other:raise HTTPException(409,"Phone cannot be enrolled")
            db.execute("INSERT INTO verified_phones VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET phone=excluded.phone,verified_at=excluded.verified_at",(u["id"],c["phone"],now()))
            db.execute("UPDATE otp_challenges SET used=1 WHERE user_id=? AND used=0",(u["id"],))
            audit(db,u["id"],"Verified mobile number updated")
            return {"verified":True}
        phone=one(db,"SELECT phone FROM verified_phones WHERE user_id=?",(u["id"],))
        if not phone or phone["phone"]!=c["phone"]:raise HTTPException(400,"Verified mobile number changed")
        if c["purpose"]=="reset":
            db.execute("UPDATE users SET password=? WHERE id=?",(password_hash(body.new_password),u["id"]))
            db.execute("DELETE FROM push_devices WHERE user_id=?",(u["id"],))
            db.execute("DELETE FROM sessions WHERE user_id=?",(u["id"],))
            db.execute("UPDATE otp_challenges SET used=1 WHERE user_id=? AND used=0",(u["id"],))
            audit(db,u["id"],"Password reset by verified mobile")
            return {"reset":True}
        return session(db,u)

# Optional customer registration with a phone verified before any account is created.
# Keep the existing email/password registration for local development and compatibility.
class CustomerRegistrationStart(BaseModel):
    phone:str=Field(min_length=8,max_length=20)

class CustomerRegistrationVerify(BaseModel):
    challenge_id:str=Field(min_length=32,max_length=100)
    code:str=Field(pattern=r"^[0-9]{4,10}$")
    email:str=Field(max_length=254)
    name:str=Field(min_length=1,max_length=100)
    password:str=Field(min_length=8,max_length=128)

@router.post("/customer-registration/start")
def customer_registration_start(body:CustomerRegistrationStart,request:Request):
    throttle(request,"otp-start",8)
    if not providers.otp_enabled():fail("SMS verification is not configured",503)
    phone=phone_number(body.phone);digest=hashlib.sha256(phone.encode()).hexdigest()
    challenge=secrets.token_urlsafe(32);t=now()
    with transaction(True) as db:
        db.execute("DELETE FROM otp_challenges WHERE expires<?",(t-24*60*60*1000,))
        last=one(db,"SELECT COUNT(*) n,MAX(created_at) latest FROM otp_challenges WHERE phone_digest=? AND created_at>?",(digest,t-3600000))
        if last["n"]>=5 or (last["latest"] and t-last["latest"]<60000):
            fail("Please wait before requesting another code",429)
        available=not one(db,"SELECT user_id FROM verified_phones WHERE phone=?",(phone,))
        db.execute("UPDATE otp_challenges SET used=1 WHERE phone_digest=? AND used=0",(digest,))
        db.execute("INSERT INTO otp_challenges(id,role,phone_digest,phone,purpose,expires,created_at) VALUES(?,'customer',?,?,'register',?,?)",
                   (challenge,digest,phone,t+5*60*1000,t))
    if available:
        v=providers.verify_api("Verifications",{"To":phone,"Channel":"sms"})
        sid=v.get("sid","")
        if not re.fullmatch(r"VE[a-fA-F0-9]{32}",sid) or v.get("status")!="pending":fail("Verification could not be started",502)
        with transaction(True) as db:
            db.execute("UPDATE otp_challenges SET provider_sid=? WHERE id=? AND used=0",(sid,challenge))
    # No account existence disclosure in the response.
    return {"challenge_id":challenge,"expires_in":300,"message":"If eligible, a verification code was requested."}

@router.post("/customer-registration/verify",status_code=201)
def customer_registration_verify(body:CustomerRegistrationVerify,request:Request):
    from .security import create_user
    from .api import provision
    throttle(request,"otp-verify",20)
    if not providers.otp_enabled():fail("SMS verification is not configured",503)
    with transaction(True) as db:
        c=one(db,"SELECT * FROM otp_challenges WHERE id=? AND purpose='register' AND role='customer'",(body.challenge_id,))
        if not c or c["used"] or c["expires"]<now() or c["attempts"]>=5:fail("Invalid or expired verification",400)
        db.execute("UPDATE otp_challenges SET attempts=attempts+1 WHERE id=?",(c["id"],))
    if not c["provider_sid"]:fail("Invalid or expired verification",400)
    verified=providers.verify_api("VerificationCheck",{"VerificationSid":c["provider_sid"],"Code":body.code})
    if verified.get("status")!="approved" or verified.get("sid")!=c["provider_sid"] or verified.get("to")!=c["phone"]:
        fail("Invalid or expired verification",400)
    with transaction(True) as db:
        if not db.execute("UPDATE otp_challenges SET used=1 WHERE id=? AND used=0 AND expires>?",(c["id"],now())).rowcount:
            fail("Verification already used or expired",409)
        if one(db,"SELECT user_id FROM verified_phones WHERE phone=?",(c["phone"],)):
            fail("Phone cannot be registered. Sign in or recover the account instead.",409)
        u=create_user(db,body.email,body.name,body.password,"customer")
        provision(db,u)
        db.execute("INSERT INTO verified_phones VALUES(?,?,?)",(u["id"],c["phone"],now()))
        db.execute("UPDATE otp_challenges SET user_id=? WHERE id=?",(u["id"],c["id"]))
        audit(db,u["id"],"Customer registered with verified mobile")
        return session(db,u)
