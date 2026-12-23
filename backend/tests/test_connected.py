"""End-to-end, isolated PostgreSQL integration and authorization tests."""
from tests.postgres_fixture import isolated_postgres
import unittest
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from fastapi.testclient import TestClient
from app.connected import db
from app.connected.security import create_user
from app.main import create_app

ROOT="/api/v1"


class ConnectedTest(unittest.TestCase):
    def test_end_to_end(self):
        with isolated_postgres():
            self.run_workflow()

    def run_workflow(self):
        app=create_app()
        with TestClient(app) as c:
            self.assertEqual(c.get("/health").status_code,200)
            self.assertEqual(c.get(ROOT+"/admin/state").status_code,401)
            with db.transaction(True) as session:create_user(session,"admin@test.local","Administrator","testpassword123","admin")
            def auth(role,email,name=None,restaurant_name=None):
                body=dict(email=email,password="testpassword123",role=role)
                if name:body.update(name=name,restaurant_name=restaurant_name or "")
                response=c.post(ROOT+"/auth/"+("register" if name else "login"),json=body)
                self.assertIn(response.status_code,(200,201),response.text)
                return {"Authorization":"Bearer "+response.json()["access_token"]}
            admin=auth("admin","admin@test.local")
            partner=auth("partner","owner@test.local","Owner","Integration Kitchen")
            second_partner=auth("partner","owner2@test.local","Other Owner","Other Kitchen")
            customer=auth("customer","customer@test.local","Customer")
            second_customer=auth("customer","other@test.local","Other Customer")
            rider=auth("rider","rider@test.local","Rider")
            second_rider=auth("rider","rider2@test.local","Rider Two")
            def state(role,token,query=""):
                r=c.get(ROOT+f"/{role}/state"+query,headers=token)
                self.assertEqual(r.status_code,200,r.text);return r.json()
            def cmd(role,token,action,*args,selected=None,status=200):
                r=c.post(ROOT+f"/{role}/actions/{action}",headers=token,json={"args":list(args),"restaurant_id":selected})
                self.assertEqual(r.status_code,status,(action,r.text))
                return r.json()
            self.assertEqual(c.get(ROOT+"/admin/state",headers=partner).status_code,403)
            self.assertEqual(c.post(ROOT+"/auth/register",json={"role":"admin","email":"hack@test.local","name":"Hacker","password":"abcdefgh"}).status_code,422)
            p=state("partner",partner);rid=p["restaurantId"]
            self.assertEqual(c.get(ROOT+"/partner/state?restaurant_id="+str(rid),headers=second_partner).status_code,404)
            self.assertEqual(state("customer",customer)["catalogue"],[])
            profile={**p["p"],"name":"Integration Kitchen","city":"Vijayawada","area":"Benz Circle","street":"Test Street","pin":"520010","fssaiNumber":"TEST-LICENCE","cuisines":"South Indian, Andhra","coordinates":{"lat":16.5100,"lng":80.6450}}
            cmd("partner",partner,"saveProfile",profile)
            cmd("partner",partner,"setAccepting",True,status=409)
            cmd("admin",admin,"approveRestaurant",rid,status=409)
            cmd("admin",admin,"verifyRestaurantDocuments",rid)
            cmd("admin",admin,"approveRestaurant",rid)
            cmd("partner",partner,"setAccepting",True)
            # Real menu mutation, nutrition, variants and offers.
            d=dict(id=0,n="Protein Paneer Bowl",price=179,prep=12,sec="Bowls",veg=True,best=True,on=True,protein=25,kcal=450,variants="Regular, 179\nLarge, 249",addons="Extra paneer, 30")
            updated=cmd("partner",partner,"saveDish",d)["state"]
            did=updated["dishes"][0]["id"]
            cmd("partner",second_partner,"deleteDish",did,status=404)
            cat=state("customer",customer)["catalogue"];self.assertEqual(len(cat),1)
            restaurant=cat[0];self.assertEqual(restaurant["menu"][0]["protein"],25)
            dish=restaurant["menu"][0]
            cmd("partner",partner,"snoozeDish",did,"Today")
            self.assertEqual(state("customer",customer)["catalogue"][0]["menu"],[])
            cmd("partner",partner,"restockDish",did)
            cmd("partner",partner,"addOffer",{"t":"10% off","pct":10,"min":100})
            cmd("customer",customer,"toggleFavourite",restaurant["id"])
            self.assertEqual(state("customer",customer)["favourites"],[restaurant["id"]])
            self.assertEqual(state("customer",second_customer)["favourites"],[])
            cmd("customer",customer,"toggleFavouriteDish",restaurant["id"],dish["id"])
            address=dict(label="Home",line="Flat 5",city="Vijayawada",area="Benz Circle",pin="520010",coordinates={"lat":16.51,"lng":80.646},coordinateSource="manual")
            data=cmd("customer",customer,"addAddress",address)["state"];aid=data["addressId"]
            cmd("customer",second_customer,"selectAddress",aid,status=409)
            body=dict(restaurant_id=restaurant["id"],address_id=aid,lines=[dict(dishId=dish["id"],qty=2,options=["Regular","Extra paneer"],unit=1,name="Fake")],coupon=None,tip=20,donate=False,payment="cod",instructions=["Leave at door"],note="Less spicy",idempotency="test-order-1")
            q=c.post(ROOT+"/customer/cart/quote",headers=customer,json=body)
            self.assertEqual(q.status_code,200,q.text)
            bill=q.json()["bill"]
            self.assertEqual(bill["items"],418);self.assertEqual(bill["discount"],41.8)
            body["expected_total"]=1
            cmd("customer",customer,"placeOrder",body,status=409)
            body["expected_total"]=bill["total"]
            invalid={**body,"payment":"upi-gpay"}
            cmd("customer",customer,"placeOrder",invalid,status=409)
            oid=cmd("customer",customer,"placeOrder",body)["result"]
            self.assertEqual(cmd("customer",customer,"placeOrder",body)["result"],oid)
            self.assertEqual(len(state("customer",customer)["orders"]),1)
            self.assertEqual(state("partner",partner)["orders"][0]["id"],oid)
            self.assertEqual(state("admin",admin)["orders"][0]["id"],oid)
            self.assertEqual(c.get(ROOT+f"/customer/orders/{oid}",headers=second_customer).status_code,404)
            cmd("partner",second_partner,"acceptOrder",oid,12,status=404)
            cmd("partner",partner,"acceptOrder",oid,12)
            cmd("customer",customer,"cancelOrder",oid,status=409)
            self.assertEqual(state("customer",customer)["orders"][0]["serverStage"],"preparing")
            rids=[]
            for tok,name in ((rider,"Rider"),(second_rider,"Rider Two")):
                rp=state("rider",tok)["p"]
                rp.update(name=name,city="Vijayawada")
                cmd("rider",tok,"saveProfile",rp)
                cmd("rider",tok,"toggleOnline",status=409)
                who=next(r for r in state("admin",admin)["riders"] if r["n"]==name)
                rids.append(who["id"])
                cmd("admin",admin,"verifyRider",who["id"])
                cmd("rider",tok,"toggleOnline")
            req=state("rider",rider)["orders"][0]
            self.assertEqual(req["id"],oid);self.assertNotIn("otp",req)
            self.assertNotIn("Flat 5",req["ca"])
            # Assignment atomic: two concurrent accepts, only one succeeds.
            def accept(token):
                return c.post(ROOT+"/rider/actions/accept",headers=token,json={"args":[oid]}).status_code
            with ThreadPoolExecutor(max_workers=2) as pool: statuses=list(pool.map(accept,(rider,second_rider)))
            self.assertEqual(sorted(statuses),[200,409])
            winner=rider if statuses[0]==200 else second_rider
            loser=second_rider if statuses[0]==200 else rider
            self.assertEqual(state("customer",customer)["orders"][0]["serverStage"],"assigned")
            cmd("rider",loser,"step",oid,"atRest",status=404)
            cmd("rider",winner,"step",oid,"atRest")
            cmd("rider",winner,"step",oid,"picked",status=409)
            cmd("partner",partner,"moveOrder",oid,"ready")
            cmd("partner",partner,"moveOrder",oid,"delivered",status=409)
            cmd("rider",winner,"step",oid,"picked")
            cmd("rider",winner,"step",oid,"atCust")
            order=state("customer",customer)["orders"][0];secret=order["handoverCode"]
            wrong="0000" if secret!="0000" else "0001"
            cmd("rider",winner,"deliver",oid,wrong,status=409)
            cmd("rider",winner,"deliver",oid,secret)
            cmd("rider",winner,"deliver",oid,secret,status=409)
            self.assertEqual(state("partner",partner)["orders"][0]["st"],"delivered")
            self.assertEqual(state("customer",customer)["orders"][0]["serverStage"],"delivered")
            self.assertEqual(state("admin",admin)["orders"][0]["st"],"delivered")
            self.assertEqual(state("rider",winner)["cash"],bill["total"])
            payout=state("admin",admin)["settlementRows"]
            self.assertEqual(len(payout),2)
            cmd("admin",admin,"markPaid","r:"+str(oid),"TEST-TRANSFER-REF")
            cmd("admin",admin,"markPaid","r:"+str(oid),"DUPLICATE",status=409)
            self.assertTrue(state("partner",partner)["orders"][0]["paid"])
            cmd("customer",customer,"rateOrder",oid,5,4,"Excellent")
            self.assertEqual(state("partner",partner)["reviews"][0]["r"],5)
            cmd("partner",partner,"replyReview",oid,"Thank you")
            tid=cmd("customer",customer,"createTicket",oid,"Test issue","Please help")["result"]
            cmd("admin",admin,"replyTicket",tid,"We are reviewing")
            cmd("admin",admin,"resolveTicket",tid)
            self.assertTrue(any(n["title"]=="Support reply" for n in state("customer",customer)["notifications"]))
            # Second restaurant belongs to same partner, isolated menu.
            new=cmd("partner",partner,"createRestaurant","Kitchen Two")["result"]
            self.assertEqual(state("partner",partner,"?restaurant_id="+str(new))["dishes"],[])
            self.assertEqual(len(state("partner",partner)["restaurants"]),2)
            cmd("admin",admin,"suspendRestaurant",rid)
            self.assertEqual(state("customer",customer)["catalogue"],[])
            with db.transaction() as conn:
                self.assertEqual(db.one(conn,"SELECT COUNT(*) n FROM orders")["n"],1)
                self.assertEqual(db.one(conn,"SELECT COUNT(*) n FROM cash_records")["n"],1)
                self.assertGreater(db.one(conn,"SELECT COUNT(*) n FROM order_events")["n"],3)
            self.assertEqual(c.post(ROOT+"/auth/logout",headers=second_customer,json={}).status_code,200)
            self.assertEqual(c.get(ROOT+"/customer/state",headers=second_customer).status_code,401)
        with TestClient(create_app()) as restarted:
            self.assertEqual(restarted.get(ROOT+"/admin/state",headers=admin).json()["orders"][0]["st"],"delivered")
            print("PASS: registration, ownership, approval, menu, quote integrity, orders, concurrent assignment, delivery, ratings, tickets, persistence.")

if __name__=="__main__":unittest.main()
