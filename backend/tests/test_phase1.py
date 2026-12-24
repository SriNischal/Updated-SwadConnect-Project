"""Focused reads, bounded collections, commit invalidation and admission controls."""
import asyncio
import os
import time
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from app.main import create_app
from app.connected import db, cache, task_worker, realtime
from app.connected.api import provision
from app.connected.domain import DEFAULT_PROFILE
from app.connected.security import create_user, session
from tests.postgres_fixture import isolated_postgres

ROOT="/api/v1"

def seed():
    with db.transaction(True) as tx:
        users={r:create_user(tx,r+"@phase.test",r,"TestPassword123",r) for r in ("admin","partner","customer","rider")}
        for r in ("partner","customer","rider"):provision(tx,users[r],"Kitchen")
        other=create_user(tx,"other@phase.test","Other","TestPassword123","customer");provision(tx,other)
        second=create_user(tx,"second@phase.test","Second","TestPassword123","partner");provision(tx,second,"Other Kitchen")
        users.update(other=other,second=second)
        headers={r:{"Authorization":"Bearer "+session(tx,u)["access_token"]} for r,u in users.items()}
        rid=db.one(tx,"SELECT id FROM restaurants WHERE owner_id=?",(users["partner"]["id"],))["id"]
        second_id=db.one(tx,"SELECT id FROM restaurants WHERE owner_id=?",(second["id"],))["id"]
        p={**DEFAULT_PROFILE,"name":"Kitchen","city":"Vijayawada","area":"Benz Circle"}
        tx.execute("UPDATE restaurants SET profile=?,sections=?,status='approved',accepting=1 WHERE id=?",(db.dump(p),db.dump(["Breakfast","Dinner"]),rid))
        tx.execute("UPDATE restaurants SET profile=?,status='approved',accepting=1 WHERE id=?",(db.dump({**p,"name":"Other Kitchen","city":"Hyderabad"}),second_id))
        public=db.one(tx,"SELECT public_id FROM restaurants WHERE id=?",(rid,))["public_id"]
        for i in range(57):
            dish={"n":f"Masala Dosa {i:02d}","sec":"Breakfast" if i%2 else "Dinner","price":129,"prep":12,"veg":True,"on":i%3!=0,"best":False,"img":""}
            db.insert(tx,"INSERT INTO dishes(public_id,restaurant_id,data) VALUES(?,?,?)",(f"phase-dish-{i}",rid,db.dump(dish)))
        # Synthetic past orders, each physically complete with immutable payment
        # values. Use small dataset for deterministic tests; not a load benchmark.
        payload=dict(restaurantId=public,restaurantName="Kitchen",customerName="Customer",
            restaurantStreet="Test Road",restaurantArea="Benz Circle",restaurantCity="Vijayawada",
            address=dict(label="Home",line="Private Test Line",area="Benz Circle",city="Vijayawada"),
            lines=[dict(qty=1,name="Dosa",options=[])],bill=dict(items=100,total=120,delivery=20,deliveryWaived=False),
            payment="cod",note="",instructions=[],km=2,riderPay=dict(t=40,b=30,d=10,p=0,tip=0),commission=15,commissionGst=18)
        for i in range(53):
            oid=db.insert(tx,"""INSERT INTO orders(customer_id,restaurant_id,rider_id,status,created_at,delivered_at,payload,code_digest,code_secret,idempotency)
                VALUES(?,?,?,'delivered',?,?,?,?,?,?)""",(users["customer"]["id"],rid,users["rider"]["id"],db.now(),db.now(),db.dump(payload),"test","test",f"phase-{i}"))
            if i<28:tx.execute("INSERT INTO ratings(order_id,food,rider,text) VALUES(?,5,5,'Good')",(oid,))
        for i in range(30):
            db.insert(tx,"INSERT INTO tickets(user_id,subject,message,at) VALUES(?,'Support','Test ticket',?)",(users["customer"]["id"],db.now()))
        # Related but not owned; must not surface in other customer's pages.
        db.insert(tx,"""INSERT INTO orders(customer_id,restaurant_id,status,created_at,payload,code_digest,code_secret,idempotency)
            VALUES(?,?,'cancelled',?,?,'test','test','other')""",(other["id"],rid,db.now(),db.dump(payload)))
        tx.execute("INSERT INTO background_jobs(job_key,kind,status,attempts,available_at,created_at) VALUES('dead-test','maintenance','dead',5,?,?)",(db.now(),db.now()))
    return users,headers,rid,second_id

