"""Rider operations. Existing delivery completion/payment guards remain authoritative."""
from datetime import datetime,timedelta
from typing import Annotated,Literal
import hashlib
import json
from fastapi import APIRouter,Depends,Query,Request
from fastapi.security import HTTPBearer
from pydantic import BaseModel,Field
from .db import transaction,one,rows,insert,now,load,dump,notify,audit
from .domain import order_by_id,IST,CLOSED,DOCS,rupees
from .validation import fail,text
from .security import actor
from .pagination import decode,page_result,MAX_BIGINT
from .api import throttle

router=APIRouter(tags=["Rider operations"],dependencies=[Depends(HTTPBearer(auto_error=False))])
P="/rider/operations"
A="/admin/rider-operations"
Id=Annotated[int,Field(ge=1,le=2**53-1)]
Key=Annotated[str,Field(min_length=16,max_length=100)]
Limit=Annotated[int,Query(ge=1,le=100)]
Cursor=Annotated[str|None,Query(max_length=19)]
Period=Literal["today","week","month"]
Topic=Literal["Order issue","Pickup delay","Unable to locate customer","Delivery code issue","Payment or cash issue","Vehicle problem","Safety (non-urgent)","Verification","Banking onboarding","Other"]

class TicketInput(BaseModel):
    topic:Topic
    order_id:Id|None=None
    message:str=Field(min_length=3,max_length=3000)
    request_key:Key

class ReleaseInput(BaseModel):
    reason:str=Field(min_length=3,max_length=1000)
    not_collected:bool
    request_key:Key

class Review(BaseModel):
    decision:Literal["approved","rejected"]
    note:str=Field(min_length=3,max_length=500)
    confirmed:bool

class VerificationInput(BaseModel):
    request_key:Key
    ready_for_offline_review:bool

class VerificationReview(Review):
    request_id:Id

class DeliveryUpdate(BaseModel):
    kind:Literal["waiting_at_restaurant","delivery_delayed","address_help"]

def rider(db,uid):
    r=one(db,"SELECT * FROM rider_profiles WHERE user_id=?",(uid,))
    if not r:fail("Rider profile not found",404)
    return r

def identity_digest(p):
    payload={k:str(p.get(k,"")).strip() for k in ("name","city","vehicle","plate")}
    return hashlib.sha256(json.dumps(payload,sort_keys=True,separators=(",",":")).encode()).hexdigest()

def latest_verification(db,uid):
    return one(db,"SELECT * FROM rider_verification_requests WHERE rider_id=? ORDER BY id DESC LIMIT 1",(uid,))

def verification_view(db,r):
    v=latest_verification(db,r["user_id"])
    p=load(r["profile"])
    return dict(kycStatus=r["kyc"],profileComplete=all(str(p.get(k,"")).strip() for k in ("name","city","vehicle")),
        request=None if not v else dict(id=v["id"],status=v["status"],current=v["identity_digest"]==identity_digest(p),
        submittedAt=v["submitted_at"],reviewedAt=v["reviewed_at"],reviewNote=v["review_note"]))

def prevent_legacy_verification(db,r):
    v=latest_verification(db,r["user_id"])
    if v and (v["status"]!="approved" or v["identity_digest"]!=identity_digest(load(r["profile"]))):
        fail("Review the current rider verification request first",409)
    return bool(v)

def start_session(db,r,t):
    db.execute("INSERT INTO rider_shift_sessions(rider_id,mode,started_at) VALUES(?,?,?) ON CONFLICT DO NOTHING",(r["user_id"],r["shift"],t))

def end_session(db,r,t):
    db.execute("UPDATE rider_shift_sessions SET ended_at=greatest(started_at,?) WHERE rider_id=? AND ended_at IS NULL",(t,r["user_id"]))

