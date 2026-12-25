"""Role-scoped restaurant operations, pilot verification, and settlement visibility."""
import base64
import binascii
import hashlib
import io
import json
import warnings
from datetime import datetime, timedelta
from typing import Annotated, Literal
from fastapi import APIRouter, Depends, Query, Request
from fastapi.security import HTTPBearer
from pydantic import BaseModel, Field
from PIL import Image, UnidentifiedImageError

from .db import transaction, one, rows, insert, now, load, audit, notify
from .domain import own_restaurant, restaurant, order_by_id, event, settlement_for, IST
from .security import actor
from .validation import fail, text
from .pagination import decode, page_result, MAX_BIGINT
from .api import throttle

router=APIRouter(tags=["Partner operations"],dependencies=[Depends(HTTPBearer(auto_error=False))])
P="/partner/operations/{restaurant_id}"
A="/admin/partner-operations/{restaurant_id}"
Id=Annotated[int,Field(ge=1,le=2**53-1)]
DocKind=Literal["fssai","business_registration"]
Topic=Literal["Order issue","Preparation delay","Pickup or delivery code issue","Payout issue","Banking onboarding","Menu issue","Account or approval","Other"]

class Policy(BaseModel):
    accept_timeout_minutes:int=Field(ge=0,le=30)
    pickup_required:bool

class Delay(BaseModel):
    expected_prep_minutes:int=Field(ge=1,le=240)
    additional_minutes:int=Field(ge=5,le=60)
    reason:str=Field(min_length=3,max_length=250)

class Pickup(BaseModel):
    rider_id:Id

class TicketBody(BaseModel):
    order_id:Id|None=None
    topic:Topic
    message:str=Field(min_length=3,max_length=3000)
    request_key:str=Field(min_length=16,max_length=100)

class DocumentBody(BaseModel):
    kind:DocKind
    image_base64:str=Field(min_length=8,max_length=4194304)

class ReviewBody(BaseModel):
    version:int=Field(ge=1)
    decision:Literal["approved","rejected"]
    note:str=Field(min_length=3,max_length=500)

def scope(db,request,rid):
    u=actor(db,request,"partner")
    return u,own_restaurant(db,u,rid)