def get(client,headers,role,endpoint,**params):
    r=client.get(ROOT+endpoint,headers=headers[role],params=params)
    assert r.status_code==200,r.text
    return r.json()

def test_focused_views_and_paged_lists():
    with isolated_postgres(),TestClient(create_app()) as c:
        users,h,rid,second_id=seed()
        # Dashboard does not construct global snapshots. Exact, all records.
        admin=get(c,h,"admin","/admin/view",path="/")
        assert admin["orders"]==admin["custs"]==admin["riders"]==[]
        assert admin["dashboard"]["total"]==54 and admin["dashboard"]["gmv"]==6360
        assert admin["pendingCounts"]["tickets"]==30
        view=get(c,h,"partner","/partner/view",path="/",restaurant_id=rid)
        assert view["orders"]==view["dishes"]==[] and view["overviewStats"]["delivered"]==53
        assert view["overviewStats"]["today"]==pytest.approx(53*82.3)
        v=get(c,h,"customer","/customer/view",path="/",city="Vijayawada")
        assert [r["name"] for r in v["catalogue"]]==["Kitchen"]
        assert v["orders"]==[] and len(v["pastRestaurantIds"])==1
        v=get(c,h,"customer","/customer/view",path="/orders",city="Vijayawada")
        assert v["catalogue"]==v["orders"]==[]
        v=get(c,h,"rider","/rider/view",path="/earnings")
        assert v["orders"]==[] and v["earningsSummary"]["today"]==53*40
        # Cursor traversal has no duplicates; counts remain global to the scope.
        for role,path,params,expected in [
            ("admin","/admin/orders/page",{},54),("admin","/admin/tickets/page",{},30),
            ("partner","/partner/menu/page",{"restaurant_id":rid},57),
            ("partner","/partner/orders/page",{"restaurant_id":rid},54),
            ("partner","/partner/reviews/page",{"restaurant_id":rid},28),
            ("customer","/customer/orders/page",{},53),
            ("rider","/rider/deliveries/page",{"history":"done"},53)]:
            cursor=None;seen=[]
            while True:
                result=get(c,h,role,path,limit=10,**params,**({"cursor":cursor} if cursor else {}))
                assert len(result["items"])<=10
                seen.extend(x.get("id",x.get("oid")) for x in result["items"])
                if not result["hasMore"]:break
                assert result["nextCursor"];cursor=result["nextCursor"]
            assert len(seen)==len(set(seen))==expected,(path,seen)
        result=get(c,h,"partner","/partner/menu/page",restaurant_id=rid,q="Masala Dosa 21")
        assert result["items"][0]["displayImg"]=="/api/v1/food/dosa.webp"
        assert result["counts"]["all"]==57
        assert len(get(c,h,"admin","/admin/restaurants/page",q="Hyderabad")["items"])==1
        assert len(get(c,h,"admin","/admin/riders/page",q="rider")["items"])==1
        assert len(get(c,h,"admin","/admin/customers/page",q="Other")["items"])==1
        assert c.get(ROOT+"/partner/menu/page",headers=h["second"],params={"restaurant_id":rid}).status_code==404
        assert c.get(ROOT+"/admin/customers/page",headers=h["customer"]).status_code==403
        assert c.get(ROOT+"/admin/restaurants/page?limit=101",headers=h["admin"]).status_code==422
        assert c.get(ROOT+"/partner/menu/page?cursor=bad",headers=h["partner"]).status_code==422
        # Compact write never projects role snapshot, while legacy callers keep it.
        result=c.post(ROOT+"/partner/actions/saveDish",headers=h["partner"],json={"restaurant_id":rid,"return_state":False,
            "args":[dict(id=0,n="Idli",price=99,prep=10,veg=True,sec="Breakfast",best=False,on=True)]})
        assert result.status_code==200,result.text
        assert result.json()["state"] is None
        assert get(c,h,"partner","/partner/menu/page",restaurant_id=rid,q="Idli")["items"][0]["displayImg"]=="/api/v1/food/idli.webp"
        oid=get(c,h,"customer","/customer/orders/page",limit=1)["items"][0]["id"]
        assert get(c,h,"customer","/customer/view",path=f"/orders/{oid}")["orders"][0]["id"]==oid
        assert get(c,h,"other","/customer/view",path=f"/orders/{oid}")["orders"]==[]

