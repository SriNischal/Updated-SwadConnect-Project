"""Real PostgreSQL integration coverage; optional Redis/PostGIS tests require those services."""
import asyncio
import os
import time
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from app.main import create_app
from app.connected import db,cache,task_worker,realtime
from app.connected.domain import DEFAULT_PROFILE,dump
from app.connected.security import create_user,session
from tests.postgres_fixture import isolated_postgres

ROOT="/api/v1"

def data():
    with db.transaction(True) as tx:
        users={role:create_user(tx,f"{role}@scale.test",role,"testpass123",role)
               for role in ("admin","partner","customer","rider")}
        tokens={role:session(tx,u)["access_token"] for role,u in users.items()}
        other=create_user(tx,"other@scale.test","Other","testpass123","customer")
        tokens["other"]=session(tx,other)["access_token"]
        ids=[]
        for name,city,xy in (("Near","Vijayawada",(16.51,80.64)),("Farther","Vijayawada",(16.53,80.65)),
                             ("Outside","Vijayawada",(18.0,80.0)),("Different city","Hyderabad",(16.51,80.64))):
            p={**DEFAULT_PROFILE,"name":name,"city":city,"area":"Centre","coordinates":{"lat":xy[0],"lng":xy[1]}}
            ids.append(db.insert(tx,"INSERT INTO restaurants(public_id,owner_id,profile,status,accepting) VALUES(?,?,?,'approved',1)",
                                 (name,users["partner"]["id"],dump(p))))
        for idx in range(5):
            payload=dict(restaurantId="Near",restaurantName="Near",customerName="Test",restaurantStreet="Street",
                         restaurantArea="Centre",restaurantCity="Vijayawada",address={"label":"Home","line":"TEST","area":"Centre","city":"Vijayawada"},
                         lines=[],bill={"total":100,"items":100,"deliveryWaived":True,"delivery":0},payment="cod",note="",instructions=[],
                         km=1,riderPay={"t":40})
            uid=users["customer"]["id"] if idx<3 else other["id"]
            db.insert(tx,"""INSERT INTO orders(customer_id,restaurant_id,status,created_at,payload,code_digest,code_secret,idempotency)
                        VALUES(?,?,'cancelled',? ,?,'test','test',?)""",(uid,ids[0],db.now(),dump(payload),f"page-{idx}"))
        return users,tokens,ids

def auth(tokens,role):return {"Authorization":"Bearer "+tokens[role]}

def test_keyset_permissions_filters_and_nearby():
    with isolated_postgres(),TestClient(create_app()) as client:
        users,tokens,ids=data()
        def get(path,role,**params):
            r=client.get(ROOT+path,params=params,headers=auth(tokens,role))
            assert r.status_code==200,r.text
            return r.json()
        r=get("/customer/catalogue/page","customer",city="VIJAYAWADA",limit=2)
        assert [x["name"] for x in r["items"]]==["Near","Farther"]
        assert r["hasMore"]
        nxt=get("/customer/catalogue/page","customer",city="Vijayawada",limit=2,cursor=r["nextCursor"])
        assert [x["name"] for x in nxt["items"]]==["Outside"] and not nxt["hasMore"]
        r=get("/customer/catalogue/page","customer",city="Vijayawada",lat=16.51,lng=80.64,radius_km=5,limit=1)
        assert r["items"][0]["name"]=="Near" and r["hasMore"]
        nxt=get("/customer/catalogue/page","customer",city="Vijayawada",lat=16.51,lng=80.64,radius_km=5,limit=1,cursor=r["nextCursor"])
        assert nxt["items"][0]["name"]=="Farther" and 1<nxt["items"][0]["distanceKm"]<5 and not nxt["hasMore"]
        r=get("/customer/orders/page","customer",limit=2)
        assert len(r["items"])==2 and r["hasMore"]
        nxt=get("/customer/orders/page","customer",limit=2,cursor=r["nextCursor"])
        assert len(nxt["items"])==1 and nxt["items"][0]["id"]<r["items"][-1]["id"]
        other=get("/customer/orders/page","other")
        assert len(other["items"])==2 and not set(x["id"] for x in other["items"])&set(x["id"] for x in r["items"])
        assert len(get("/partner/orders/page","partner",restaurant_id=ids[0])["items"])==5
        assert len(get("/admin/orders/page","admin",status="cancelled",q="Near")["items"])==5
        assert get("/admin/orders/page","admin",q="NOT FOUND")["items"]==[]
        assert len(get("/admin/customers/page","admin",limit=1)["items"])==1
        assert get("/rider/deliveries/page","rider")["items"]==[]
        assert client.get(ROOT+"/admin/orders/page",headers=auth(tokens,"customer")).status_code==403
        assert client.get(ROOT+"/customer/catalogue/page?limit=101",headers=auth(tokens,"customer")).status_code==422
        assert client.get(ROOT+"/customer/orders/page?cursor=garbage",headers=auth(tokens,"customer")).status_code==422
        assert client.get(ROOT+"/customer/catalogue/page?lat=16",headers=auth(tokens,"customer")).status_code==422
        assert client.get(ROOT+"/admin/background-jobs",headers=auth(tokens,"customer")).status_code==403

