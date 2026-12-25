"""Authenticated administrative read models and audited order exceptions.

A case never marks an order delivered, reveals a delivery code, or transfers money.
"""
from datetime import datetime, timedelta
import hashlib
import re
import secrets
from typing import Annotated, Literal
from fastapi import APIRouter, Depends, Query, Request
from fastapi.security import HTTPBearer
from pydantic import BaseModel, Field
from .api import throttle
from .db import transaction, one, rows, insert, now, load, notify, audit
from .domain import IST, CLOSED, code_for, event, settlement_for, rupees
from .pagination import Limit, Cursor, Search, decode, page_result, MAX_BIGINT
from .security import actor
from .validation import fail, text

router = APIRouter(tags=["Admin operations"], dependencies=[Depends(HTTPBearer(auto_error=False))])
P = "/admin/operations"
Period = Literal["today", "week", "month"]
CaseStatus = Literal["pending", "code_reissued", "non_delivery_cancelled", "closed_without_action"]
Id = Annotated[int, Field(ge=1, le=2**53-1)]

def since(period):
    start = datetime.now(IST).replace(hour=0, minute=0, second=0, microsecond=0)
    return int((start-timedelta(days={"today":0,"week":6,"month":29}[period])).timestamp()*1000)

def page(db, sql, args, limit, cursor, project, key="id"):
    after = decode(cursor)
    sql += f" AND {key} < ?" if after is not None else ""
    if after is not None: args = [*args, after]
    recs = rows(db, sql+f" ORDER BY {key} DESC LIMIT ?", (*args,limit+1))
    return page_result(recs, limit, lambda rs:[project(r) for r in rs], lambda r:str(r["id"]))

@router.get(P+"/dashboard")
def dashboard(request:Request, period:Period="today"):
    with transaction() as db:
        actor(db,request,"admin")
        start=since(period)
        m=one(db,"""SELECT count(*) orders,
            count(*) FILTER(WHERE status IN ('cancelled','rejected')) cancelled,
            count(*) FILTER(WHERE status='delivered') delivered
            FROM orders WHERE created_at>=?""",(start,))
        # Delivered financials are attributed to delivery date, not creation date.
        m.update(one(db,"""SELECT count(*) deliveries,
          coalesce(sum((payload::jsonb#>>'{bill,total}')::numeric),0) deliveredValue,
          coalesce(sum(round(((payload::jsonb#>>'{bill,items}')::numeric-
            coalesce((payload::jsonb->>'merchantDiscount')::numeric,0))*
            (payload::jsonb->>'commission')::numeric/100,2)),0) commission
          FROM orders WHERE status='delivered' AND delivered_at>=?""",(start,)))
        m.update(one(db,"""SELECT
          (SELECT count(*) FROM orders WHERE status NOT IN ('delivered','cancelled','rejected')) live,
          (SELECT count(*) FROM orders WHERE rider_id IS NULL AND status IN ('accepted','ready')) unassigned,
          (SELECT count(*) FROM rider_profiles WHERE online=1 AND kyc='verified') online,
          (SELECT count(*) FROM restaurants WHERE status='pending') restaurants,
          (SELECT count(*) FROM rider_profiles WHERE kyc='pending') riders,
          (SELECT count(*) FROM restaurant_verification_documents WHERE status='pending') documents,
          (SELECT count(*) FROM rider_verification_requests WHERE status='pending') riderRequests,
          (SELECT count(*) FROM rider_release_requests WHERE status='pending') releases,
          (SELECT count(*) FROM tickets WHERE status='open') tickets,
          (SELECT count(*) FROM admin_order_cases WHERE status='pending') cases,
          (SELECT count(*) FROM payment_intents WHERE status IN ('captured_review','refund_required','refund_review','refund_pending','refund_submitting')) refunds,
          (SELECT count(*) FROM cash_deposits WHERE status='pending') cash,
          (SELECT count(*) FROM customer_privacy_requests WHERE status='pending') privacy,
          (SELECT count(*) FROM background_jobs WHERE status='dead') dead"""))
        # PostgreSQL folds unquoted identifiers to lowercase.
        m["deliveredValue"]=m.pop("deliveredvalue")
        m["riderRequests"]=m.pop("riderrequests")
        points=rows(db,"""SELECT to_char(to_timestamp(created_at::double precision/1000)
             AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS "day",count(*) n
             FROM orders WHERE created_at>=? GROUP BY 1 ORDER BY 1""",(start,))
        return dict(**m,days=points,fromAt=start)

@router.get(P+"/dispatch")
def dispatch(request:Request,limit:Limit=25,cursor:Cursor=None):
    with transaction() as db:
        actor(db,request,"admin")
        return page(db,"""SELECT id,status,created_at,payload FROM orders
             WHERE rider_id IS NULL AND status IN ('accepted','ready')""",[],limit,cursor,
             lambda r:dict(id=r["id"],status=r["status"],at=r["created_at"],
               restaurant=load(r["payload"])["restaurantName"],city=load(r["payload"])["restaurantCity"]))

