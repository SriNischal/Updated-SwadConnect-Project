"""Password and opaque session authentication, without relying on browser role flags."""
import hashlib
import hmac
import secrets
import time
from fastapi import HTTPException, Request
from .db import now, one, insert, transaction

SESSION_MS = 12 * 60 * 60 * 1000


def password_hash(password):
    salt = secrets.token_hex(16)
    value = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex()
    return salt + ":" + value


def verify_password(password, stored):
    try:
        salt, expected = stored.split(":")
        actual = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8,p=1).hex()
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def session(db, user):
    token = secrets.token_urlsafe(40)
    db.execute("INSERT INTO sessions VALUES(?,?,?)", (token_hash(token),user["id"],now()+SESSION_MS))
    return {"access_token":token,"token_type":"bearer","user":{"id":user["id"],"name":user["name"],"role":user["role"],"email":user["email"]}}


def actor(db, request: Request, role=None):
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        raise HTTPException(401, "Sign in to continue")
    user = one(db, """SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
                    WHERE s.digest=? AND s.expires>?""", (token_hash(header[7:]), now()))
    if not user or user["blocked"]:
        raise HTTPException(401, "Session expired or account disabled")
    if role and user["role"] != role:
        raise HTTPException(403, "This account cannot access that application")
    if not getattr(request.state,"rate_checked",False):
        from .rate_limit import check_user
        request.state.rate_checked=True
        if not check_user(request,user["id"]):
            raise HTTPException(429,"Too many requests. Please retry shortly.",headers={"Retry-After":"60"})
    return user


def create_user(db, email, name, password, role):
    if role not in ("admin","customer","partner","rider"):
        raise HTTPException(400,"Unknown account role")
    if not (8 <= len(password) <= 128):
        raise HTTPException(422,"Password must have 8–128 characters")
    email=email.strip().lower()
    name=name.strip()
    if not name or len(name)>100 or "@" not in email or len(email)>254 or "." not in email.split("@")[-1]:
        raise HTTPException(422,"Enter a valid name and email address")
    if one(db,"SELECT id FROM users WHERE lower(email)=?",(email,)):
        raise HTTPException(409,"An account already exists for this email")
    uid=insert(db,"INSERT INTO users(email,name,password,role,created_at) VALUES(?,?,?,?,?)",(email,name,password_hash(password),role,now()))
    return one(db,"SELECT * FROM users WHERE id=?",(uid,))
