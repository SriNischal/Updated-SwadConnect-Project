"""Real PostgreSQL integration tests for Phase 3 pilot workflows."""
import pytest
from fastapi.testclient import TestClient
from app.main import create_app
from app.connected import db,phase3
from app.connected.api import provision
from app.connected.security import create_user,session
from app.connected.domain import DEFAULT_PROFILE,event
from tests.postgres_fixture import isolated_postgres

@pytest.fixture
def fixture():
    with isolated_postgres(),TestClient(create_app()) as c:
        with db.transaction(True) as tx:
            roles={"admin":"admin","partner":"partner","otherpartner":"partner","rider":"rider","customer":"customer","guest":"customer","stranger":"customer"}
            u={n:create_user(tx,n+"@phase3.test",n,"TestPassword123",role) for n,role in roles.items()}
            for n in ("partner","otherpartner","rider","customer","guest","stranger"):provision(tx,u[n],"Kitchen")
            h={n:{"Authorization":"Bearer "+session(tx,x)["access_token"]} for n,x in u.items()}
            r=db.one(tx,"SELECT * FROM restaurants WHERE owner_id=?",(u["partner"]["id"],))
            tx.execute("UPDATE restaurants SET profile=?,sections=?,status='approved',accepting=1 WHERE id=?",
                       (db.dump({**DEFAULT_PROFILE,"name":"Kitchen","city":"Vijayawada","area":"Benz Circle","street":"Mock Road","coordinates":{"lat":16.51,"lng":80.645}}),db.dump(["Meals"]),r["id"]))
            did=db.insert(tx,"INSERT INTO dishes(public_id,restaurant_id,data) VALUES(?,?,?)",
                          ("dish-paneer",r["id"],db.dump(dict(n="Paneer bowl",price=179,prep=12,sec="Meals",veg=True,best=True,on=True,img="",protein=25))))
            tx.execute("INSERT INTO dish_inventory VALUES(?,?,?,?)",(did,50,5,db.now()))
            for role in ("customer","guest","stranger"):
                addr=dict(id=role+"-address",label="Home",line="Mock address",city="Vijayawada",area="Benz Circle",coordinates={"lat":16.51,"lng":80.646})
                tx.execute("INSERT INTO addresses(id,customer_id,data) VALUES(?,?,?)",(addr["id"],u[role]["id"],db.dump(addr)))
                tx.execute("UPDATE customer_profiles SET preferences=? WHERE user_id=?",(db.dump(dict(addressId=addr["id"])),u[role]["id"]))
            tx.execute("UPDATE rider_profiles SET cash=10000 WHERE user_id=?",(u["rider"]["id"],))
        yield c,u,h,r,did

def call(f,role,path,body=None,status=200,**params):
    c,u,h,r,did=f
    resp=c.request("POST" if body is not None else "GET","/api/v1"+path,headers=h[role],json=body,params=params)
    assert resp.status_code==status,(path,resp.text)
    return resp.json()
def cart(f,role="customer",qty=2):
    _,_,_,r,_=f
    data=dict(restaurant_id=r["public_id"],address_id=role+"-address",lines=[dict(dishId="dish-paneer",qty=qty,options=[])],coupon=None,tip=0)
    return {**data,"expected_total":call(f,role,"/customer/cart/quote",data)["bill"]["total"]}