class CaseInput(BaseModel):
    order_id:Id
    category:Literal["delivery_code","non_delivery","other"]
    note:str=Field(min_length=5,max_length=1000)
    request_key:str=Field(min_length=16,max_length=100)

class Decision(BaseModel):
    decision:Literal["code_reissued","non_delivery_cancelled","closed_without_action"]
    note:str=Field(min_length=10,max_length=1000)
    identity_verified:bool=False
    undelivered_confirmed:bool=False
    customer_informed:bool=False
    no_cash_outstanding:bool=False

def eligibility(db,o):
    collected=o["status"]=="picked" or bool(o["pickup_confirmed_at"] and o["rider_id"] and o["pickup_confirmed_rider"]==o["rider_id"])
    return dict(orderStatus=o["status"],riderStage=o["rider_stage"],payment=load(o["payload"])["payment"],
        collected=collected,
        canReissue=bool(o["status"]=="picked" and o["rider_id"] and o["rider_stage"]=="atCust" and
            not one(db,"SELECT 1 FROM admin_order_cases WHERE order_id=? AND status='code_reissued'",(o["id"],))),
        canCancelNonDelivery=bool(collected and o["status"] not in CLOSED))

def case_view(db,c):
    if not c: fail("Order case not found",404)
    o=one(db,"SELECT * FROM orders WHERE id=?",(c["order_id"],))
    return dict(id=c["id"],orderId=c["order_id"],category=c["category"],note=c["note"],
        status=c["status"],createdAt=c["created_at"],reviewedAt=c["reviewed_at"],reviewNote=c["review_note"],
        openedBy=c["opened_by"],reviewedBy=c["reviewed_by"],**eligibility(db,o))

@router.get(P+"/cases")
def cases(request:Request,limit:Limit=25,cursor:Cursor=None,status:CaseStatus|None=None,order_id:Id|None=None):
    with transaction() as db:
        actor(db,request,"admin")
        sql="SELECT * FROM admin_order_cases WHERE true"; args=[]
        if status:sql+=" AND status=?";args.append(status)
        if order_id:sql+=" AND order_id=?";args.append(order_id)
        return page(db,sql,args,limit,cursor,lambda c:case_view(db,c))

@router.post(P+"/cases",status_code=201)
def create_case(body:CaseInput,request:Request):
    throttle(request,"admin-case",25)
    with transaction(True) as db:
        u=actor(db,request,"admin")
        note=text(body.note,1000,True)
        if len(note)<5:fail("Provide a descriptive case note",422)
        previous=one(db,"SELECT * FROM admin_order_cases WHERE opened_by=? AND request_key=?",(u["id"],body.request_key))
        if previous:
            if (previous["order_id"],previous["category"],previous["note"])!=(body.order_id,body.category,note):
                fail("Request key already used for a different case",409)
            return case_view(db,previous)
        o=one(db,"SELECT * FROM orders WHERE id=? FOR UPDATE",(body.order_id,))
        if not o:fail("Order not found",404)
        if o["status"] in CLOSED:fail("Order is already closed",409)
        if one(db,"SELECT 1 FROM admin_order_cases WHERE order_id=? AND status='pending'",(o["id"],)):
            fail("A pending case already exists; open the existing case",409)
        cid=insert(db,"INSERT INTO admin_order_cases(order_id,opened_by,request_key,category,note,created_at) VALUES(?,?,?,?,?,?)",
            (o["id"],u["id"],body.request_key,body.category,note,now()))
        audit(db,u["id"],f"Order #{o['id']}: exception case #{cid} opened")
        return case_view(db,one(db,"SELECT * FROM admin_order_cases WHERE id=?",(cid,)))

@router.get(P+"/cases/{case_id}")
def get_case(case_id:Id, request:Request):
    with transaction() as db:
        actor(db,request,"admin")
        return case_view(db,one(db,"SELECT * FROM admin_order_cases WHERE id=?",(case_id,)))

