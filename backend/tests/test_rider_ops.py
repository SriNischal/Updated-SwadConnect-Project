"""Real PostgreSQL tests for Phase 4 rider operational workflows."""
from app.connected import db
from tests.test_phase3 import fixture,call,cart
from tests.test_partner_ops import command
ROOT="/rider/operations"
ADMIN="/admin/rider-operations"

def ready_rider(f):
    _,u,_,_,_=f
    with db.transaction(True) as tx:
        r=db.one(tx,"SELECT profile FROM rider_profiles WHERE user_id=?",(u["rider"]["id"],))
        tx.execute("UPDATE rider_profiles SET profile=?,kyc='verified' WHERE user_id=?",
            (db.dump({**db.load(r["profile"]),"city":"Vijayawada"}),u["rider"]["id"]))
    command(f,"rider","toggleOnline")

def job(f,key="rider-ops-order"):
    o=call(f,"customer","/customer/orders",{**cart(f),"payment":"cod","idempotency":key},201)
    command(f,"partner","acceptOrder",o["id"],15)
    command(f,"rider","accept",o["id"])
    return o["id"]

def test_offline_verification_and_shift_history(fixture):
    f=fixture;_,u,_,_,_=f;rid=u["rider"]["id"];path=f"{ADMIN}/{rid}/verification"
    assert call(f,"rider",ROOT+"/verification")["kycStatus"]=="pending"
    command(f,"rider","toggleOnline",status=409)
    command(f,"rider","saveProfile",{"name":"Rider","city":"Vijayawada","vehicle":"Bike","plate":"TEST"})
    body={"ready_for_offline_review":True,"request_key":"test-rider-verification"}
    v=call(f,"rider",ROOT+"/verification",body,201);vid=v["request"]["id"]
    assert call(f,"rider",ROOT+"/verification",body,201)["request"]["id"]==vid
    call(f,"customer",ROOT+"/verification",status=403)
    call(f,"rider",path,status=403)
    command(f,"admin","verifyRider",rid,status=409)
    assert call(f,"admin",path)["profile"]["plate"]=="TEST"
    review={"request_id":vid,"decision":"approved","confirmed":True,"note":"Offline sample review completed"}
    assert call(f,"admin",path+"/review",review)["kycStatus"]=="verified"
    call(f,"admin",path+"/review",review,409)
    command(f,"rider","toggleOnline")
    assert call(f,"rider",ROOT+"/shifts")["items"][0]["endedAt"] is None
    command(f,"rider","toggleOnline")
    assert call(f,"rider",ROOT+"/shifts")["items"][0]["endedAt"] is not None
    command(f,"rider","saveProfile",{"name":"Rider","city":"Vijayawada","vehicle":"Scooter","plate":"NEW"})
    assert call(f,"rider",ROOT+"/verification")["kycStatus"]=="pending"
    command(f,"admin","verifyRider",rid,status=409)

def test_release_request_reassigns_without_closing_order(fixture):
    f=fixture;_,u,_,_,_=f;ready_rider(f);oid=job(f);op=f"{ROOT}/orders/{oid}"
    assert call(f,"rider",op)["canRequestRelease"]
    call(f,"customer",op,status=403)
    body={"reason":"Vehicle breakdown before pickup","not_collected":True,"request_key":"test-release-request-1"}
    t=call(f,"rider",op+"/release-request",body,201);tid=t["id"]
    assert call(f,"rider",op+"/release-request",body,201)["id"]==tid
    assert call(f,"admin","/admin/tickets/page")["items"][0]["releaseStatus"]=="pending"
    command(f,"admin","resolveTicket",tid,status=409)
    admin=f"{ADMIN}/releases/{tid}"
    call(f,"rider",admin,status=403)
    assert call(f,"admin",admin)["canRelease"]
    assert call(f,"admin",admin+"/review",{"decision":"approved","confirmed":True,"note":"Confirmed order not collected"})["releaseStatus"]=="approved"
    assert call(f,"rider",op+"/release-request",body,201)["id"]==tid
    assert call(f,"customer",f"/customer/orders/{oid}")["serverStatus"]=="accepted"
    with db.transaction() as tx:
        o=db.one(tx,"SELECT * FROM orders WHERE id=?",(oid,))
        assert o["rider_id"] is None and o["rider_stage"]=="" and o["status"]=="accepted"
        assert db.one(tx,"SELECT quantity FROM dish_inventory WHERE dish_id=?",(f[4],))["quantity"]==48
    command(f,"rider","accept",oid,status=409)
    call(f,"rider",op,status=404)
    assert call(f,"rider",ROOT+"/tickets")["items"][0]["releaseStatus"]=="approved"
    assert call(f,"rider","/rider/deliveries/page",history="rejected")["items"][0]["assignmentReleased"]
    command(f,"rider","toggleOnline")