def test_schedule_release_cancellation_and_changed_stock(fixture):
    f=fixture;_,u,_,r,did=f
    body={**cart(f),"request_key":"booking-key-one","requested_at":db.now()+120*60000}
    b=call(f,"customer","/customer/scheduled-orders",body,201)
    assert b["status"]=="pending" and not b["orderId"]
    assert call(f,"customer","/customer/scheduled-orders",body,201)["id"]==b["id"]
    assert call(f,"guest","/customer/scheduled-orders/page")["items"]==[]
    assert len(call(f,"partner","/partner/scheduled-orders/page",restaurant_id=r["id"])["items"])==1
    assert call(f,"otherpartner","/partner/scheduled-orders/page")["items"]==[]
    call(f,"guest",f"/customer/scheduled-orders/{b['id']}/cancel",{},404)
    with db.transaction() as tx:
        assert db.one(tx,"SELECT quantity FROM dish_inventory WHERE dish_id=?",(did,))["quantity"]==50
        assert db.one(tx,"SELECT count(*) n FROM orders")["n"]==0
    assert phase3.release_due_schedules(t=b["releaseAt"]-1)==0
    assert phase3.release_due_schedules(t=b["releaseAt"])==1
    assert phase3.release_due_schedules(t=b["releaseAt"])==0
    released=call(f,"customer","/customer/scheduled-orders/page")["items"][0]
    assert released["status"]=="released" and released["orderId"]
    with db.transaction() as tx:
        assert db.one(tx,"SELECT quantity FROM dish_inventory WHERE dish_id=?",(did,))["quantity"]==48
    c=call(f,"customer","/customer/scheduled-orders",{**body,"request_key":"booking-key-two"},201)
    assert call(f,"customer",f"/customer/scheduled-orders/{c['id']}/cancel",{})["status"]=="cancelled"
    d=call(f,"customer","/customer/scheduled-orders",{**body,"request_key":"booking-key-three"},201)
    with db.transaction(True) as tx:tx.execute("UPDATE dish_inventory SET quantity=0 WHERE dish_id=?",(did,))
    assert phase3.release_due_schedules(t=d["releaseAt"])==1
    record=call(f,"customer","/customer/scheduled-orders/page")["items"][0]
    assert record["status"]=="failed" and not record["orderId"]
    with db.transaction() as tx:assert db.one(tx,"SELECT count(*) n FROM orders")["n"]==1

def test_group_checkout_and_referral_points(fixture):
    f=fixture;_,u,_,r,did=f
    code=call(f,"guest","/customer/rewards/invite",{})["code"]
    call(f,"guest","/customer/rewards/referral",{"code":code},422)
    call(f,"customer","/customer/rewards/referral",{"code":code})
    data=dict(restaurant_id=r["public_id"],name="Team lunch",deadline=db.now()+120*60000,request_key="group-create-one")
    g=call(f,"customer","/customer/group-orders",data,201);gid=g["id"];path=f"/customer/group-orders/{gid}"
    assert call(f,"customer","/customer/group-orders",data,201)["id"]==gid
    call(f,"stranger",path,status=404)
    guest=call(f,"guest","/customer/group-orders/join",{"code":g["inviteCode"]})
    assert guest["inviteCode"] is None and len(guest["members"])==2
    assert call(f,"guest",path+"/items",{"lines":cart(f,"guest")["lines"]})["members"][1]["lines"][0]["qty"]==2
    call(f,"customer",path+"/items",{"lines":cart(f)["lines"]})
    call(f,"guest",path+"/quote",{"address_id":"guest-address"},404)
    quote=call(f,"customer",path+"/quote",{"address_id":"customer-address"})
    assert quote["lines"][0]["qty"]==4
    call(f,"guest",path+"/items",{"lines":[dict(dishId="dish-paneer",qty=1,options=[])]})
    call(f,"customer",path+"/checkout",dict(address_id="customer-address",revision=quote["revision"],expected_total=quote["bill"]["total"]),409)
    quote=call(f,"customer",path+"/quote",{"address_id":"customer-address"})
    checkout=dict(address_id="customer-address",revision=quote["revision"],expected_total=quote["bill"]["total"])
    oid=call(f,"customer",path+"/checkout",checkout)["orderId"]
    assert call(f,"customer",path+"/checkout",checkout)["orderId"]==oid
    assert call(f,"guest",path)["orderId"] is None
    call(f,"guest",path+"/items",{"lines":[]},409)
    # Production event path, not a reward API credit. Calling the idempotent
    # writer twice for the same order cannot duplicate points.
    with db.transaction(True) as tx:
        o=db.one(tx,"SELECT * FROM orders WHERE id=?",(oid,));event(tx,o,"delivered",u["rider"]);phase3.record_delivery_rewards(tx,o)
    assert call(f,"customer","/customer/rewards")["points"]==35
    assert call(f,"guest","/customer/rewards")["points"]==25
    assert call(f,"guest","/customer/rewards")["qualifiedReferrals"]==1
    assert call(f,"stranger","/customer/rewards")["points"]==0
    call(f,"customer","/customer/rewards/referral",{"code":code},409)

