"""Razorpay Standard Checkout, captured-payment verification, reconciliation and full refunds.
No order is created from browser claims. Gateway verification is mandatory.
"""
import json, re, uuid
from fastapi import APIRouter, HTTPException, Request, Depends, Header
from fastapi.security import HTTPBearer
from pydantic import BaseModel, Field
from .domain import *
from .security import actor
from .api import throttle
from . import providers

router=APIRouter(tags=["Payments"])
auth=[Depends(HTTPBearer(auto_error=False))]
VALID_IDS={"order":r"order_[A-Za-z0-9]{1,80}","pay":r"pay_[A-Za-z0-9]{1,80}","rfnd":r"rfnd_[A-Za-z0-9]{1,80}"}

def provider_id(value,kind):
    if not isinstance(value,str) or not re.fullmatch(VALID_IDS[kind],value):fail("Invalid payment provider reference")
    return value

def public_payment(p):
    return dict(id=p["id"],status=p["status"],amount=p["amount"],currency=p["currency"],
                gatewayOrderId=p["gateway_order_id"],orderId=p["order_id"],detail=p["detail"],
                createdAt=p["created_at"],refundId=p["refund_id"],refundStatus=p["refund_status"])

def intent(db,i,uid=None):
    p=one(db,"SELECT * FROM payment_intents WHERE id=?",(i,))
    if not p or uid is not None and p["customer_id"]!=uid:fail("Payment not found",404)
    return p

def checkout_response(p):
    return {**public_payment(p),"keyId":providers.env("RAZORPAY_KEY_ID")}

@router.post("/customer/payments/intents",dependencies=auth,status_code=201)
def create_intent(body:dict,request:Request):
    throttle(request,"payment-intent",15)
    if not providers.razorpay_enabled():fail("Online payments are not configured",503)
    with transaction(True) as db:
        u=actor(db,request,"customer")
        idem=text(body.get("idempotency"),100,True)
        if body.get("payment")!="online":fail("Select online payment")
        if body.get("scheduledFor"):fail("Scheduled online checkout is not available",409)
        previous=one(db,"SELECT * FROM payment_intents WHERE customer_id=? AND idempotency=?",(u["id"],idem))
        # An already captured checkout remains recoverable even if its menu subsequently changes.
        if previous and previous["gateway_payment_id"]:return checkout_response(previous)
        if one(db,"SELECT 1 FROM orders WHERE customer_id=? AND idempotency=?",(u["id"],idem)):fail("This checkout already has an order",409)
        r,a,lines,bill,km=price_quote(db,u,body)
        if money(body.get("expected_total"))!=money(bill["total"]):fail("Cart price changed. Refresh the quote.",409)
        # Persist only the allowed validated checkout fields; never card/bank/PIN data.
        data=dict(restaurant_id=r["public_id"],address_id=a["id"],lines=lines,
                  coupon=text(body.get("coupon") or "",30),tip=bill["tip"],donate=False,payment="online",
                  expected_total=bill["total"],idempotency=idem,note=text(body.get("note",""),500),
                  instructions=[text(x,100) for x in array(body.get("instructions",[]),10)])
        existing=one(db,"SELECT * FROM payment_intents WHERE customer_id=? AND idempotency=?",(u["id"],idem))
        if existing:
            if load(existing["checkout_data"])!=data:fail("Checkout has changed. Start a new checkout.",409)
            if existing["gateway_order_id"]:return checkout_response(existing)
            fail("Order creation is awaiting reconciliation. Do not retry this payment.",409)
        pid=uuid.uuid4().hex
        db.execute("INSERT INTO payment_intents(id,customer_id,idempotency,amount,checkout_data,status,created_at,updated_at) VALUES(?,?,?,?,?,'creating',?,?)",
                   (pid,u["id"],idem,money(bill["total"]),dump(data),now(),now()))
    # Do not hold a database transaction during external calls. A network timeout leaves a reviewable creation record.
    try:
        gateway=providers.razorpay("/orders",{"amount":money(bill["total"]),"currency":"INR","receipt":pid,"notes":{"swad_intent":pid}})
        gid=provider_id(gateway.get("id"),"order")
        if gateway.get("amount")!=money(bill["total"]) or gateway.get("currency")!="INR":fail("Provider amount mismatch",502)
    except HTTPException:
        with transaction(True) as db:db.execute("UPDATE payment_intents SET status='creation_review',detail='Provider order creation uncertain; reconcile dashboard before retry.',updated_at=? WHERE id=?",(now(),pid))
        raise
    with transaction(True) as db:
        db.execute("UPDATE payment_intents SET gateway_order_id=?,status='pending',updated_at=? WHERE id=?",(gid,now(),pid))
        return checkout_response(intent(db,pid))