def test_handover_guard_status_update_earnings_and_cash(fixture):
    f=fixture;_,u,_,r,_=f;ready_rider(f)
    call(f,"partner",f"/partner/operations/{r['id']}/policy",{"accept_timeout_minutes":0,"pickup_required":True})
    oid=job(f,"rider-ops-pay-order");op=f"{ROOT}/orders/{oid}";partner=f"/partner/operations/{r['id']}/orders/{oid}"
    command(f,"rider","step",oid,"atRest")
    assert call(f,"rider",op+"/updates",{"kind":"waiting_at_restaurant"})["updates"][0]["kind"]=="waiting_at_restaurant"
    call(f,"rider",op+"/updates",{"kind":"waiting_at_restaurant"},429)
    release=call(f,"rider",op+"/release-request",{"reason":"Testing release before pickup","not_collected":True,"request_key":"test-release-request-2"},201)
    command(f,"partner","moveOrder",oid,"ready")
    call(f,"partner",partner+"/pickup-confirmation",{"rider_id":u["rider"]["id"]})
    assert not call(f,"rider",op)["canRequestRelease"]
    admin=f"{ADMIN}/releases/{release['id']}"
    call(f,"admin",admin+"/review",{"decision":"approved","confirmed":True,"note":"Cannot release collected order"},409)
    call(f,"admin",admin+"/review",{"decision":"rejected","confirmed":True,"note":"Pickup already confirmed"})
    command(f,"rider","step",oid,"picked")
    command(f,"rider","step",oid,"atCust")
    code=call(f,"customer",f"/customer/orders/{oid}")["handoverCode"]
    for _ in range(5):command(f,"rider","deliver",oid,"0000" if code!="0000" else "0001",status=409)
    detail=call(f,"rider",op)
    assert detail["codeRetryAt"] and "handoverCode" not in detail
    command(f,"rider","deliver",oid,code,status=429)
    with db.transaction(True) as tx:tx.execute("UPDATE orders SET code_retry_at=0 WHERE id=?",(oid,))
    command(f,"rider","deliver",oid,code)
    e=call(f,"rider",ROOT+"/earnings",period="today")
    assert e["counts"]["n"]==1 and e["counts"]["total"]==e["items"][0]["pay"]["t"]
    assert e["counts"]["outstanding"]==e["counts"]["total"]
    command(f,"admin","markPaid",f"d:{oid}","QA-PAID")
    e=call(f,"rider",ROOT+"/earnings",payment="paid")
    assert e["counts"]["paid"]==e["counts"]["total"] and e["items"][0]["reference"]=="QA-PAID"
    cash=call(f,"rider",ROOT+"/cash")
    assert cash["items"][0]["direction"]=="collected" and cash["counts"]["balance"]>0
    command(f,"admin","collectCash",u["rider"]["id"])
    cash=call(f,"rider",ROOT+"/cash")
    assert cash["items"][0]["direction"]=="remitted" and cash["counts"]["balance"]==0

def test_order_support_idempotency_and_ownership(fixture):
    f=fixture;ready_rider(f);oid=job(f,"rider-ops-ticket-order")
    p={"topic":"Delivery code issue","order_id":oid,"message":"Test support for order","request_key":"test-rider-ticket-1"}
    t=call(f,"rider",ROOT+"/tickets",p,201)
    assert call(f,"rider",ROOT+"/tickets",p,201)["id"]==t["id"]
    call(f,"rider",ROOT+"/tickets",{**p,"message":"Changed"},409)
    call(f,"rider",ROOT+"/tickets",{**p,"order_id":oid+1,"request_key":"test-rider-ticket-2"},404)
    command(f,"admin","replyTicket",t["id"],"We are investigating")
    command(f,"admin","resolveTicket",t["id"])
    assert call(f,"rider",ROOT+"/tickets?status=resolved")["items"][0]["reply"]=="We are investigating"

def test_rider_notification_inbox(fixture):
    f=fixture;_,u,_,_,_=f
    with db.transaction(True) as tx:
        db.notify(tx,u["rider"]["id"],"QA rider update","Test inbox")
        own=db.one(tx,"SELECT id FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 1",(u["rider"]["id"],))["id"]
        db.notify(tx,u["customer"]["id"],"QA private update","Another user's inbox")
        other=db.one(tx,"SELECT id FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 1",(u["customer"]["id"],))["id"]
    page=call(f,"rider",ROOT+"/notifications?status=unread")
    assert page["counts"]["unread"]==1 and page["items"][0]["id"]==own
    call(f,"rider",ROOT+"/notifications/read",{"notification_id":other},404)
    call(f,"customer",ROOT+"/notifications",status=403)
    call(f,"rider",ROOT+"/notifications/read",{"notification_id":own})
    assert call(f,"rider",ROOT+"/notifications")["counts"]["unread"]==0
    call(f,"rider",ROOT+"/notifications/read",{"all":True})
