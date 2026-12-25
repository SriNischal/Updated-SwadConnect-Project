"""End-to-end customer operations over an isolated PostgreSQL schema."""
import json
from app.connected import db
from app.connected.domain import place
from app.connected.security import session
from tests.test_phase3 import fixture, call, cart

ROOT="/customer/operations"

def make_order(f,key="customer-ops-order"):
    return call(f,"customer","/customer/orders",{**cart(f),"payment":"cod","idempotency":key},201)["id"]

def test_receipt_cancel_and_stock(fixture):
    f=fixture;_,u,h,r,did=f
    oid=make_order(f);path=f"{ROOT}/orders/{oid}"
    summary=call(f,"customer",path)
    assert summary["items"][0]["quantity"]==2
    assert summary["bill"]["total"]>0
    assert "handoverCode" not in json.dumps(summary)
    assert "code_secret" not in json.dumps(summary)
    assert summary["status"]=="placed" and summary["payment"] is None
    call(f,"guest",path,status=404)
    call(f,"partner",path,status=403)
    call(f,"guest",path+"/cancel",{"reason":"Change of plans"},404)
    cancelled=call(f,"customer",path+"/cancel",{"reason":"Ordered by mistake","details":"Test order"})
    assert cancelled["status"]=="cancelled" and "Test order" in cancelled["reason"]
    assert cancelled["bill"]==summary["bill"]
    assert call(f,"customer",path+"/cancel",{"reason":"Other"})["reason"]==cancelled["reason"]
    with db.transaction() as tx:
        assert db.one(tx,"SELECT quantity FROM dish_inventory WHERE dish_id=?",(did,))["quantity"]==50
        assert db.one(tx,"SELECT count(*) n FROM order_events WHERE order_id=? AND status='cancelled'",(oid,))["n"]==1
    second=make_order(f,"customer-ops-accepted")
    call(f,"partner","/partner/actions/acceptOrder",{"args":[second,12]})
    call(f,"customer",f"{ROOT}/orders/{second}/cancel",{"reason":"Other"},409)

def test_online_refund_state(fixture):
    f=fixture;_,u,h,r,did=f
    body={**cart(f),"payment":"online","idempotency":"customer-ops-online"}
    # Represent a provider-verified capture using only test data in the isolated schema.
    with db.transaction(True) as tx:
        tx.execute("""INSERT INTO payment_intents(id,customer_id,idempotency,amount,checkout_data,status,gateway_payment_id,created_at,updated_at)
            VALUES(?,?,?,?,?,'captured_review',?,?,?)""",("test-intent",u["customer"]["id"],body["idempotency"],round(body["expected_total"]*100),db.dump(body),"pay_fixture",db.now(),db.now()))
        oid=place(tx,u["customer"],body,captured_intent="test-intent")
        tx.execute("UPDATE payment_intents SET order_id=?,status='completed' WHERE id='test-intent'",(oid,))
    doc=call(f,"customer",f"{ROOT}/orders/{oid}")
    assert doc["paymentMethod"]=="online" and doc["payment"]["status"]=="completed"
    assert "gatewayPaymentId" not in doc["payment"]
    result=call(f,"customer",f"{ROOT}/orders/{oid}/cancel",{"reason":"Payment concern"})
    assert result["payment"]["status"]=="refund_required"
    assert result["payment"]["refundStatus"] is None

def test_support_submission_history_admin_reply_and_ownership(fixture):
    f=fixture;oid=make_order(f)
    body=dict(order_id=oid,topic="Missing or wrong item",message="One dish missing",request_key="test-customer-request-1")
    call(f,"guest",ROOT+"/tickets",body,404)
    t=call(f,"customer",ROOT+"/tickets",body,201)
    assert call(f,"customer",ROOT+"/tickets",body,201)["id"]==t["id"]
    call(f,"customer",ROOT+"/tickets",{**body,"message":"Different message"},409)
    for n in range(2):
        call(f,"customer",ROOT+"/tickets",{"topic":"Something else","message":"Test account question","request_key":f"test-customer-request-{n+2}"},201)
    call(f,"guest",ROOT+"/tickets/"+str(t["id"]),status=404)
    assert call(f,"guest",ROOT+"/tickets")["items"]==[]
    call(f,"guest",ROOT+"/tickets",status=404,order_id=oid)
    page=call(f,"customer",ROOT+"/tickets",limit=1)
    assert page["hasMore"]
    nextpage=call(f,"customer",ROOT+"/tickets",limit=1,cursor=page["nextCursor"])
    assert page["items"][0]["id"]!=nextpage["items"][0]["id"]
    call(f,"admin","/admin/actions/replyTicket",{"args":[t["id"],"We will investigate."]})
    call(f,"admin","/admin/actions/resolveTicket",{"args":[t["id"]]})
    assert call(f,"customer",ROOT+"/tickets",order_id=oid)["items"][0]["reply"]=="We will investigate."
    resolved=call(f,"customer",ROOT+"/tickets/"+str(t["id"]))
    assert resolved["status"]=="resolved"