def test_worker_retry_role_and_ip_limits():
    with isolated_postgres(),TestClient(create_app()) as c:
        _,h,_,_=seed()
        job=get(c,h,"admin","/admin/background-jobs")["recent"][0]
        path=ROOT+f'/admin/background-jobs/{job["id"]}/retry'
        assert c.post(path,headers=h["partner"]).status_code==403
        assert c.post(path,headers=h["admin"]).status_code==200
        assert c.post(path,headers=h["admin"]).status_code==409
        with db.transaction() as tx:
            assert db.one(tx,"SELECT status,attempts FROM background_jobs WHERE id=?",(job["id"],))=={"status":"pending","attempts":0}
        with patch.dict(os.environ,{"SWAD_API_READ_PER_MINUTE":"1"}):
            r=c.get(ROOT+"/admin/dashboard",headers=h["admin"])
            assert r.status_code==429
            assert r.headers["Retry-After"]=="60" and r.headers["X-Request-ID"]

def test_socket_limits_and_coalescing():
    async def run():
        h=realtime.Hub();q=asyncio.Queue(maxsize=8)
        for _ in range(20):h.offer(q,"state_changed")
        assert q.qsize()==1
        h.offer(q,"tracking_changed");assert q.qsize()==2
        h.offer(q,"fallback");assert q.qsize()==1 and q.get_nowait()=="fallback"
        with patch.dict(os.environ,{"SWAD_WS_MAX_CONNECTIONS":"1","SWAD_WS_MAX_PER_USER":"1"}):
            assert h.admit() and not h.admit()
            key=("customer","user",1)
            assert h.admit_user(key) and not h.admit_user(key)
            h.release_user(key);assert h.admit_user(key)
    asyncio.run(run())

@pytest.mark.skipif(not os.environ.get("SWAD_TEST_REDIS_URL"),reason="Requires real Redis")
def test_commit_catalogue_invalidation():
    with isolated_postgres(),patch.dict(os.environ,{"SWAD_REDIS_URL":os.environ["SWAD_TEST_REDIS_URL"]}),TestClient(create_app()) as c:
        _,h,rid,_=seed()
        # Wait for the commit hint from seeding, so the test checks a new commit.
        time.sleep(.4)
        before=cache.generation()
        data=get(c,h,"customer","/customer/catalogue/page",city="Vijayawada")
        assert data["items"][0]["name"]=="Kitchen"
        with db.transaction(True) as tx:
            p=db.load(db.one(tx,"SELECT profile FROM restaurants WHERE id=?",(rid,))["profile"])
            tx.execute("UPDATE restaurants SET profile=? WHERE id=?",(db.dump({**p,"name":"Renamed Kitchen"}),rid))
        deadline=time.monotonic()+3
        while cache.generation()==before and time.monotonic()<deadline:time.sleep(.05)
        assert cache.generation()!=before
        assert get(c,h,"customer","/customer/catalogue/page",city="Vijayawada")["items"][0]["name"]=="Renamed Kitchen"