def test_realtime_commit_and_auth():
    with isolated_postgres(),TestClient(create_app()) as client:
        users,tokens,_=data()
        assert client.get("/health").json()["realtime"]=="listening"
        with client.websocket_connect(ROOT+"/events/ws",headers={"origin":"http://localhost:5184"}) as ws:
            ws.send_json({"type":"auth","role":"customer","token":tokens["customer"]})
            assert ws.receive_json()=={"type":"ready"}
            # Rollback notification cannot be seen. A subsequent committed update is the first event.
            try:
                with db.transaction(True) as tx:
                    tx.execute("UPDATE users SET name='rolled back' WHERE id=?",(users["customer"]["id"],))
                    raise ValueError("rollback")
            except ValueError:pass
            with db.transaction(True) as tx:
                tx.execute("UPDATE users SET name='committed' WHERE id=?",(users["customer"]["id"],))
            assert ws.receive_json()=={"type":"state_changed"}
            assert client.get(ROOT+"/auth/me",headers=auth(tokens,"customer")).json()["name"]=="committed"
        with client.websocket_connect(ROOT+"/events/ws") as ws:
            ws.send_json({"type":"auth","role":"admin","token":tokens["customer"]})
            with pytest.raises(WebSocketDisconnect) as error:ws.receive_json()
            assert error.value.code==1008
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(ROOT+"/events/ws",headers={"origin":"https://untrusted.example"}):pass

def test_hub_audience_isolation():
    async def verify():
        h=realtime.Hub();a,b,c=asyncio.Queue(),asyncio.Queue(),asyncio.Queue()
        h.subscribe({("customer","user",1)},a)
        h.subscribe({("customer","user",2)},b)
        h.subscribe({("rider","city","vijayawada")},c)
        h.publish([("customer","user",1)],"state_changed")
        assert a.get_nowait()=="state_changed" and b.empty() and c.empty()
        h.publish([("rider","city","vijayawada")],"state_changed")
        assert c.get_nowait()=="state_changed" and b.empty()
    asyncio.run(verify())

