"""Phase 4 admin operations against real PostgreSQL and mocked/offline finance."""
from app.connected import db
from tests.test_phase3 import fixture, call, cart
from tests.test_partner_ops import command
from tests.test_rider_ops import ready_rider, job
ROOT="/admin/operations"

def arrive(f,key="admin-case-order"):
    ready_rider(f);oid=job(f,key)
    command(f,"partner","moveOrder",oid,"ready")
    command(f,"rider","step",oid,"atRest")
    _,u,_,_,_=f
    with db.transaction() as tx:
        o=db.one(tx,"SELECT pickup_required FROM orders WHERE id=?",(oid,))
    if o["pickup_required"]:call(f,"partner",f"/partner/operations/orders/{oid}/pickup-confirmation",{"rider_id":u["rider"]["id"]})
    command(f,"rider","step",oid,"picked")
    command(f,"rider","step",oid,"atCust")
    return oid

def get_filtered(f,path,**params):
    response=f[0].get("/api/v1"+path,headers=f[2]["admin"],params=params)
    assert response.status_code==200,response.text
    return response.json()

def new_case(f,oid,category,key):
    return call(f,"admin",ROOT+"/cases",dict(order_id=oid,category=category,note="Verified operational issue under review",request_key=key),201)

def test_code_reissue_preserves_delivery_verification(fixture):
    f=fixture;oid=arrive(f);path=f"/customer/orders/{oid}"
    old=call(f,"customer",path)["handoverCode"]
    command(f,"admin","cancelOrder",oid,"Code failure",status=409)
    c=new_case(f,oid,"delivery_code","admin-case-reissue")
    assert c["canReissue"] and "handoverCode" not in c and "code_secret" not in c
    assert new_case(f,oid,"delivery_code","admin-case-reissue")["id"]==c["id"]
    call(f,"admin",ROOT+"/cases",dict(order_id=oid,category="other",note="Duplicate review",request_key="another-case-key-01"),409)
    p=ROOT+f"/cases/{c['id']}/review"
    body=dict(decision="code_reissued",note="Identity verified through support procedure")
    call(f,"rider",p,{**body,"identity_verified":True},403)
    call(f,"admin",p,body,409)
    v=call(f,"admin",p,{**body,"identity_verified":True})
    assert v["status"]=="code_reissued" and not v["canReissue"]
    new=call(f,"customer",path)["handoverCode"]
    assert old!=new
    command(f,"rider","deliver",oid,old,status=409)
    c2=new_case(f,oid,"delivery_code","second-case-reissue")
    assert not c2["canReissue"]
    call(f,"admin",ROOT+f"/cases/{c2['id']}/review",{**body,"identity_verified":True},409)
    command(f,"rider","deliver",oid,new)
    assert call(f,"customer",path)["serverStatus"]=="delivered"
    assert call(f,"customer",path)["handoverCode"]==""
    call(f,"admin",ROOT+f"/cases/{c2['id']}/review",dict(decision="closed_without_action",note="Customer delivery completed after reissue"))
    assert any("code_reissued" in row["action"] for row in call(f,"admin",ROOT+"/audit")["items"])
    for p in ("dashboard","cases","dispatch","payments","settlements","audit","privacy","reports","reviews"):
        call(f,"customer",ROOT+"/"+p,status=403)

def test_collected_non_delivery_requires_confirmation_and_preserves_accounting(fixture):
    f=fixture;oid=arrive(f,"admin-nondelivery-order");_,u,_,_,did=f
    c=new_case(f,oid,"non_delivery","admin-case-nondelivery")
    p=ROOT+f"/cases/{c['id']}/review"
    body=dict(decision="non_delivery_cancelled",note="Investigated confirmed undelivered order",undelivered_confirmed=True,customer_informed=True)
    call(f,"admin",p,body,409)
    with db.transaction() as tx:
        stock=db.one(tx,"SELECT quantity FROM dish_inventory WHERE dish_id=?",(did,))["quantity"]
        cash=db.one(tx,"SELECT cash FROM rider_profiles WHERE user_id=?",(u["rider"]["id"],))["cash"]
    v=call(f,"admin",p,{**body,"no_cash_outstanding":True})
    assert v["status"]=="non_delivery_cancelled"
    assert call(f,"customer",f"/customer/orders/{oid}")["serverStatus"]=="cancelled"
    assert call(f,"admin",ROOT+"/settlements")["items"]==[]
    with db.transaction() as tx:
        assert db.one(tx,"SELECT quantity FROM dish_inventory WHERE dish_id=?",(did,))["quantity"]==stock
        assert db.one(tx,"SELECT cash FROM rider_profiles WHERE user_id=?",(u["rider"]["id"],))["cash"]==cash
        assert not db.one(tx,"SELECT 1 FROM cash_records WHERE kind='delivery'")
    call(f,"admin",p,{**body,"no_cash_outstanding":True},409)