@router.post(P+"/cases/{case_id}/review")
def review_case(case_id:Id,body:Decision,request:Request):
    throttle(request,"admin-case-review",12)
    with transaction(True) as db:
        u=actor(db,request,"admin")
        c=one(db,"SELECT * FROM admin_order_cases WHERE id=? FOR UPDATE",(case_id,))
        if not c:fail("Order case not found",404)
        if c["status"]!="pending":fail("Case already reviewed",409)
        o=one(db,"SELECT * FROM orders WHERE id=? FOR UPDATE",(c["order_id"],))
        e=eligibility(db,o); note=text(body.note,1000,True)
        if len(note)<10:fail("Provide a descriptive review note",422)
        if body.decision=="code_reissued":
            if not e["canReissue"] or c["category"]!="delivery_code" or not body.identity_verified:
                fail("Reissue requires an arriving rider, a delivery-code case, verified customer identity and no prior reissue",409)
            # The previous code must no longer work, even if the handover key was restored.
            while True:
                nonce=secrets.token_hex(32); code=code_for(nonce)
                if hashlib.sha256((o["code_secret"]+code).encode()).hexdigest()!=o["code_digest"]:break
            db.execute("UPDATE orders SET code_secret=?,code_digest=?,code_attempts=0,code_retry_at=0 WHERE id=?",
                (nonce,hashlib.sha256((nonce+code).encode()).hexdigest(),o["id"]))
            db.execute("INSERT INTO order_events(order_id,status,at,actor_id) VALUES(?,?,?,?)",(o["id"],"delivery_code_reissued",now(),u["id"]))
            notify(db,o["customer_id"],"Delivery code updated",f"Open order #{o['id']} in your signed-in customer app to view your new code. Share only at physical delivery.")
            notify(db,o["rider_id"],"Delivery verification updated",f"Order #{o['id']}: ask the customer for their current code at delivery. Never obtain it remotely.")
        elif body.decision=="non_delivery_cancelled":
            if c["category"]!="non_delivery" or not e["canCancelNonDelivery"] or not body.undelivered_confirmed or not body.customer_informed or (e["payment"]=="cod" and not body.no_cash_outstanding):
                fail("Confirm physical non-delivery, customer notification and (for COD) no outstanding collected cash",409)
            db.execute("UPDATE orders SET reason=? WHERE id=?",("Verified non-delivery; admin case #"+str(case_id),o["id"]))
            event(db,o,"cancelled",u,"Operations confirmed non-delivery after collection; any eligible online refund requires separate review.")
            if o["rider_id"]:notify(db,o["rider_id"],"Order exception closed",f"Order #{o['id']} cancelled for verified non-delivery. No delivery earnings were created; contact support if disputed.")
            owner=one(db,"SELECT owner_id FROM restaurants WHERE id=?",(o["restaurant_id"],))
            notify(db,owner["owner_id"],"Order exception closed",f"Order #{o['id']} cancelled after collection. Review stock and compensation with support; no delivered-order settlement was created.")
        db.execute("UPDATE admin_order_cases SET status=?,reviewed_by=?,reviewed_at=?,review_note=? WHERE id=?",
            (body.decision,u["id"],now(),note,case_id))
        audit(db,u["id"],f"Order #{o['id']}: case #{case_id} {body.decision}")
        return case_view(db,one(db,"SELECT * FROM admin_order_cases WHERE id=?",(case_id,)))

@router.get(P+"/payments")
def payments(request:Request,limit:Limit=25,cursor:Annotated[str|None,Query(max_length=150)]=None,
             status:Annotated[str|None,Query(max_length=40)]=None,q:Search=None):
    with transaction() as db:
        actor(db,request,"admin")
        sql="""SELECT p.id,p.status,p.amount,p.currency,p.order_id,p.created_at,p.updated_at,
          p.refund_status,p.refund_id,p.gateway_payment_id,o.status order_status
          FROM payment_intents p LEFT JOIN orders o ON o.id=p.order_id WHERE true"""
        args=[]
        if status=="review":sql+=" AND p.status IN ('captured_review','refund_required','refund_review','refund_pending','refund_submitting')"
        elif status:sql+=" AND p.status=?";args.append(status)
        if q:sql+=" AND (p.id=? OR p.order_id::text=?)";args.extend([q.strip().lstrip("#"),q.strip().lstrip("#")])
        if cursor is not None:
            match=re.fullmatch(r"([0-9]{1,19}):([A-Za-z0-9_-]{1,120})",cursor)
            if not match or int(match[1])>MAX_BIGINT:fail("Invalid payment cursor",422)
            sql+=" AND (p.created_at,p.id)<(?,?)";args.extend([int(match[1]),match[2]])
        recs=rows(db,sql+" ORDER BY p.created_at DESC,p.id DESC LIMIT ?",(*args,limit+1))
        def project(p):
            return dict(id=p["id"],status=p["status"],amount=p["amount"],currency=p["currency"],orderId=p["order_id"],
                orderStatus=p["order_status"],createdAt=p["created_at"],updatedAt=p["updated_at"],refundStatus=p["refund_status"],
                canRefund=bool(p["gateway_payment_id"] and not p["refund_id"] and p["status"] in ("captured_review","refund_required","completed")
                    and (not p["order_id"] or p["order_status"] in ("cancelled","rejected"))))
        return page_result(recs,limit,lambda rs:[project(r) for r in rs],lambda r:f"{r['created_at']}:{r['id']}")