def profile_identity_changed(db,r,new,active):
    if identity_digest(load(r["profile"]))==identity_digest(new):return
    v=latest_verification(db,r["user_id"])
    # Existing verified profiles also require renewed review after a material change.
    if r["kyc"]=="verified" or v:
        if active or one(db,"SELECT id FROM orders WHERE rider_id=? AND status NOT IN ('cancelled','rejected','delivered')",(r["user_id"],)):
            fail("Finish your active assignment before changing your identity, city or vehicle",409)
        t=now()
        end_session(db,r,t)
        db.execute("""UPDATE rider_profiles SET kyc=CASE WHEN kyc='suspended' THEN 'suspended' ELSE 'pending' END,
          docs=?,mins=mins+CASE WHEN online=1 THEN greatest(0,(?-since)/60000) ELSE 0 END,online=0 WHERE user_id=?""",
          (dump({k:0 for k in DOCS}),t,r["user_id"]))
        db.execute("UPDATE rider_verification_requests SET status='superseded' WHERE rider_id=? AND status='pending'",(r["user_id"],))

@router.get(P+"/verification")
def get_verification(request:Request):
    with transaction() as db:
        u=actor(db,request,"rider")
        return verification_view(db,rider(db,u["id"]))

@router.post(P+"/verification",status_code=201)
def request_verification(request:Request,body:VerificationInput):
    throttle(request,"rider-verification",6)
    if not body.ready_for_offline_review:fail("Confirm readiness for offline verification")
    with transaction(True) as db:
        u=actor(db,request,"rider");r=rider(db,u["id"]);p=load(r["profile"])
        old=one(db,"SELECT * FROM rider_verification_requests WHERE rider_id=? AND request_key=?",(u["id"],body.request_key))
        if old:return verification_view(db,r)
        if r["kyc"]=="verified":fail("Your rider profile is already verified",409)
        if not all(str(p.get(k,"")).strip() for k in ("name","city","vehicle")):fail("Save your name, city and vehicle in Profile first",409)
        if one(db,"SELECT 1 FROM rider_verification_requests WHERE rider_id=? AND status='pending'",(u["id"],)):fail("A review is already pending",409)
        insert(db,"INSERT INTO rider_verification_requests(rider_id,identity_digest,request_key,status,submitted_at) VALUES(?,?,?,'pending',?)",
               (u["id"],identity_digest(p),body.request_key,now()))
        audit(db,u["id"],"Rider requested offline identity and vehicle verification")
        return verification_view(db,r)

@router.get(A+"/{rider_id}/verification")
def admin_verification(rider_id:int,request:Request):
    with transaction() as db:
        actor(db,request,"admin");r=rider(db,rider_id);p=load(r["profile"])
        return {**verification_view(db,r),"profile":{k:p.get(k,"") for k in ("name","city","vehicle","plate")}}

@router.post(A+"/{rider_id}/verification/review")
def review_verification(rider_id:int,body:VerificationReview,request:Request):
    note=text(body.note,500,True)
    if len(note)<3 or not body.confirmed:fail("Confirm review and enter a note")
    with transaction(True) as db:
        u=actor(db,request,"admin");r=rider(db,rider_id);v=latest_verification(db,rider_id)
        if not v or v["id"]!=body.request_id or v["status"]!="pending" or r["kyc"] not in ("pending","suspended"):fail("This review is no longer pending",409)
        if v["identity_digest"]!=identity_digest(load(r["profile"])):fail("Rider profile changed; request a new review",409)
        db.execute("UPDATE rider_verification_requests SET status=?,reviewed_at=?,reviewer_id=?,review_note=? WHERE id=?",
                   (body.decision,now(),u["id"],note,v["id"]))
        if body.decision=="approved":
            # Offline eligibility decision, not an assertion that individual IDs/bank accounts were verified online.
            db.execute("UPDATE rider_profiles SET kyc=CASE WHEN kyc='suspended' THEN 'suspended' ELSE 'verified' END,online=0 WHERE user_id=?",(rider_id,))
        notify(db,rider_id,"Rider verification reviewed",f"Your offline verification request was {body.decision}. See rider tools.")
        audit(db,u["id"],f"Rider #{rider_id} offline verification request #{v['id']} {body.decision}")
        return verification_view(db,rider(db,rider_id))

def ticket_projection(t):
    return dict(id=t["id"],orderId=t["order_id"],topic=t["subject"],message=t["message"],status=t["status"],reply=t["reply"],
                createdAt=t["at"],releaseStatus=t.get("release_status"),releaseNote=t.get("release_note"))

