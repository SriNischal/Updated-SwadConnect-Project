"""Customer operational APIs: owned order documents, cancellation, support, and privacy.
All monetary values come from the stored order; no client-authorized refunds or deletion.
"""
from typing import Annotated, Literal
from fastapi import APIRouter, Depends, Query, Request
from fastapi.security import HTTPBearer
from pydantic import BaseModel, Field
from .db import transaction, one, rows, insert, now, load, audit, notify
from .domain import order_by_id, event, quote_dishes, open_restaurant
from .validation import fail, text, rupees
from .security import actor, verify_password, password_hash, token_hash
from .api import throttle
from .pagination import decode, page_result, MAX_BIGINT

router = APIRouter(prefix="/customer/operations", tags=["Customer operations"], dependencies=[Depends(HTTPBearer(auto_error=False))])
Id = Annotated[int, Field(ge=1, le=2**53-1)]
Topic = Literal["Missing or wrong item", "Order delayed", "Food quality", "Payment or refund", "Rider behaviour", "Cancellation help", "Unable to receive order", "Something else"]
Reason = Literal["Ordered by mistake", "Change of plans", "Incorrect address", "Payment concern", "Delivery taking too long", "Other"]

class SupportBody(BaseModel):
    order_id: Id | None = None
    topic: Topic
    message: str = Field(min_length=3, max_length=3000)
    request_key: str = Field(min_length=16, max_length=100)

class CancelBody(BaseModel):
    reason: Reason
    details: str = Field(default="", max_length=200)

class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

class ConfirmPassword(BaseModel):
    password: str = Field(min_length=1, max_length=128)

def owned_order(db, u, order_id):
    return order_by_id(db, order_id, u, "customer")

def public_ticket(t):
    return dict(id=t["id"], orderId=t["order_id"], topic=t["subject"], message=t["message"],
                createdAt=t["at"], status=t["status"], reply=t["reply"])

def order_document(db, o):
    p = load(o["payload"])
    payment = one(db, "SELECT status,refund_status,amount,updated_at FROM payment_intents WHERE order_id=? AND customer_id=?",(o["id"],o["customer_id"]))
    return dict(orderId=o["id"], restaurantName=p["restaurantName"], placedAt=o["created_at"],
                deliveredAt=o["delivered_at"] or None, status=o["status"], reason=o["reason"] or "",
                items=[dict(name=l["name"], quantity=l["qty"], unitPrice=l["unit"], options=l.get("options",[])) for l in p["lines"]],
                bill=p["bill"], paymentMethod=p["payment"],
                payment=dict(status=payment["status"],refundStatus=payment["refund_status"],amountPaise=payment["amount"],updatedAt=payment["updated_at"]) if payment else None)

@router.get("/orders/{order_id}")
def order_details(order_id: int, request: Request):
    with transaction() as db:
        u=actor(db,request,"customer")
        return order_document(db,owned_order(db,u,order_id))


@router.get("/orders/{order_id}/reorder")
def reorder_preview(order_id: int, request: Request):
    with transaction() as db:
        u=actor(db,request,"customer")
        o=owned_order(db,u,order_id)
        if o["status"] not in ("delivered","cancelled","rejected"):
            fail("Reorder after the original order closes",409)
        restaurant=one(db,"SELECT * FROM restaurants WHERE id=?",(o["restaurant_id"],))
        if not restaurant or not open_restaurant(restaurant):
            fail("This restaurant is currently unavailable. Browse another restaurant.",409)
        p=load(o["payload"])
        lines,subtotal=quote_dishes(db,restaurant,p["lines"])
        return dict(restaurantId=p["restaurantId"],lines=lines,subtotal=rupees(subtotal),
                    priceChanged=rupees(subtotal)!=p["bill"]["items"])