def finalize_capture(pid, payment):
    """Gateway payment object must have come from an authenticated server-to-server request."""
    payid=provider_id(payment.get("id"),"pay")
    if payment.get("status")!="captured":fail("Payment is not captured yet. Recheck payment status.",409)
    with transaction(True) as db:
        p=intent(db,pid)
        if payment.get("order_id")!=p["gateway_order_id"] or payment.get("amount")!=p["amount"] or payment.get("currency")!="INR":fail("Payment does not match checkout",409)
        if p["gateway_payment_id"]:
            if p["gateway_payment_id"]!=payid:fail("Another payment is already associated; reconcile with provider",409)
            return public_payment(p)
        if p["status"] not in ("pending","creation_review"):fail("Checkout cannot accept a payment in its current state",409)
        if one(db,"SELECT id FROM payment_intents WHERE gateway_payment_id=?",(payid,)):fail("Payment already associated",409)
        db.execute("UPDATE payment_intents SET gateway_payment_id=?,status='captured_review',updated_at=? WHERE id=?",(payid,now(),pid))
        user=one(db,"SELECT * FROM users WHERE id=? AND blocked=0",(p["customer_id"],))
        db.execute("SAVEPOINT paid_order")
        try:
            if not user:fail("Customer account unavailable",409)
            data=load(p["checkout_data"])
            oid=place(db,user,data,captured_intent=pid)
        except HTTPException:
            db.execute("ROLLBACK TO paid_order");db.execute("RELEASE paid_order")
            db.execute("UPDATE payment_intents SET detail='Payment captured but checkout is no longer valid. Admin must review or refund.',updated_at=? WHERE id=?",(now(),pid))
            notify(db,p["customer_id"],"Payment needs review","Your payment was captured but an order could not be created. Contact support; do not pay again.")
        else:
            db.execute("RELEASE paid_order")
            db.execute("UPDATE payment_intents SET status='completed',order_id=?,updated_at=? WHERE id=?",(oid,now(),pid))
        return public_payment(intent(db,pid))

class VerifyPayment(BaseModel):
    razorpay_order_id:str=Field(max_length=100)
    razorpay_payment_id:str=Field(max_length=100)
    razorpay_signature:str=Field(max_length=100)

@router.post("/customer/payments/{payment_id}/verify",dependencies=auth)
def verify_payment(payment_id:str,body:VerifyPayment,request:Request):
    throttle(request,"payment-verify",30)
    with transaction() as db:
        u=actor(db,request,"customer");p=intent(db,payment_id,u["id"])
        gid=p["gateway_order_id"]
    if not gid or body.razorpay_order_id!=gid or not providers.sign_valid((gid+"|"+body.razorpay_payment_id).encode(),body.razorpay_signature,providers.env("RAZORPAY_KEY_SECRET")):fail("Payment signature verification failed",400)
    pay=providers.razorpay("/payments/"+provider_id(body.razorpay_payment_id,"pay"))
    return finalize_capture(payment_id,pay)

@router.post("/customer/payments/{payment_id}/reconcile",dependencies=auth)
def reconcile_payment(payment_id:str,request:Request):
    throttle(request,"reconcile-payment",20)
    with transaction() as db:
        u=actor(db,request,"customer");p=intent(db,payment_id,u["id"])
        if p["gateway_payment_id"] or not p["gateway_order_id"]:return public_payment(p)
        gid=provider_id(p["gateway_order_id"],"order")
    result=providers.razorpay("/orders/"+gid+"/payments")
    captures=[v for v in result.get("items",[]) if v.get("status")=="captured"]
    if len(captures)>1:fail("Multiple captured payments require manual reconciliation",409)
    return finalize_capture(payment_id,captures[0]) if captures else public_payment(p)

@router.get("/customer/payments",dependencies=auth)
def customer_payments(request:Request):
    with transaction() as db:
        u=actor(db,request,"customer")
        return [public_payment(p) for p in rows(db,"SELECT * FROM payment_intents WHERE customer_id=? ORDER BY created_at DESC",(u["id"],))]