def test_password_and_session_revocation(fixture):
    f=fixture;c,u,h,_,_=f
    with db.transaction(True) as tx:
        second={"Authorization":"Bearer "+session(tx,u["customer"])["access_token"]}
    a=call(f,"customer",ROOT+"/account")
    assert a["activeSessions"]==2 and a["email"]=="customer@phase3.test"
    call(f,"customer",ROOT+"/account/sign-out-other-sessions",{"password":"wrong"},403)
    call(f,"customer",ROOT+"/account/sign-out-other-sessions",{"password":"TestPassword123"})
    assert c.get("/api/v1/auth/me",headers=second).status_code==401
    assert call(f,"customer",ROOT+"/account")["activeSessions"]==1
    call(f,"customer",ROOT+"/account/password",{"current_password":"wrong","new_password":"NewPassword123"},403)
    assert call(f,"customer",ROOT+"/account/password",{"current_password":"TestPassword123","new_password":"NewPassword123"})["signInRequired"]
    assert c.get("/api/v1/auth/me",headers=h["customer"]).status_code==401
    assert c.post("/api/v1/auth/login",json={"role":"customer","email":"customer@phase3.test","password":"TestPassword123"}).status_code==401
    assert c.post("/api/v1/auth/login",json={"role":"customer","email":"customer@phase3.test","password":"NewPassword123"}).status_code==200

def test_privacy_request_password_required_and_withdrawal(fixture):
    f=fixture;oid=make_order(f)
    call(f,"customer",ROOT+"/account/deletion-request",{"password":"bad"},403)
    p=call(f,"customer",ROOT+"/account/deletion-request",{"password":"TestPassword123"},201)
    assert p["status"]=="pending"
    assert call(f,"customer",ROOT+"/account/deletion-request",{"password":"TestPassword123"},201)["id"]==p["id"]
    assert call(f,"guest",ROOT+"/account")["deletionRequest"] is None
    assert call(f,"customer",ROOT+"/orders/"+str(oid))["status"]=="placed" # no silent erasure
    withdrawn=call(f,"customer",ROOT+"/account/deletion-request/withdraw",{"password":"TestPassword123"})
    assert withdrawn["status"]=="withdrawn" and withdrawn["ticketStatus"]=="resolved"
    assert call(f,"customer",ROOT+"/account")["deletionRequest"]["status"]=="withdrawn"
    another=call(f,"customer",ROOT+"/account/deletion-request",{"password":"TestPassword123"},201)
    assert another["id"]!=p["id"]
    call(f,"admin","/admin/actions/resolveTicket",{"args":[another["ticketId"]]})
    call(f,"customer",ROOT+"/account/deletion-request/withdraw",{"password":"TestPassword123"},409)

def test_reorder_current_menu_price_and_availability(fixture):
    f=fixture;_,u,h,r,did=f
    oid=make_order(f)
    url=f"{ROOT}/orders/{oid}/reorder"
    call(f,"customer",url,status=409)
    call(f,"customer",f"{ROOT}/orders/{oid}/cancel",{"reason":"Change of plans"})
    call(f,"guest",url,status=404)
    assert not call(f,"customer",url)["priceChanged"]
    with db.transaction(True) as tx:
        p=db.load(db.one(tx,"SELECT data FROM dishes WHERE id=?",(did,))["data"])
        p["price"]=199
        tx.execute("UPDATE dishes SET data=? WHERE id=?",(db.dump(p),did))
    result=call(f,"customer",url)
    assert result["priceChanged"] and result["lines"][0]["unit"]==199
    with db.transaction(True) as tx:
        tx.execute("UPDATE dish_inventory SET quantity=0 WHERE dish_id=?",(did,))
    call(f,"customer",url,status=409)

def test_phone_verified_registration(fixture,monkeypatch):
    from app.connected import providers
    f=fixture;c,u,h,_,_=f
    phone="+919876543210";sid="VE"+"f"*32
    monkeypatch.setattr(providers,"otp_enabled",lambda:True)
    calls=[]
    def verify(action,data):
        calls.append(action)
        if action=="Verifications":return {"sid":sid,"status":"pending"}
        return {"sid":sid,"status":"approved" if data["Code"]=="123456" else "pending","to":phone}
    monkeypatch.setattr(providers,"verify_api",verify)
    a=c.post("/api/v1/auth/customer-registration/start",json={"phone":phone})
    assert a.status_code==200,a.text
    challenge=a.json()["challenge_id"]
    params={"challenge_id":challenge,"name":"New customer","email":"new@phone.test","password":"TestPassword123","code":"000000"}
    assert c.post("/api/v1/auth/customer-registration/verify",json=params).status_code==400
    with db.transaction() as tx:
        assert not db.one(tx,"SELECT id FROM users WHERE email='new@phone.test'")
    assert c.post("/api/v1/auth/otp/verify",json={"challenge_id":challenge,"code":"123456"}).status_code==400
    params["code"]="123456"
    result=c.post("/api/v1/auth/customer-registration/verify",json=params)
    assert result.status_code==201,result.text
    auth={"Authorization":"Bearer "+result.json()["access_token"]}
    record=c.get("/api/v1/customer/operations/account",headers=auth).json()
    assert record["verifiedPhone"].endswith("3210") and record["email"]=="new@phone.test"
    assert c.post("/api/v1/auth/customer-registration/verify",json=params).status_code==400
    assert c.post("/api/v1/auth/customer-registration/start",json={"phone":phone}).status_code==429
    assert calls.count("Verifications")==1