def identity_digest(r):
    p=load(r["profile"])
    v={k:p.get(k) for k in ("name","city","area","street","pin","coordinates","fssaiNumber")}
    return hashlib.sha256(json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()

def policy_for(db,rid):
    row=one(db,"SELECT * FROM partner_operation_settings WHERE restaurant_id=?",(rid,))
    return dict(acceptTimeoutMinutes=row["accept_timeout_minutes"] if row else 0,pickupRequired=bool(row["pickup_required"]) if row else False)

def snapshot_order_policy(db,rid,oid,created,placed):
    """An opt-in affects new orders only; legacy orders retain previous behavior."""
    policy=policy_for(db,rid)
    deadline=created+policy["acceptTimeoutMinutes"]*60000 if placed and policy["acceptTimeoutMinutes"] else 0
    if deadline or policy["pickupRequired"]:
        db.execute("UPDATE orders SET accept_deadline=?,pickup_required=? WHERE id=?",(deadline,policy["pickupRequired"],oid))

def enforce_document_review(db,r):
    d=one(db,"SELECT status,identity_digest FROM restaurant_verification_documents WHERE restaurant_id=? AND kind='fssai'",(r["id"],))
    if d and (d["status"]!="approved" or d["identity_digest"]!=identity_digest(r)):
        fail("Review the current submitted FSSAI document before marking the restaurant verified.",409)

def expire_due_orders(t=None,limit=50):
    """Worker-driven expiration: only opted-in, still-unaccepted orders.
    Legacy order_events require an existing actor; the outlet owner is recorded as
    policy owner, while the independent operations event has NULL automated actor.
    """
    t=now() if t is None else t
    with transaction(True) as db:
        due=rows(db,"""SELECT o.*, r.owner_id FROM orders o JOIN restaurants r ON r.id=o.restaurant_id
            WHERE o.status='placed' AND o.accept_deadline>0 AND o.accept_deadline<=?
            ORDER BY o.accept_deadline,o.id LIMIT ? FOR UPDATE OF o SKIP LOCKED""",(t,limit))
        for o in due:
            db.execute("UPDATE orders SET reason=? WHERE id=?",("Acceptance deadline expired (automatic)",o["id"]))
            event(db,o,"rejected",{"id":o["owner_id"]},"The restaurant's configured acceptance timeout expired.")
            db.execute("INSERT INTO partner_order_events(order_id,actor_id,kind,detail,at) VALUES(?,NULL,'acceptance_timeout',?,?)",
                       (o["id"],"Automatic timeout under outlet policy",t))
            notify(db,o["owner_id"],"Order expired",f"Order #{o['id']} expired before acceptance.",scope=o["restaurant_id"])
        return len(due)

@router.get(P+"/policy")
def get_policy(restaurant_id:int,request:Request):
    with transaction() as db:
        _,r=scope(db,request,restaurant_id)
        return policy_for(db,r["id"])

@router.post(P+"/policy")
def save_policy(restaurant_id:int,body:Policy,request:Request):
    if body.accept_timeout_minutes not in (0,*range(5,31)):fail("Use 0 (disabled) or 5–30 minutes")
    with transaction(True) as db:
        u,r=scope(db,request,restaurant_id)
        db.execute("""INSERT INTO partner_operation_settings(restaurant_id,accept_timeout_minutes,pickup_required,updated_at)
            VALUES(?,?,?,?) ON CONFLICT(restaurant_id) DO UPDATE SET accept_timeout_minutes=excluded.accept_timeout_minutes,
            pickup_required=excluded.pickup_required,updated_at=excluded.updated_at""",
            (r["id"],body.accept_timeout_minutes,body.pickup_required,now()))
        audit(db,u["id"],f"Restaurant #{r['id']}: updated new-order operations policy")
        return policy_for(db,r["id"])

def order_details(db,o):
    rider=one(db,"SELECT name FROM users WHERE id=?",(o["rider_id"],)) if o["rider_id"] else None
    events=rows(db,"SELECT kind,detail,at FROM partner_order_events WHERE order_id=? ORDER BY id DESC LIMIT 20",(o["id"],))
    return dict(orderId=o["id"],status=o["status"],deadline=o["accept_deadline"] or None,
                expectedReadyAt=o["accepted_at"]+o["prep_minutes"]*60000 if o["accepted_at"] else None,
                prepMinutes=o["prep_minutes"],riderId=o["rider_id"],riderName=rider["name"] if rider else None,
                riderStage=o["rider_stage"],pickupRequired=o["pickup_required"],pickupConfirmed=bool(o["pickup_confirmed_at"] and o["pickup_confirmed_rider"]==o["rider_id"]),
                pickupConfirmedAt=o["pickup_confirmed_at"],events=events)

@router.get(P+"/orders/{order_id}")
def get_order(restaurant_id:int,order_id:int,request:Request):
    with transaction() as db:
        u,r=scope(db,request,restaurant_id)
        return order_details(db,order_by_id(db,order_id,u,"partner",r))

@router.post(P+"/orders/{order_id}/delay")
def delay_order(restaurant_id:int,order_id:int,body:Delay,request:Request):
    reason=text(body.reason,250,True)
    if len(reason)<3:fail("Enter a meaningful delay reason")
    with transaction(True) as db:
        u,r=scope(db,request,restaurant_id);o=order_by_id(db,order_id,u,"partner",r)
        if o["status"]!="accepted":fail("Only an order being prepared can receive a delay",409)
        if o["prep_minutes"]!=body.expected_prep_minutes:fail("Preparation time changed. Refresh the order before submitting again.",409)
        minutes=o["prep_minutes"]+body.additional_minutes
        if minutes>240:fail("Total preparation time cannot exceed 240 minutes. Contact support.",409)
        db.execute("UPDATE orders SET prep_minutes=? WHERE id=?",(minutes,o["id"]))
        db.execute("INSERT INTO partner_order_events(order_id,actor_id,kind,detail,at) VALUES(?,?,'preparation_delay',?,?)",
                   (o["id"],u["id"],f"+{body.additional_minutes} min: {reason}",now()))
        notify(db,o["customer_id"],"Kitchen preparation update",f"Order #{o['id']}: preparation extended by {body.additional_minutes} minutes.",preference=("notifications","orders"))
        if o["rider_id"]:notify(db,o["rider_id"],"Kitchen preparation update",f"Order #{o['id']}: preparation extended by {body.additional_minutes} minutes.")
        audit(db,u["id"],f"Restaurant #{r['id']}: updated order #{o['id']} preparation time")
        return order_details(db,order_by_id(db,order_id,u,"partner",r))

@router.post(P+"/orders/{order_id}/pickup-confirmation")
def confirm_pickup(restaurant_id:int,order_id:int,body:Pickup,request:Request):
    with transaction(True) as db:
        u,r=scope(db,request,restaurant_id);o=order_by_id(db,order_id,u,"partner",r)
        if o["rider_id"]!=body.rider_id:fail("Assigned rider changed; refresh the order",409)
        if o["pickup_confirmed_at"] and o["pickup_confirmed_rider"]==body.rider_id:return order_details(db,o)
        if o["status"]!="ready" or o["rider_stage"]!="atRest":fail("The order must be ready and the assigned rider must have reached the restaurant",409)
        db.execute("UPDATE orders SET pickup_confirmed_at=?,pickup_confirmed_by=?,pickup_confirmed_rider=? WHERE id=?",(now(),u["id"],body.rider_id,o["id"]))
        db.execute("INSERT INTO partner_order_events(order_id,actor_id,kind,detail,at) VALUES(?,?,'pickup_confirmed',?,?)",
                   (o["id"],u["id"],"Restaurant confirmed physical handover to assigned rider",now()))
        notify(db,body.rider_id,"Pickup confirmed",f"Restaurant confirmed handover for order #{o['id']}. Confirm pickup in your app.")
        audit(db,u["id"],f"Restaurant #{r['id']}: confirmed pickup of order #{o['id']}")
        return order_details(db,order_by_id(db,order_id,u,"partner",r))

def public_ticket(t):
    return dict(id=t["id"],orderId=t["order_id"],topic=t["subject"],message=t["message"],createdAt=t["at"],status=t["status"],reply=t["reply"])

@router.get(P+"/tickets")
def list_tickets(restaurant_id:int,request:Request,limit:Annotated[int,Query(ge=1,le=50)]=20,cursor:Annotated[str|None,Query(max_length=19)]=None,status:Literal["open","resolved"]|None=None):
    with transaction() as db:
        u,r=scope(db,request,restaurant_id)
        clauses=["user_id=?","restaurant_id=?","id<?"];args=[u["id"],r["id"],decode(cursor) or MAX_BIGINT]
        if status:clauses.append("status=?");args.append(status)
        rs=rows(db,"SELECT * FROM tickets WHERE "+" AND ".join(clauses)+" ORDER BY id DESC LIMIT ?",(*args,limit+1))
        return page_result(rs,limit,lambda ts:[public_ticket(t) for t in ts],lambda t:str(t["id"]))

@router.post(P+"/tickets",status_code=201)
def create_ticket(restaurant_id:int,body:TicketBody,request:Request):
    throttle(request,"partner-ticket",12)
    msg=text(body.message,3000,True);key=text(body.request_key,100,True)
    if len(msg)<3:fail("Describe the issue")
    with transaction(True) as db:
        u,r=scope(db,request,restaurant_id)
        if body.order_id is not None:order_by_id(db,body.order_id,u,"partner",r)
        old=one(db,"SELECT * FROM tickets WHERE user_id=? AND restaurant_id=? AND partner_request_key=?",(u["id"],r["id"],key))
        if old:
            if (old["order_id"],old["subject"],old["message"])!=(body.order_id,body.topic,msg):fail("Request reference already used",409)
            return public_ticket(old)
        tid=insert(db,"INSERT INTO tickets(user_id,restaurant_id,order_id,subject,message,at,partner_request_key) VALUES(?,?,?,?,?,?,?)",
                   (u["id"],r["id"],body.order_id,body.topic,msg,now(),key))
        audit(db,u["id"],f"Restaurant #{r['id']}: support ticket #{tid}")
        return public_ticket(one(db,"SELECT * FROM tickets WHERE id=?",(tid,)))

def sanitized_image(raw):
    """Accept only bounded JPEG/PNG; re-encode pixels and discard all metadata."""
    try:
        data=base64.b64decode(raw,validate=True)
        if len(data)>3145728:fail("Image must be under 3 MB",413)
        with warnings.catch_warnings():
            warnings.simplefilter("error",Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as im:
                if im.format not in ("JPEG","PNG") or im.width*im.height>16_000_000 or min(im.size)<32 or getattr(im,"n_frames",1)!=1:
                    fail("Upload a single JPEG or PNG image up to 16 megapixels")
                im.load()
                # Respect image orientation while stripping EXIF, including GPS metadata.
                from PIL import ImageOps
                im=ImageOps.exif_transpose(im)
                im.thumbnail((2400,2400))
                if im.mode in ("RGBA","LA") or "transparency" in im.info:
                    rgba=im.convert("RGBA")
                    bg=Image.new("RGB",rgba.size,"white");bg.paste(rgba,mask=rgba.getchannel("A"));im=bg
                else:im=im.convert("RGB")
                out=io.BytesIO();im.save(out,"JPEG",quality=86,optimize=True)
                result=out.getvalue()
                if len(result)>2097152:fail("Converted image is too large; reduce its size",413)
                return result
    except (binascii.Error,UnidentifiedImageError,OSError,ValueError,Image.DecompressionBombError,Image.DecompressionBombWarning):
        fail("Invalid or unsupported image")

def doc_meta(d,r):
    return dict(kind=d["kind"],version=d["version"],status=d["status"],submittedAt=d["submitted_at"],
                reviewedAt=d["reviewed_at"],reviewNote=d["review_note"],current=d["identity_digest"]==identity_digest(r))

def verification_view(db,r):
    docs=rows(db,"SELECT kind,version,status,submitted_at,reviewed_at,review_note,identity_digest FROM restaurant_verification_documents WHERE restaurant_id=? ORDER BY kind",(r["id"],))
    return dict(restaurantStatus=r["status"],licenceReference=load(r["profile"]).get("fssaiNumber",""),docsChecked=bool(r["docs_checked"]),documents=[doc_meta(d,r) for d in docs])

@router.get(P+"/documents")
def partner_documents(restaurant_id:int,request:Request):
    with transaction() as db:
        _,r=scope(db,request,restaurant_id)
        return verification_view(db,r)

@router.post(P+"/documents",status_code=201)
def upload_document(restaurant_id:int,body:DocumentBody,request:Request):
    throttle(request,"partner-doc-upload",5)
    # Confirm scope before decoding expensive input; recheck identity after processing.
    with transaction() as db:
        _,r=scope(db,request,restaurant_id)
        identity=identity_digest(r)
        if body.kind=="fssai" and not load(r["profile"]).get("fssaiNumber"):fail("Save the FSSAI licence reference in your profile first",409)
    image=sanitized_image(body.image_base64)
    with transaction(True) as db:
        u,r=scope(db,request,restaurant_id)
        if identity!=identity_digest(r):fail("Restaurant identity changed. Refresh and upload again.",409)
        db.execute("""INSERT INTO restaurant_verification_documents(restaurant_id,kind,version,identity_digest,image,status,submitted_at)
            VALUES(?,?,1,?,?,'pending',?) ON CONFLICT(restaurant_id,kind) DO UPDATE SET version=restaurant_verification_documents.version+1,
            identity_digest=excluded.identity_digest,image=excluded.image,status='pending',submitted_at=excluded.submitted_at,
            reviewed_at=NULL,reviewer_id=NULL,review_note=''""",(r["id"],body.kind,identity,image,now()))
        if body.kind=="fssai":db.execute("UPDATE restaurants SET docs_checked=0 WHERE id=?",(r["id"],))
        audit(db,u["id"],f"Restaurant #{r['id']}: submitted {body.kind} document for review")
        return verification_view(db,restaurant(db,r["id"]))

@router.get(A+"/documents")
def admin_documents(restaurant_id:int,request:Request):
    with transaction() as db:
        actor(db,request,"admin");return verification_view(db,restaurant(db,restaurant_id))

@router.get(A+"/documents/{kind}/image")
def admin_document_image(restaurant_id:int,kind:DocKind,request:Request,version:Annotated[int,Query(ge=1)]):
    throttle(request,"admin-doc-view",30)
    with transaction(True) as db:
        u=actor(db,request,"admin");r=restaurant(db,restaurant_id)
        d=one(db,"SELECT * FROM restaurant_verification_documents WHERE restaurant_id=? AND kind=? AND version=?",(r["id"],kind,version))
        if not d:fail("Document changed or not found",404)
        audit(db,u["id"],f"Admin viewed restaurant #{r['id']} {kind} document version {version}")
        return {"imageData":"data:image/jpeg;base64,"+base64.b64encode(bytes(d["image"])).decode("ascii")}

@router.post(A+"/documents/{kind}/review")
def admin_document_review(restaurant_id:int,kind:DocKind,body:ReviewBody,request:Request):
    note=text(body.note,500,True)
    if len(note)<3:fail("Add a review note")
    with transaction(True) as db:
        u=actor(db,request,"admin");r=restaurant(db,restaurant_id)
        d=one(db,"SELECT kind,version,status,identity_digest FROM restaurant_verification_documents WHERE restaurant_id=? AND kind=?",(r["id"],kind))
        if not d or d["version"]!=body.version or d["status"]!="pending":fail("Document changed or already reviewed",409)
        if d["identity_digest"]!=identity_digest(r):fail("Restaurant identity changed. Request a current document.",409)
        db.execute("UPDATE restaurant_verification_documents SET status=?,reviewed_at=?,reviewer_id=?,review_note=? WHERE restaurant_id=? AND kind=?",(body.decision,now(),u["id"],note,r["id"],kind))
        if kind=="fssai":db.execute("UPDATE restaurants SET docs_checked=? WHERE id=?",(int(body.decision=="approved"),r["id"]))
        notify(db,r["owner_id"],"Business document reviewed",f"{kind.replace('_',' ')} document: {body.decision}. Check Business tools.",scope=r["id"])
        audit(db,u["id"],f"Admin: restaurant #{r['id']} {kind} document {body.decision}, version {body.version}")
        return verification_view(db,restaurant(db,r["id"]))

@router.get(P+"/settlements")
def settlements(restaurant_id:int,request:Request,limit:Annotated[int,Query(ge=1,le=100)]=20,cursor:Annotated[str|None,Query(max_length=19)]=None,
                payment:Literal["paid","outstanding"]|None=None,period:Literal["today","week","month"]|None=None):
    with transaction() as db:
        _,r=scope(db,request,restaurant_id);clauses=["o.restaurant_id=?","o.status='delivered'"];args=[r["id"]]
        if payment:clauses.append("s.key IS "+("NOT NULL" if payment=="paid" else "NULL"))
        if period:
            today=datetime.now(IST).replace(hour=0,minute=0,second=0,microsecond=0)
            start=today-timedelta(days={"today":0,"week":6,"month":29}[period])
            clauses.append("coalesce(nullif(o.delivered_at,0),o.created_at)>=?");args.append(int(start.timestamp()*1000))
        where=" AND ".join(clauses)
        join=" FROM orders o LEFT JOIN settlements s ON s.key='r:'||o.id::text WHERE "
        # Exact paise rounding mirrors settlement_for from immutable captured order terms.
        aggregate=one(db,"""WITH vals AS (SELECT (s.key IS NOT NULL) paid,
            round((o.payload::jsonb#>>'{bill,items}')::numeric*100)-round(coalesce((o.payload::jsonb->>'merchantDiscount')::numeric,0)*100) gross,
            (o.payload::jsonb->>'commission')::numeric rate,(o.payload::jsonb->>'commissionGst')::numeric tax"""+join+where+"""),
            amounts AS (SELECT *,round(gross*rate/100) fee FROM vals),
            totals AS (SELECT *,round(fee*tax/100) gst FROM amounts)
            SELECT count(*) n,coalesce(sum(gross)/100,0) gross,coalesce(sum(fee)/100,0) commission,
            coalesce(sum(gst)/100,0) gst,coalesce(sum(gross-fee-gst)/100,0) net,
            coalesce(sum(gross-fee-gst) FILTER(WHERE paid)/100,0) paid,
            coalesce(sum(gross-fee-gst) FILTER(WHERE NOT paid)/100,0) outstanding FROM totals""",args)
        rs=rows(db,"SELECT o.*,s.paid_at,s.reference"+join+where+" AND o.id<? ORDER BY o.id DESC LIMIT ?",(*args,decode(cursor) or MAX_BIGINT,limit+1))
        def project(items):
            return [dict(orderId=o["id"],at=o["delivered_at"] or o["created_at"],paidAt=o["paid_at"],reference=o["reference"] if o["paid_at"] else None,**settlement_for(o)) for o in items]
        result=page_result(rs,limit,project,lambda o:str(o["id"]))
        result["counts"]={k:float(v) if k!="n" else int(v) for k,v in aggregate.items()}
        return result