def ticket_row(db,tid):
    return one(db,"""SELECT t.*,r.status release_status,r.review_note release_note FROM tickets t
        LEFT JOIN rider_release_requests r ON r.ticket_id=t.id WHERE t.id=?""",(tid,))

def ticket_order(db,u,oid):
    o=one(db,"SELECT * FROM orders WHERE id=?",(oid,))
    if not o or (o["rider_id"]!=u["id"] and not one(db,"SELECT 1 FROM rider_release_requests WHERE order_id=? AND rider_id=? AND status='approved'",(oid,u["id"]))):
        fail("Delivery not found",404)
    return o

@router.get(P+"/tickets")
def list_tickets(request:Request,limit:Limit=25,cursor:Cursor=None,status:Literal["open","resolved"]|None=None):
    with transaction() as db:
        u=actor(db,request,"rider");conditions=["t.user_id=?","t.id<?"];args=[u["id"],decode(cursor) or MAX_BIGINT]
        if status:conditions.append("t.status=?");args.append(status)
        rs=rows(db,"""SELECT t.*,r.status release_status,r.review_note release_note FROM tickets t
            LEFT JOIN rider_release_requests r ON r.ticket_id=t.id WHERE """+" AND ".join(conditions)+" ORDER BY t.id DESC LIMIT ?",(*args,limit+1))
        return page_result(rs,limit,lambda items:[ticket_projection(t) for t in items],lambda t:str(t["id"]))

@router.post(P+"/tickets",status_code=201)
def create_ticket(request:Request,body:TicketInput):
    throttle(request,"rider-ticket",12)
    msg=text(body.message,3000,True)
    if len(msg)<3:fail("Describe the issue")
    with transaction(True) as db:
        u=actor(db,request,"rider");old=one(db,"SELECT * FROM tickets WHERE user_id=? AND rider_request_key=?",(u["id"],body.request_key))
        if old:
            if (old["order_id"],old["subject"],old["message"])!=(body.order_id,body.topic,msg):fail("Request key already used",409)
            return ticket_projection(ticket_row(db,old["id"]))
        o=ticket_order(db,u,body.order_id) if body.order_id else None
        tid=insert(db,"INSERT INTO tickets(user_id,order_id,restaurant_id,subject,message,at,rider_request_key) VALUES(?,?,?,?,?,?,?)",
                   (u["id"],body.order_id,o["restaurant_id"] if o else None,body.topic,msg,now(),body.request_key))
        audit(db,u["id"],f"Rider support ticket #{tid}")
        return ticket_projection(ticket_row(db,tid))

def releasable(o):
    return o["status"] in ("accepted","ready") and o["rider_stage"] in ("toRest","atRest") and not (o["pickup_confirmed_at"] and o["pickup_confirmed_rider"]==o["rider_id"])

@router.post(P+"/orders/{order_id}/release-request",status_code=201)
def request_release(order_id:int,body:ReleaseInput,request:Request):
    throttle(request,"rider-release",8)
    reason=text(body.reason,1000,True)
    if len(reason)<3 or not body.not_collected:fail("Confirm that you have not collected the food and describe why you cannot continue")
    with transaction(True) as db:
        u=actor(db,request,"rider")
        old=one(db,"SELECT * FROM tickets WHERE user_id=? AND rider_request_key=?",(u["id"],body.request_key))
        if old:
            if (old["order_id"],old["subject"],old["message"])!=(order_id,"Pre-pickup release request",reason):fail("Request key already used",409)
            return ticket_projection(ticket_row(db,old["id"]))
        o=order_by_id(db,order_id,u,"rider")
        if not releasable(o):fail("Food may already have been collected. Report a delivery issue instead.",409)
        if one(db,"SELECT 1 FROM rider_release_requests WHERE order_id=? AND status='pending'",(order_id,)):fail("A release request is already pending",409)
        tid=insert(db,"INSERT INTO tickets(user_id,order_id,restaurant_id,subject,message,at,rider_request_key) VALUES(?,?,?,?,?,?,?)",
                   (u["id"],order_id,o["restaurant_id"],"Pre-pickup release request",reason,now(),body.request_key))
        db.execute("INSERT INTO rider_release_requests(ticket_id,order_id,rider_id,status,created_at) VALUES(?,?,?,'pending',?)",(tid,order_id,u["id"],now()))
        audit(db,u["id"],f"Rider requested pre-pickup release for order #{order_id}")
        return ticket_projection(ticket_row(db,tid))