@router.post("/orders/{order_id}/cancel")
def cancel_order(order_id: int, body: CancelBody, request: Request):
    throttle(request,"customer-cancel",15)
    details=text(body.details,200)
    reason=body.reason+(": "+details if details else "")
    with transaction(True) as db:
        u=actor(db,request,"customer")
        o=owned_order(db,u,order_id)
        if o["status"]=="cancelled":
            return order_document(db,o) # retry of an already-completed cancellation
        if o["status"]!="placed":
            fail("The restaurant has accepted or closed this order. Contact support for assistance.",409)
        db.execute("UPDATE orders SET reason=? WHERE id=?",(reason,o["id"]))
        event(db,o,"cancelled",u)
        owner=one(db,"SELECT owner_id FROM restaurants WHERE id=?",(o["restaurant_id"],))
        if owner:notify(db,owner["owner_id"],"Order cancelled",f"Order #{o['id']} was cancelled before acceptance.",scope=o["restaurant_id"])
        return order_document(db,owned_order(db,u,order_id))

@router.get("/tickets")
def tickets(request: Request, limit: Annotated[int, Query(ge=1,le=50)]=20, cursor: Annotated[str|None, Query(max_length=19)]=None,
            status: Literal["open","resolved"] | None=None, order_id: Annotated[int|None, Query(ge=1,le=2**53-1)]=None):
    after=decode(cursor) or MAX_BIGINT
    with transaction() as db:
        u=actor(db,request,"customer")
        if order_id is not None:owned_order(db,u,order_id)
        args=[u["id"],after]; clauses=["user_id=?","id<?"]
        if status:clauses.append("status=?");args.append(status)
        if order_id is not None:clauses.append("order_id=?");args.append(order_id)
        rs=rows(db,"SELECT * FROM tickets WHERE "+" AND ".join(clauses)+" ORDER BY id DESC LIMIT ?",(*args,limit+1))
        return page_result(rs,limit,lambda ts:[public_ticket(t) for t in ts],lambda t:str(t["id"]))

@router.post("/tickets",status_code=201)
def create_ticket(body: SupportBody, request: Request):
    throttle(request,"customer-ticket",12)
    msg=text(body.message,3000,True)
    if len(msg)<3:fail("Describe the issue in at least three characters")
    key=text(body.request_key,100,True)
    with transaction(True) as db:
        u=actor(db,request,"customer")
        if body.order_id is not None:owned_order(db,u,body.order_id)
        old=one(db,"SELECT * FROM tickets WHERE user_id=? AND customer_request_key=?",(u["id"],key))
        if old:
            if (old["order_id"],old["subject"],old["message"])!=(body.order_id,body.topic,msg):
                fail("This request reference has already been used",409)
            return public_ticket(old)
        tid=insert(db,"INSERT INTO tickets(user_id,order_id,subject,message,at,customer_request_key) VALUES(?,?,?,?,?,?)",
                   (u["id"],body.order_id,body.topic,msg,now(),key))
        audit(db,u["id"],f"Customer support ticket #{tid} created")
        return public_ticket(one(db,"SELECT * FROM tickets WHERE id=?",(tid,)))

@router.get("/tickets/{ticket_id}")
def ticket_details(ticket_id: int, request: Request):
    with transaction() as db:
        u=actor(db,request,"customer")
        t=one(db,"SELECT * FROM tickets WHERE user_id=? AND id=?",(u["id"],ticket_id))
        if not t:fail("Ticket not found",404)
        return public_ticket(t)

def privacy_record(db, uid):
    p=one(db,"""SELECT p.*,t.status AS ticket_status,t.reply FROM customer_privacy_requests p JOIN tickets t ON t.id=p.ticket_id
              WHERE p.user_id=? ORDER BY p.id DESC LIMIT 1""",(uid,))
    return dict(id=p["id"],ticketId=p["ticket_id"],status=p["status"],createdAt=p["created_at"],
                withdrawnAt=p["withdrawn_at"],ticketStatus=p["ticket_status"],reply=p["reply"]) if p else None