def test_delivery_zones_and_stock_concurrency(fixture):
    f=fixture;_,_,_,r,did=f;data=cart(f)
    zone=dict(city="Vijayawada",area="Benz Circle",enabled=False,radius_km=1,minimum=0)
    call(f,"customer","/admin/delivery-zones",zone,403)
    call(f,"admin","/admin/delivery-zones",zone)
    call(f,"customer","/customer/cart/quote",data,409)
    call(f,"admin","/admin/delivery-zones",{**zone,"city":"Hyderabad","enabled":True})
    call(f,"customer","/customer/cart/quote",data,409)
    call(f,"admin","/admin/delivery-zones",{**zone,"enabled":True,"minimum":500})
    call(f,"customer","/customer/cart/quote",data,409)
    call(f,"admin","/admin/delivery-zones",{**zone,"enabled":True,"minimum":0})
    call(f,"customer","/customer/cart/quote",data)
    stock=call(f,"partner","/partner/inventory/page",restaurant_id=r["id"])["items"][0]
    update=dict(restaurant_id=r["id"],quantity=4,threshold=5,expected_quantity=stock["quantity"],expected_threshold=stock["threshold"],expected_updated_at=stock["updated_at"])
    call(f,"otherpartner",f"/partner/inventory/{did}",update,404)
    call(f,"partner",f"/partner/inventory/{did}",update)
    call(f,"partner",f"/partner/inventory/{did}",update,409)
    assert call(f,"partner","/partner/inventory/page",filter="low")["items"][0]["quantity"]==4

def test_cash_verification_no_double_debit(fixture):
    f=fixture;_,u,_,_,_=f
    body=dict(amount=40,reference="Test receipt 1",request_key="cash-test-key-one")
    x=call(f,"rider","/rider/cash-deposits",body,201)
    assert call(f,"rider","/rider/cash-deposits",body,201)["id"]==x["id"]
    assert call(f,"rider","/rider/cash-deposits/page")["balance"]==100
    path=f"/admin/cash-deposits/{x['id']}/review"
    review=dict(decision="confirmed",note="Physical cash received",verified=True)
    call(f,"customer",path,review,403)
    call(f,"admin",path,{**review,"verified":False},422)
    call(f,"admin",path,review)
    assert call(f,"rider","/rider/cash-deposits/page")["balance"]==60
    call(f,"admin",path,review,409)
    with db.transaction() as tx:
        assert db.one(tx,"SELECT count(*) n FROM cash_records WHERE rider_id=?",(u["rider"]["id"],))["n"]==1
    x=call(f,"rider","/rider/cash-deposits",{**body,"request_key":"cash-test-key-two"},201)
    call(f,"admin",f"/admin/cash-deposits/{x['id']}/review",dict(decision="rejected",note="Receipt not verified"))
    assert call(f,"rider","/rider/cash-deposits/page")["balance"]==60

def test_paged_discovery_filters_and_city_zones(fixture):
    f=fixture;_,_,_,r,did=f
    with db.transaction(True) as tx:
        for i in range(26):
            db.insert(tx,"INSERT INTO dishes(public_id,restaurant_id,data) VALUES(?,?,?)",(f"extra-{i}",r["id"],db.dump(dict(n=f"Paneer meal {i}",price=189,prep=10,sec="Meals",veg=True,on=True,best=False,protein=21))))
        db.insert(tx,"INSERT INTO dishes(public_id,restaurant_id,data) VALUES(?,?,?)",("outside-price",r["id"],db.dump(dict(n="Paneer platter",price=299,prep=10,sec="Meals",veg=True,on=True,best=False,protein=25))))
    params=dict(city="Vijayawada",area="Benz Circle",lat=16.51,lng=80.646,q="Paneer",max_price=199,high_protein=True,veg=True,limit=10)
    seen=[];cursor=None
    while True:
        v=call(f,"customer","/customer/discovery/page",**params,**({"cursor":cursor} if cursor else {}))
        assert len(v["items"])<=10
        for x in v["items"]:
            assert x["dish"]["price"]<=199 and x["restaurant"]["distanceKnown"] and x["restaurant"]["menu"]==[]
            seen.append(x["dish"]["id"])
        if not v["hasMore"]:break
        cursor=v["nextCursor"]
    assert len(seen)==len(set(seen))==27
    assert call(f,"customer","/customer/discovery/page",kind="restaurants",**params)["items"][0]["restaurant"]["name"]=="Kitchen"
    call(f,"customer","/customer/discovery/page",city="Vijayawada",cursor="bad",status=422)
    call(f,"admin","/admin/delivery-zones",dict(city="Vijayawada",area="Benz Circle",enabled=False,radius_km=5,minimum=0))
    assert call(f,"customer","/customer/discovery/page",**params)["items"]==[]
