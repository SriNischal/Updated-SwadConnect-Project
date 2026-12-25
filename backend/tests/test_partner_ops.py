"""Phase 4 partner workflows with real PostgreSQL and role-scoped HTTP calls."""
import base64
import io
from PIL import Image
from app.connected import db,partner_ops
from tests.test_phase3 import fixture,call,cart

def path(f):
    return f"/partner/operations/{f[3]['id']}"

def command(f,role,action,*args,status=200):
    return call(f,role,f"/{role}/actions/{action}",{"args":list(args),"return_state":False},status)

def order(f,idem):
    return call(f,"customer","/customer/orders",{**cart(f),"payment":"cod","idempotency":idem},201)

def test_policy_timeout_stock_restoration_and_legacy(fixture):
    f=fixture;_,_,_,r,did=f;root=path(f)
    assert call(f,"partner",root+"/policy")=={"acceptTimeoutMinutes":0,"pickupRequired":False}
    old=order(f,"partner-legacy-1")
    call(f,"otherpartner",root+"/policy",status=404)
    call(f,"customer",root+"/policy",status=403)
    call(f,"partner",root+"/policy",{"accept_timeout_minutes":5,"pickup_required":True})
    new=order(f,"partner-timeout-1")
    detail=call(f,"partner",root+f"/orders/{new['id']}")
    assert detail["pickupRequired"] and detail["deadline"]
    assert not call(f,"partner",root+f"/orders/{old['id']}")["pickupRequired"]
    assert partner_ops.expire_due_orders(detail["deadline"]-1)==0
    assert partner_ops.expire_due_orders(detail["deadline"])==1
    assert partner_ops.expire_due_orders(detail["deadline"]+1)==0
    assert call(f,"customer",f"/customer/orders/{new['id']}")["serverStatus"]=="rejected"
    with db.transaction() as tx:
        assert db.one(tx,"SELECT quantity FROM dish_inventory WHERE dish_id=?",(did,))["quantity"]==48
        assert db.one(tx,"SELECT status FROM orders WHERE id=?",(old["id"],))["status"]=="placed"
    command(f,"partner","acceptOrder",old["id"],15)

def test_delay_pickup_delivery_and_settlement(fixture):
    f=fixture;_,u,_,r,_=f;root=path(f)
    call(f,"partner",root+"/policy",{"accept_timeout_minutes":0,"pickup_required":True})
    o=order(f,"partner-pickup-1");oid=o["id"];op=root+f"/orders/{oid}"
    command(f,"partner","acceptOrder",oid,15)
    assert call(f,"partner",op+"/delay",{"expected_prep_minutes":15,"additional_minutes":10,"reason":"Kitchen backlog"})["prepMinutes"]==25
    call(f,"partner",op+"/delay",{"expected_prep_minutes":15,"additional_minutes":10,"reason":"Duplicate retry"},409)
    call(f,"otherpartner",op,status=404)
    with db.transaction(True) as tx:
        p=db.one(tx,"SELECT profile FROM rider_profiles WHERE user_id=?",(u["rider"]["id"],))
        tx.execute("UPDATE rider_profiles SET profile=?,kyc='verified',online=1 WHERE user_id=?",(db.dump({**db.load(p["profile"]),"city":"Vijayawada"}),u["rider"]["id"]))
    command(f,"rider","accept",oid)
    command(f,"rider","step",oid,"atRest")
    command(f,"partner","moveOrder",oid,"ready")
    command(f,"rider","step",oid,"picked",status=409)
    call(f,"partner",op+"/pickup-confirmation",{"rider_id":u["customer"]["id"]},409)
    assert call(f,"partner",op+"/pickup-confirmation",{"rider_id":u["rider"]["id"]})["pickupConfirmed"]
    assert call(f,"partner",op+"/pickup-confirmation",{"rider_id":u["rider"]["id"]})["pickupConfirmed"]
    command(f,"admin","cancelOrder",oid,"Test cancel after confirmed handover",status=409)
    command(f,"rider","step",oid,"picked")
    command(f,"rider","step",oid,"atCust")
    code=call(f,"customer",f"/customer/orders/{oid}")["handoverCode"]
    command(f,"rider","deliver",oid,"0000" if code!="0000" else "0001",status=409)
    command(f,"rider","deliver",oid,code)
    s=call(f,"partner",root+"/settlements")
    assert s["counts"]["n"]==1 and s["counts"]["outstanding"]==s["items"][0]["net"]
    assert s["items"][0]["paidAt"] is None
    command(f,"admin","markPaid","r:"+str(oid),"TEST-REF")
    s=call(f,"partner",root+"/settlements",payment="paid")
    assert s["counts"]["paid"]==s["items"][0]["net"] and s["items"][0]["reference"]=="TEST-REF"
    assert call(f,"partner",root+"/settlements",payment="outstanding")["items"]==[]

def test_documents_are_private_versioned_and_require_admin_review(fixture):
    f=fixture;_,_,_,r,_=f;root=path(f);admin=f"/admin/partner-operations/{r['id']}/documents"
    with db.transaction(True) as tx:
        p=db.load(db.one(tx,"SELECT profile FROM restaurants WHERE id=?",(r["id"],))["profile"])
        tx.execute("UPDATE restaurants SET profile=? WHERE id=?",(db.dump({**p,"fssaiNumber":"12345678901234"}),r["id"]))
    out=io.BytesIO();Image.new("RGB",(50,50),"white").save(out,"PNG")
    body={"kind":"fssai","image_base64":base64.b64encode(out.getvalue()).decode()}
    call(f,"partner",root+"/documents",{"kind":"fssai","image_base64":"not a real image"},422)
    v=call(f,"partner",root+"/documents",body,201)
    assert v["documents"][0]["status"]=="pending" and "image" not in v["documents"][0]
    call(f,"otherpartner",root+"/documents",status=404)
    call(f,"partner",admin+"/fssai/image",status=403,version=1)
    assert call(f,"admin",admin+"/fssai/image",version=1)["imageData"].startswith("data:image/jpeg;base64,")
    command(f,"admin","verifyRestaurantDocuments",r["id"],status=409)
    v=call(f,"partner",root+"/documents",body,201)
    assert v["documents"][0]["version"]==2
    call(f,"admin",admin+"/fssai/review",{"version":1,"decision":"approved","note":"Old version"},409)
    review=call(f,"admin",admin+"/fssai/review",{"version":2,"decision":"approved","note":"Test checked"})
    assert review["docsChecked"]
    assert call(f,"partner",root+"/documents")["documents"][0]["status"]=="approved"

def test_order_linked_support_and_idempotency(fixture):
    f=fixture;root=path(f);o=order(f,"partner-ticket-1")
    payload={"order_id":o["id"],"topic":"Pickup or delivery code issue","message":"Testing an incorrect delivery code","request_key":"partner-ticket-request-key"}
    t=call(f,"partner",root+"/tickets",payload,201)
    assert t["orderId"]==o["id"]
    assert call(f,"partner",root+"/tickets",payload,201)["id"]==t["id"]
    call(f,"partner",root+"/tickets",{**payload,"message":"Different"},409)
    call(f,"otherpartner",root+"/tickets",payload,404)
    admin=call(f,"admin","/admin/tickets/page")["items"][0]
    assert admin["orderId"]==o["id"] and admin["restaurantId"]==f[3]["id"]
    command(f,"admin","replyTicket",t["id"],"We are investigating")
    command(f,"admin","resolveTicket",t["id"])
    assert call(f,"partner",root+"/tickets?status=resolved")["items"][0]["reply"]=="We are investigating"