@router.get("/account")
def account(request: Request):
    with transaction() as db:
        u=actor(db,request,"customer")
        phone=one(db,"SELECT phone FROM verified_phones WHERE user_id=?",(u["id"],))
        count=one(db,"SELECT count(*) AS n FROM sessions WHERE user_id=? AND expires>?",(u["id"],now()))["n"]
        return dict(email=u["email"],name=u["name"],verifiedPhone="••••"+phone["phone"][-4:] if phone else None,
                    activeSessions=count,deletionRequest=privacy_record(db,u["id"]))

def authenticate_password(u,password):
    if not verify_password(password,u["password"]):fail("Current password is incorrect",403)

def revoke_sessions(db,uid,except_digest=None):
    if except_digest:
        db.execute("DELETE FROM push_devices WHERE user_id=? AND session_digest<>?",(uid,except_digest))
        db.execute("DELETE FROM sessions WHERE user_id=? AND digest<>?",(uid,except_digest))
    else:
        db.execute("DELETE FROM push_devices WHERE user_id=?",(uid,))
        db.execute("DELETE FROM sessions WHERE user_id=?",(uid,))
    db.execute("UPDATE otp_challenges SET used=1 WHERE user_id=? AND used=0",(uid,))

@router.post("/account/password")
def change_password(body: PasswordChange, request: Request):
    throttle(request,"customer-password",6)
    with transaction(True) as db:
        u=actor(db,request,"customer")
        authenticate_password(u,body.current_password)
        if body.current_password==body.new_password:fail("Choose a different password")
        db.execute("UPDATE users SET password=? WHERE id=?",(password_hash(body.new_password),u["id"]))
        revoke_sessions(db,u["id"])
        audit(db,u["id"],"Customer changed password; sessions revoked")
        return {"changed":True,"signInRequired":True}

@router.post("/account/sign-out-other-sessions")
def sign_out_others(body: ConfirmPassword, request: Request):
    throttle(request,"customer-sessions",8)
    with transaction(True) as db:
        u=actor(db,request,"customer")
        authenticate_password(u,body.password)
        revoke_sessions(db,u["id"],token_hash(request.headers["Authorization"][7:]))
        audit(db,u["id"],"Customer revoked other sessions")
        return {"ok":True}

@router.post("/account/deletion-request",status_code=201)
def request_deletion(body: ConfirmPassword, request: Request):
    """Manual privacy case intake only; retains records until authorized processing."""
    throttle(request,"privacy-request",6)
    with transaction(True) as db:
        u=actor(db,request,"customer")
        authenticate_password(u,body.password)
        p=privacy_record(db,u["id"])
        if p and p["status"]=="pending":return p
        tid=insert(db,"INSERT INTO tickets(user_id,subject,message,at) VALUES(?,?,?,?)",
                   (u["id"],"Account deletion request","Identity re-confirmed by password. Review outstanding orders, payments and applicable retention obligations before processing. Do not mark the account deleted solely by resolving this ticket.",now()))
        insert(db,"INSERT INTO customer_privacy_requests(user_id,ticket_id,created_at) VALUES(?,?,?)",(u["id"],tid,now()))
        audit(db,u["id"],f"Customer requested account deletion; ticket #{tid}")
        return privacy_record(db,u["id"])

@router.post("/account/deletion-request/withdraw")
def withdraw_deletion(body: ConfirmPassword, request: Request):
    throttle(request,"privacy-withdraw",6)
    with transaction(True) as db:
        u=actor(db,request,"customer")
        authenticate_password(u,body.password)
        p=privacy_record(db,u["id"])
        if not p:fail("No deletion request found",404)
        if p["status"]=="withdrawn":return p
        if p["ticketStatus"]!="open":fail("This request has been reviewed. Contact support for the current status.",409)
        db.execute("UPDATE customer_privacy_requests SET status='withdrawn',withdrawn_at=? WHERE id=?",(now(),p["id"]))
        db.execute("UPDATE tickets SET status='resolved',reply='Customer withdrew the deletion request.' WHERE id=?",(p["ticketId"],))
        audit(db,u["id"],"Customer withdrew account deletion request")
        return privacy_record(db,u["id"])