@router.get(A+"/releases/{ticket_id}")
def get_release(ticket_id:int,request:Request):
    with transaction() as db:
        actor(db,request,"admin")
        x=one(db,"SELECT * FROM rider_release_requests WHERE ticket_id=?",(ticket_id,))
        if not x:fail("Release request not found",404)
        o=one(db,"SELECT * FROM orders WHERE id=?",(x["order_id"],))
        t=ticket_row(db,ticket_id)
        return dict(ticketId=ticket_id,orderId=o["id"],riderId=x["rider_id"],requestStatus=x["status"],orderStatus=o["status"],riderStage=o["rider_stage"],
                    canRelease=x["status"]=="pending" and o["rider_id"]==x["rider_id"] and releasable(o),reason=t["message"],reviewNote=x["review_note"])

@router.post(A+"/releases/{ticket_id}/review")
def review_release(ticket_id:int,body:Review,request:Request):
    note=text(body.note,500,True)
    if len(note)<3 or not body.confirmed:fail("Confirm your decision and provide a note")
    with transaction(True) as db:
        admin=actor(db,request,"admin");x=one(db,"SELECT * FROM rider_release_requests WHERE ticket_id=?",(ticket_id,))
        if not x or x["status"]!="pending":fail("Release request no longer pending",409)
        o=one(db,"SELECT * FROM orders WHERE id=?",(x["order_id"],))
        if body.decision=="approved":
            if o["rider_id"]!=x["rider_id"] or not releasable(o):fail("Order is no longer eligible for pre-pickup release",409)
            # Preserve the paid/customer order and stock; return the delivery assignment to the queue.
            db.execute("UPDATE orders SET rider_id=NULL,rider_stage='',pickup_confirmed_at=NULL,pickup_confirmed_by=NULL,pickup_confirmed_rider=NULL WHERE id=?",(o["id"],))
            db.execute("DELETE FROM rider_locations WHERE order_id=?",(o["id"],))
            db.execute("INSERT INTO delivery_rejections(order_id,rider_id) VALUES(?,?) ON CONFLICT DO NOTHING",(o["id"],x["rider_id"]))
            db.execute("INSERT INTO order_events(order_id,status,at,actor_id) VALUES(?,'rider_released',?,?)",(o["id"],now(),admin["id"]))
            notify(db,o["customer_id"],"Finding another rider",f"Order #{o['id']} is awaiting rider reassignment.",preference=("notifications","orders"))
            owner=one(db,"SELECT owner_id FROM restaurants WHERE id=?",(o["restaurant_id"],))
            notify(db,owner["owner_id"],"Rider reassignment",f"Order #{o['id']} is awaiting a new rider.",scope=o["restaurant_id"])
        db.execute("UPDATE rider_release_requests SET status=?,reviewed_at=?,reviewer_id=?,review_note=? WHERE ticket_id=?",
                   (body.decision,now(),admin["id"],note,ticket_id))
        db.execute("UPDATE tickets SET status='resolved',reply=? WHERE id=?",(note,ticket_id))
        notify(db,x["rider_id"],"Release request reviewed",f"Your request for order #{o['id']} was {body.decision}.")
        audit(db,admin["id"],f"Rider release request #{ticket_id} {body.decision} for order #{o['id']}")
        return ticket_projection(ticket_row(db,ticket_id))

def current_order(db,u,o):
    p=load(o["payload"]);a=p["address"];active=o["status"] not in CLOSED
    pending=one(db,"SELECT ticket_id,status FROM rider_release_requests WHERE order_id=? AND rider_id=? AND status='pending'",(o["id"],u["id"]))
    updates=rows(db,"SELECT kind,at FROM rider_delivery_updates WHERE order_id=? AND rider_id=? ORDER BY id DESC LIMIT 10",(o["id"],u["id"]))
    return dict(orderId=o["id"],status=o["status"],stage=o["rider_stage"],restaurantName=p["restaurantName"],restaurantAddress=f'{p["restaurantStreet"]}, {p["restaurantArea"]}, {p["restaurantCity"]}',
        dropAddress=f'{a["line"]}, {a["area"]}, {a["city"]}' if active and o["rider_stage"] not in ("","req") else None,
        expectedReadyAt=o["accepted_at"]+o["prep_minutes"]*60000 if o["accepted_at"] else None,
        codeRetryAt=o["code_retry_at"] if active and o["code_retry_at"]>now() else None,
        pickupRequired=o["pickup_required"],pickupConfirmed=bool(o["pickup_confirmed_at"] and o["pickup_confirmed_rider"]==u["id"]),
        canRequestRelease=releasable(o) and not pending,releaseTicketId=pending["ticket_id"] if pending else None,updates=updates)