@router.get(P+"/settlements")
def settlements(request:Request,limit:Limit=25,cursor:Cursor=None,payee:Literal["restaurant","rider"]="restaurant",
                status:Literal["paid","unpaid"]|None=None,q:Search=None):
    with transaction() as db:
        actor(db,request,"admin")
        prefix="r:" if payee=="restaurant" else "d:"
        sql="""SELECT o.*,u.name rider_name,s.paid_at,s.reference FROM orders o LEFT JOIN users u ON u.id=o.rider_id
            LEFT JOIN settlements s ON s.key=(? || o.id::text) WHERE o.status='delivered'"""
        args=[prefix]
        if payee=="rider":sql+=" AND o.rider_id IS NOT NULL"
        if status:sql+=" AND s.paid_at IS "+("NOT NULL" if status=="paid" else "NULL")
        if q:sql+=" AND o.id::text=?";args.append(q.strip().lstrip("#"))
        def project(o):
            p=load(o["payload"])
            finances=settlement_for(o) if payee=="restaurant" else dict(gross=p["riderPay"]["t"],net=p["riderPay"]["t"],commission=0,gst=0)
            return dict(id=o["id"],key=prefix+str(o["id"]),name=p["restaurantName"] if payee=="restaurant" else o["rider_name"],
                paidAt=o["paid_at"],reference=o["reference"],deliveredAt=o["delivered_at"],**finances)
        return page(db,sql,args,limit,cursor,project,"o.id")

@router.get(P+"/audit")
def audit_page(request:Request,limit:Limit=25,cursor:Cursor=None,period:Period="week",q:Search=None):
    with transaction() as db:
        actor(db,request,"admin")
        sql="""SELECT a.id,a.at,a.action,a.actor_id,u.role FROM audit_log a LEFT JOIN users u ON u.id=a.actor_id WHERE a.at>=?"""
        args=[since(period)]
        if q:sql+=" AND strpos(lower(a.action),lower(?))>0";args.append(q)
        return page(db,sql,args,limit,cursor,lambda r:dict(id=r["id"],at=r["at"],action=r["action"],actorId=r["actor_id"],role=r["role"]),"a.id")

@router.get(P+"/privacy")
def privacy(request:Request,limit:Limit=25,cursor:Cursor=None,status:Literal["pending","withdrawn"]|None=None):
    with transaction() as db:
        actor(db,request,"admin")
        sql="""SELECT p.id,p.user_id,p.ticket_id,p.status,p.created_at,t.status ticket_status FROM customer_privacy_requests p
          JOIN tickets t ON t.id=p.ticket_id WHERE true""";args=[]
        if status:sql+=" AND p.status=?";args.append(status)
        return page(db,sql,args,limit,cursor,lambda r:dict(id=r["id"],userId=r["user_id"],ticketId=r["ticket_id"],
            status=r["status"],at=r["created_at"],ticketStatus=r["ticket_status"]),"p.id")

@router.get(P+"/reports")
def reports(request:Request,limit:Limit=25,cursor:Cursor=None,period:Period="week"):
    with transaction() as db:
        actor(db,request,"admin")
        return page(db,"SELECT id,status,created_at,payload FROM orders WHERE created_at>=?",[since(period)],limit,cursor,
          lambda o:dict(id=o["id"],at=o["created_at"],status=o["status"],restaurant=load(o["payload"])["restaurantName"],
          total=load(o["payload"])["bill"]["total"],payment=load(o["payload"])["payment"]))

@router.get(P+"/reviews")
def reviews(request:Request,limit:Limit=25,cursor:Cursor=None,kind:Literal["documents","riders","releases"]="documents"):
    with transaction() as db:
        actor(db,request,"admin")
        if kind=="documents":
            sql="""SELECT r.id,r.profile::jsonb->>'name' name,r.status
               FROM restaurants r WHERE EXISTS (SELECT 1 FROM restaurant_verification_documents d
                  WHERE d.restaurant_id=r.id AND d.status='pending')"""
            return page(db,sql,[],limit,cursor,lambda r:dict(id=r["id"],name=r["name"],status=r["status"]), "r.id")
        if kind=="riders":
            sql="""SELECT v.id,v.rider_id target,u.name,v.submitted_at at FROM rider_verification_requests v
                    JOIN users u ON u.id=v.rider_id WHERE v.status='pending'"""
            return page(db,sql,[],limit,cursor,lambda r:dict(id=r["id"],target=r["target"],name=r["name"],at=r["at"]),"v.id")
        sql="""SELECT r.ticket_id id,r.order_id target,u.name,r.created_at at FROM rider_release_requests r
                  JOIN users u ON u.id=r.rider_id WHERE r.status='pending'"""
        return page(db,sql,[],limit,cursor,lambda r:dict(id=r["id"],target=r["target"],name=r["name"],at=r["at"]),"r.ticket_id")