@router.get("/admin/payments",dependencies=auth)
def admin_payments(request:Request):
    with transaction() as db:
        actor(db,request,"admin")
        return [public_payment(p) for p in rows(db,"SELECT * FROM payment_intents ORDER BY created_at DESC LIMIT 500")]

@router.post("/payments/webhook")
async def payment_webhook(request:Request):
    # Request size bound before parsing. Signature verification uses the unmodified raw body.
    raw=await request.body()
    if len(raw)>262144:fail("Webhook too large",413)
    if not providers.sign_valid(raw,request.headers.get("x-razorpay-signature"),providers.env("RAZORPAY_WEBHOOK_SECRET")):fail("Invalid webhook signature",401)
    try:event=json.loads(raw);entity=event.get("payload",{}).get("payment",{}).get("entity",{})
    except (ValueError,AttributeError):fail("Invalid webhook",400)
    if event.get("event")=="payment.captured":
        gid=provider_id(entity.get("order_id"),"order");payid=provider_id(entity.get("id"),"pay")
        with transaction() as db:p=one(db,"SELECT * FROM payment_intents WHERE gateway_order_id=?",(gid,))
        if p:finalize_capture(p["id"],providers.razorpay("/payments/"+payid))
    elif event.get("event") in ("refund.processed","refund.failed"):
        ref=event.get("payload",{}).get("refund",{}).get("entity",{})
        if isinstance(ref,dict) and isinstance(ref.get("id"),str):
            with transaction(True) as db:
                p=one(db,"SELECT * FROM payment_intents WHERE refund_id=?",(ref["id"],))
                if p and ref.get("payment_id")==p["gateway_payment_id"] and ref.get("amount")==p["amount"]:
                    processed=event["event"]=="refund.processed"
                    db.execute("UPDATE payment_intents SET status=?,refund_status=?,updated_at=? WHERE id=?",("refunded" if processed else "refund_review","processed" if processed else "failed",now(),p["id"]))
                    notify(db,p["customer_id"],"Refund update","Your refund was processed by the payment provider." if processed else "Your refund requires review.")
    return {"received":True}

class Refund(BaseModel):
    reason:str=Field(min_length=3,max_length=300)

@router.post("/admin/payments/{payment_id}/refund",dependencies=auth)
def refund_payment(payment_id:str,body:Refund,request:Request):
    """Full refunds only; explicit admin action after cancellation or captured-without-order."""
    throttle(request,"refund",8)
    with transaction(True) as db:
        u=actor(db,request,"admin");p=intent(db,payment_id)
        if not p["gateway_payment_id"] or p["refund_id"] or p["status"] not in ("captured_review","refund_required","completed"):fail("Payment is not eligible for a new refund",409)
        if p["order_id"]:
            o=one(db,"SELECT status FROM orders WHERE id=?",(p["order_id"],))
            if o["status"] not in ("cancelled","rejected"):fail("Only cancelled or rejected orders are eligible for full refund",409)
        db.execute("UPDATE payment_intents SET status='refund_submitting',detail=?,updated_at=? WHERE id=?",(text(body.reason,300,True),now(),p["id"]))
        audit(db,u["id"],f"Full refund requested for payment {p['id']}")
    try:
        ref=providers.razorpay("/payments/"+provider_id(p["gateway_payment_id"],"pay")+"/refund",{"amount":p["amount"],"notes":{"swad_intent":p["id"]}})
        rid=provider_id(ref.get("id"),"rfnd")
        if ref.get("amount")!=p["amount"] or ref.get("payment_id")!=p["gateway_payment_id"]:fail("Refund response mismatch",502)
    except HTTPException:
        with transaction(True) as db:db.execute("UPDATE payment_intents SET status='refund_review',detail='Refund submission uncertain. Check provider dashboard before any further action.',updated_at=? WHERE id=?",(now(),p["id"]))
        raise
    with transaction(True) as db:
        state=ref.get("status","pending")
        db.execute("UPDATE payment_intents SET status=?,refund_id=?,refund_status=?,updated_at=? WHERE id=?",("refunded" if state=="processed" else "refund_review" if state=="failed" else "refund_pending",rid,state,now(),p["id"]))
        notify(db,p["customer_id"],"Refund update","Refund submitted to the payment provider. Check payment history for status.")
        return public_payment(intent(db,p["id"]))