@router.get(P+"/orders/{order_id}")
def order_detail(order_id:int,request:Request):
    with transaction() as db:
        u=actor(db,request,"rider");o=order_by_id(db,order_id,u,"rider")
        return current_order(db,u,o)

@router.post(P+"/orders/{order_id}/updates")
def delivery_update(order_id:int,body:DeliveryUpdate,request:Request):
    messages={"waiting_at_restaurant":"Your rider is waiting at the restaurant.","delivery_delayed":"Your rider reported a delay. Delivery is still in progress.","address_help":"Your rider needs help finding your delivery address. Please check your order and contact support if needed."}
    with transaction(True) as db:
        u=actor(db,request,"rider");o=order_by_id(db,order_id,u,"rider")
        valid={"waiting_at_restaurant":("atRest",),"delivery_delayed":("toRest","atRest","picked","atCust"),"address_help":("picked","atCust")}
        if o["status"] in CLOSED or o["rider_stage"] not in valid[body.kind]:fail("This update is not available at the current delivery stage",409)
        if one(db,"SELECT 1 FROM rider_delivery_updates WHERE order_id=? AND rider_id=? AND at>?",(order_id,u["id"],now()-120000)):fail("Wait two minutes before sending another delivery update",429)
        db.execute("INSERT INTO rider_delivery_updates(order_id,rider_id,kind,at) VALUES(?,?,?,?)",(order_id,u["id"],body.kind,now()))
        notify(db,o["customer_id"],f"Order #{order_id} delivery update",messages[body.kind],preference=("notifications","orders"))
        audit(db,u["id"],f"Rider sent {body.kind} update for order #{order_id}")
        return current_order(db,u,o)

def period_start(period):
    t=datetime.now(IST).replace(hour=0,minute=0,second=0,microsecond=0)
    return int((t-timedelta(days={"today":0,"week":6,"month":29}[period])).timestamp()*1000)

@router.get(P+"/earnings")
def earnings(request:Request,limit:Limit=25,cursor:Cursor=None,period:Period|None=None,payment:Literal["paid","outstanding"]|None=None):
    with transaction() as db:
        u=actor(db,request,"rider");conditions=["o.rider_id=?","o.status='delivered'"];args=[u["id"]]
        if period:conditions.append("coalesce(nullif(o.delivered_at,0),o.created_at)>=?");args.append(period_start(period))
        if payment:conditions.append("s.key IS "+("NOT NULL" if payment=="paid" else "NULL"))
        join=" FROM orders o LEFT JOIN settlements s ON s.key='d:'||o.id::text WHERE "+" AND ".join(conditions)
        agg=one(db,"""WITH vals AS (SELECT (o.payload::jsonb#>>'{riderPay,t}')::numeric total,(o.payload::jsonb#>>'{riderPay,b}')::numeric base,
            (o.payload::jsonb#>>'{riderPay,d}')::numeric distance,(o.payload::jsonb#>>'{riderPay,p}')::numeric peak,
            (o.payload::jsonb#>>'{riderPay,tip}')::numeric tip,s.key IS NOT NULL paid"""+join+""")
            SELECT count(*) n,coalesce(sum(total),0) total,coalesce(sum(base),0) base,coalesce(sum(distance),0) distance,
                coalesce(sum(peak),0) peak,coalesce(sum(tip),0) tips,coalesce(sum(total) FILTER(WHERE paid),0) paid,
                coalesce(sum(total) FILTER(WHERE NOT paid),0) outstanding FROM vals""",args)
        rs=rows(db,"SELECT o.id,o.delivered_at,o.created_at,o.payload,s.paid_at,s.reference"+join+" AND o.id<? ORDER BY o.id DESC LIMIT ?",(*args,decode(cursor) or MAX_BIGINT,limit+1))
        result=page_result(rs,limit,lambda items:[dict(orderId=o["id"],at=o["delivered_at"] or o["created_at"],pay=load(o["payload"])["riderPay"],restaurant=load(o["payload"])["restaurantName"],
                      paidAt=o["paid_at"],reference=o["reference"] if o["paid_at"] else None) for o in items],lambda o:str(o["id"]))
        result["counts"]={k:int(v) if k=="n" else float(v) for k,v in agg.items()}
        return result