def test_operational_dashboard_and_keyset_finance(fixture):
    f=fixture;oid=arrive(f,"admin-settlement-order")
    code=call(f,"customer",f"/customer/orders/{oid}")["handoverCode"]; command(f,"rider","deliver",oid,code)
    assert call(f,"admin",ROOT+"/dashboard")["deliveries"]==1
    first=get_filtered(f,ROOT+"/settlements",status="unpaid")["items"][0]
    assert first["key"]==f"r:{oid}" and first["net"]>0
    command(f,"admin","markPaid",first["key"],"TEST-TRANSFER")
    assert get_filtered(f,ROOT+"/settlements",status="unpaid")["items"]==[]
    assert get_filtered(f,ROOT+"/settlements",status="paid")["items"][0]["reference"]=="TEST-TRANSFER"
    command(f,"admin","markPaid",first["key"],"DUPLICATE",status=409)
    assert call(f,"admin",ROOT+"/settlements",payee="rider")["items"][0]["key"]==f"d:{oid}"
    _,u,_,_,_=f
    with db.transaction(True) as tx:
        for i,st in enumerate(("captured_review","refund_required","refund_pending")):
            tx.execute("""INSERT INTO payment_intents(id,customer_id,idempotency,amount,checkout_data,status,created_at,updated_at,gateway_payment_id)
                        VALUES(?,?,?,?,?,?,?,?,?)""",(f"testpay{i}",u["customer"]["id"],f"qa-pay-{i}",10000,"{}",st,db.now()+i,db.now(),f"pay_QA{i}"))
    p=get_filtered(f,ROOT+"/payments",status="review",limit=1)
    assert p["hasMore"] and p["items"][0]["status"]=="refund_pending" and not p["items"][0]["canRefund"]
    second=get_filtered(f,ROOT+"/payments",status="review",limit=1,cursor=p["nextCursor"])
    assert second["items"][0]["id"]!=p["items"][0]["id"] and second["items"][0]["canRefund"]
    call(f,"admin",ROOT+"/payments",cursor="bad",status=422)
    assert call(f,"admin",ROOT+"/reports",period="today")["items"][0]["id"]==oid
    assert call(f,"admin",ROOT+"/reviews",kind="documents")["items"]==[]
    assert call(f,"admin",ROOT+"/reviews",kind="riders")["items"]==[]
    assert call(f,"admin",ROOT+"/reviews",kind="releases")["items"]==[]

def test_collected_online_case_queues_refund_not_provider_call(fixture,monkeypatch):
    from app.connected.domain import place
    from app.connected import providers
    f=fixture;_,u,_,_,_=f
    ready_rider(f)
    body={**cart(f),"payment":"online","idempotency":"admin-online-case"}
    with db.transaction(True) as tx:
        tx.execute("""INSERT INTO payment_intents(id,customer_id,idempotency,amount,checkout_data,status,gateway_payment_id,created_at,updated_at)
          VALUES(?,?,?,?,?,'captured_review',?,?,?)""",("admin-test-intent",u["customer"]["id"],body["idempotency"],
           round(body["expected_total"]*100),db.dump(body),"pay_fixture",db.now(),db.now()))
        oid=place(tx,u["customer"],body,captured_intent="admin-test-intent")
        tx.execute("UPDATE payment_intents SET order_id=?,status='completed' WHERE id='admin-test-intent'",(oid,))
    command(f,"partner","acceptOrder",oid,15)
    command(f,"rider","accept",oid)
    command(f,"partner","moveOrder",oid,"ready")
    for stage in ("atRest","picked","atCust"):command(f,"rider","step",oid,stage)
    calls=[]
    def mock_provider(path,body):
        calls.append(path)
        return dict(id="rfnd_fixture",amount=body["amount"],payment_id="pay_fixture",status="processed")
    monkeypatch.setattr(providers,"razorpay",mock_provider)
    case=new_case(f,oid,"non_delivery","online-nondelivery-case")
    call(f,"admin",ROOT+f"/cases/{case['id']}/review",dict(decision="non_delivery_cancelled",note="Confirmed non-delivery after investigation",
          undelivered_confirmed=True,customer_informed=True))
    assert not calls
    payment=get_filtered(f,ROOT+"/payments",status="review")["items"][0]
    assert payment["status"]=="refund_required" and payment["canRefund"]
    result=call(f,"admin","/admin/payments/admin-test-intent/refund",{"reason":"Verified non-delivery"})
    assert result["status"]=="refunded" and len(calls)==1
    call(f,"admin","/admin/payments/admin-test-intent/refund",{"reason":"Duplicate submission"},409)
    assert len(calls)==1