def test_worker_concurrency_lease_and_cleanup():
    with isolated_postgres():
        db.initialize()
        with db.transaction(True) as tx:
            u=create_user(tx,"queue@scale.test","Queue","testpass123","customer")
            t=session(tx,u)
            tx.execute("UPDATE sessions SET expires=? WHERE user_id=?",(db.now()-100,u["id"]))
        now=db.now();task_worker.schedule(now);task_worker.schedule(now)
        with ThreadPoolExecutor(max_workers=2) as pool:jobs=list(pool.map(lambda _:task_worker.claim(now),range(2)))
        job=next(j for j in jobs if j);assert sum(j is not None for j in jobs)==1
        leased=task_worker.claim(now+task_worker.LEASE_MS+1)
        assert leased["id"]==job["id"] and leased["attempts"]==2
        assert not task_worker.finish(job)
        task_worker.maintenance()
        assert task_worker.finish(leased)
        with db.transaction() as tx:
            assert db.one(tx,"SELECT count(*) n FROM sessions")["n"]==0
            assert db.one(tx,"SELECT status FROM background_jobs")["status"]=="done"
        task_worker.schedule(now+2*task_worker.INTERVAL_MS)
        failed=task_worker.claim(now+2*task_worker.INTERVAL_MS)
        for attempt in range(task_worker.MAX_ATTEMPTS):
            assert task_worker.finish(failed,"TestError",now+2*task_worker.INTERVAL_MS+attempt*1000000)
            if attempt+1<task_worker.MAX_ATTEMPTS:failed=task_worker.claim(now+2*task_worker.INTERVAL_MS+(attempt+1)*1000000)
        with db.transaction() as tx:assert db.one(tx,"SELECT count(*) n FROM background_jobs WHERE status='dead'")["n"]==1

def test_redis_failure_bypasses_cache():
    from redis.exceptions import ConnectionError
    class Broken:
        def get(self,key):raise ConnectionError("unavailable")
        def set(self,*args,**kwargs):raise ConnectionError("unavailable")
        def ping(self):raise ConnectionError("unavailable")
    with isolated_postgres(),patch.dict(os.environ,{"SWAD_REDIS_URL":"redis://unavailable.invalid:6379/0"}),patch.object(cache,"client",return_value=Broken()),patch.object(cache,"_failed_until",0),TestClient(create_app()) as client:
        _,tokens,_=data()
        assert client.get(ROOT+"/customer/catalogue/page?city=Vijayawada",headers=auth(tokens,"customer")).status_code==200
        assert client.get("/health").json()["redis"]=="unavailable"

@pytest.mark.skipif(not os.environ.get("SWAD_TEST_REDIS_URL"),reason="Set SWAD_TEST_REDIS_URL for real Redis")
def test_redis_public_cache_and_ttl():
    with isolated_postgres(),patch.dict(os.environ,{"SWAD_REDIS_URL":os.environ["SWAD_TEST_REDIS_URL"]}),TestClient(create_app()) as client:
        _,tokens,_=data()
        assert cache.status()=="ok"
        r=client.get(ROOT+"/customer/catalogue/page?city=Vijayawada",headers=auth(tokens,"customer"))
        assert r.status_code==200,r.text
        params=["Vijayawada",None,25,None,None,None,None,False]
        key=cache.key("catalogue-page",params)
        conn=cache.client(os.environ["SWAD_REDIS_URL"])
        try:
            assert 0<conn.ttl(key)<=cache.TTL
            assert cache.get("catalogue-page",params)==r.json()
            assert tokens["customer"].encode() not in conn.get(key)
            assert client.get(ROOT+"/customer/catalogue/page?city=Vijayawada").status_code==401
        finally:conn.delete(key)

@pytest.mark.skipif(os.environ.get("SWAD_TEST_POSTGIS")!="1",reason="Install PostGIS and set SWAD_TEST_POSTGIS=1")
def test_postgis_radius_and_index():
    with isolated_postgres(include_public=True),patch.dict(os.environ,{"SWAD_POSTGIS_ENABLED":"true"}),TestClient(create_app()) as client:
        _,tokens,_=data()
        r=client.get(ROOT+"/customer/catalogue/page?city=Vijayawada&lat=16.51&lng=80.64&radius_km=5",headers=auth(tokens,"customer"))
        assert r.status_code==200,r.text
        assert [x["name"] for x in r.json()["items"]]==["Near","Farther"]
        with db.transaction() as tx:
            assert db.one(tx,"SELECT 1 FROM pg_indexes WHERE schemaname=current_schema() AND indexname='restaurants_geo_gist'")