@router.get(P+"/cash")
def cash_ledger(request:Request,limit:Limit=25,cursor:Cursor=None):
    with transaction() as db:
        u=actor(db,request,"rider");r=rider(db,u["id"])
        rs=rows(db,"SELECT id,amount,at,kind FROM cash_records WHERE rider_id=? AND id<? ORDER BY id DESC LIMIT ?",(u["id"],decode(cursor) or MAX_BIGINT,limit+1))
        result=page_result(rs,limit,lambda items:[dict(id=x["id"],amount=rupees(x["amount"]),at=x["at"],kind=x["kind"],direction="collected" if x["kind"]=="delivery" else "remitted") for x in items],lambda x:str(x["id"]))
        result["counts"]={"balance":rupees(r["cash"])}
        return result

@router.get(P+"/shifts")
def shift_history(request:Request,limit:Limit=25,cursor:Cursor=None):
    with transaction() as db:
        u=actor(db,request,"rider");r=rider(db,u["id"]);t=now()
        rs=rows(db,"SELECT * FROM rider_shift_sessions WHERE rider_id=? AND id<? ORDER BY id DESC LIMIT ?",(u["id"],decode(cursor) or MAX_BIGINT,limit+1))
        result=page_result(rs,limit,lambda items:[dict(id=x["id"],mode=x["mode"],startedAt=x["started_at"],endedAt=x["ended_at"],minutes=round(max(0,((x["ended_at"] or t)-x["started_at"])/60000),1)) for x in items],lambda x:str(x["id"]))
        start=period_start("today")
        total=one(db,"SELECT coalesce(sum(greatest(0,coalesce(ended_at,?)-greatest(started_at,?))),0) ms FROM rider_shift_sessions WHERE rider_id=? AND coalesce(ended_at,?)>?",(t,start,u["id"],t,start))["ms"]
        result["counts"]={"todayMinutes":round(float(total)/60000,1),"online":int(r["online"])}
        return result

class NotificationRead(BaseModel):
    notification_id:Id|None=None
    all:bool=False

@router.get(P+"/notifications")
def notifications(request:Request,limit:Limit=25,cursor:Cursor=None,status:Literal["unread"]|None=None):
    with transaction() as db:
        u=actor(db,request,"rider");uid=u["id"]
        where="user_id=? AND id<?"+(" AND read=0" if status else "")
        rs=rows(db,"SELECT id,title,body,at,read FROM notifications WHERE "+where+" ORDER BY id DESC LIMIT ?",(uid,decode(cursor) or MAX_BIGINT,limit+1))
        result=page_result(rs,limit,lambda items:[dict(id=x["id"],title=x["title"],body=x["body"],at=x["at"],read=bool(x["read"])) for x in items],lambda x:str(x["id"]))
        result["counts"]=one(db,"SELECT count(*) total,count(*) FILTER(WHERE read=0) unread FROM notifications WHERE user_id=?",(uid,))
        return result

@router.post(P+"/notifications/read")
def read_notification(request:Request,body:NotificationRead):
    if body.all==(body.notification_id is not None):fail("Choose one notification or mark all as read")
    with transaction(True) as db:
        u=actor(db,request,"rider")
        if body.all:
            db.execute("UPDATE notifications SET read=1 WHERE user_id=? AND read=0",(u["id"],))
        else:
            if not one(db,"SELECT 1 FROM notifications WHERE user_id=? AND id=?",(u["id"],body.notification_id)):fail("Notification not found",404)
            db.execute("UPDATE notifications SET read=1 WHERE user_id=? AND id=?",(u["id"],body.notification_id))
        return {"ok":True}
