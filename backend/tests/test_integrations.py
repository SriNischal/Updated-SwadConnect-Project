"""Integration contracts with isolated PostgreSQL and simulated external provider responses.
These tests never send money, SMS, requests to Google or push alerts to real devices.
"""
import hashlib, hmac, json, tempfile, unittest, os
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import create_app
from app.connected import db, api, providers
from app.connected.domain import IST
from app.connected.security import create_user
from app.connected.push_worker import process_batch
from tests.postgres_fixture import isolated_postgres

ENV={
    "RAZORPAY_KEY_ID":"rzp_test_fixture","RAZORPAY_KEY_SECRET":"mock-secret",
    "RAZORPAY_WEBHOOK_SECRET":"mock-hook","TWILIO_ACCOUNT_SID":"AC"+"a"*32,
    "TWILIO_AUTH_TOKEN":"mock-twilio-secret","TWILIO_VERIFY_SERVICE_SID":"VA"+"a"*32,
    "GOOGLE_MAPS_SERVER_KEY":"mock-google-secret","FIREBASE_PROJECT_ID":"fixture",
    "GOOGLE_APPLICATION_CREDENTIALS":"fixture-not-real.json","FIREBASE_WEB_API_KEY":"mock-public",
    "FIREBASE_AUTH_DOMAIN":"fixture.firebaseapp.com","FIREBASE_MESSAGING_SENDER_ID":"123",
    "FIREBASE_WEB_APP_ID":"1:123:web:abc","FIREBASE_VAPID_PUBLIC_KEY":"fixture-public"
}
PASSWORD="testpassword123"
class IntegrationsTest(unittest.TestCase):
    def setUp(self):
        api._limit.clear()
        self.fixture=isolated_postgres();self.fixture.__enter__()
        self.addCleanup(self.fixture.__exit__,None,None,None)
        self.env=patch.dict(os.environ, ENV);self.env.start()
        self.addCleanup(self.env.stop)
        self.client=TestClient(create_app());self.c=self.client.__enter__()
        self.addCleanup(self.client.__exit__,None,None,None)
        with db.transaction(True) as d:create_user(d,"admin@fixture.local","Admin",PASSWORD,"admin")
        self.admin=self.auth("admin","admin",False)
        self.customer=self.auth("customer","client")
        self.other=self.auth("customer","other")
        self.partner=self.auth("partner","kitchen")
        self.rider=self.auth("rider","rider")
    def request(self,path,token=None,body=None,status=200):
        r=self.c.request("GET" if body is None else "POST","/api/v1"+path,headers=token or {},json=body)
        self.assertEqual(r.status_code,status,(path,r.text))
        return r.json()
    def auth(self,role,name,register=True):
        body=dict(role=role,email=name+"@fixture.local",password=PASSWORD)
        if register:body.update(name=name,restaurant_name="Kitchen" if role=="partner" else "")
        return {"Authorization":"Bearer "+self.request("/auth/"+("register" if register else "login"),body=body,status=201 if register else 200)["access_token"]}
    def state(self,role,token):return self.request("/"+role+"/state",token)
    def cmd(self,role,token,cmd,*args,status=200):
        return self.request("/"+role+"/actions/"+cmd,token,dict(args=args),status)
    def feature(self,role,token,module,values,key=None,status=201):
        return self.request("/"+role+"/features/"+module,token,dict(values=values,request_key=key),status)
    def catalogue(self):
        p=self.state("partner",self.partner);rid=p["restaurantId"]
        profile={**p["p"],"name":"Kitchen","city":"Vijayawada","area":"Benz Circle","street":"Test Street","pin":"520010","fssaiNumber":"TEST-LICENCE","cuisines":"Andhra","coordinates":{"lat":16.51,"lng":80.645}}
        self.cmd("partner",self.partner,"saveProfile",profile)
        self.cmd("admin",self.admin,"verifyRestaurantDocuments",rid)
        self.cmd("admin",self.admin,"approveRestaurant",rid)
        self.cmd("partner",self.partner,"setAccepting",True)
        d=dict(id=0,n="Paneer bowl",price=179,prep=12,sec="Bowls",veg=True,best=True,on=True,protein=25)
        did=self.cmd("partner",self.partner,"saveDish",d)["state"]["dishes"][0]["id"]
        rest=self.state("customer",self.customer)["catalogue"][0]
        addr=dict(label="Home",line="Flat 5",city="Vijayawada",area="Benz Circle",pin="520010",coordinates={"lat":16.51,"lng":80.646},coordinateSource="manual")
        aid=self.cmd("customer",self.customer,"addAddress",addr)["state"]["addressId"]
        return did,dict(restaurant_id=rest["id"],address_id=aid,lines=[dict(dishId=rest["menu"][0]["id"],qty=2,options=[])],coupon=None,tip=0,donate=False,payment="cod",instructions=[],note="",idempotency="connected-test-checkout")
    def test_workflows_and_stock(self):
        did,body=self.catalogue()
        stock={"dish":f"Paneer bowl (#{did})","stock":"2","threshold":"1"}
        r=self.feature("partner",self.partner,"inventory",stock,"stock-unique-1")
        self.assertEqual(r["status"],"applied")
        self.assertEqual(r["id"],self.feature("partner",self.partner,"inventory",stock,"stock-unique-1")["id"])
        self.feature("partner",self.customer,"inventory",stock,status=403)
        body["lines"][0]["qty"]=3
        self.request("/customer/cart/quote",self.customer,body,409)
        body["lines"][0]["qty"]=2
        today=datetime.now(IST).date()
        coupon=dict(name="Fixture coupon",code="TESTSAVE",type="Percentage",value="10",minimum="100",limit="1",start=today.isoformat(),end=(today+timedelta(days=1)).isoformat(),audience="All")
        self.assertEqual(self.feature("admin",self.admin,"campaigns",coupon)["status"],"applied")
        body["coupon"]="TESTSAVE"
        bill=self.request("/customer/cart/quote",self.customer,body)["bill"]
        self.assertEqual(bill["discount"],35.8)
        body["expected_total"]=bill["total"]
        oid=self.request("/customer/orders",self.customer,body,201)["id"]
        self.assertEqual(self.state("partner",self.partner)["dishes"][0]["stock"],0)
        self.assertEqual(self.state("customer",self.customer)["catalogue"][0]["menu"],[])
        self.cmd("customer",self.customer,"cancelOrder",oid)
        self.assertEqual(self.state("partner",self.partner)["dishes"][0]["stock"],2)
        self.request("/admin/coupons/TESTSAVE",self.admin,{"enabled":False})
        self.request("/customer/cart/quote",self.customer,body,409)
        values=dict(topic="Account",channel="Chat",message="Fixture support request")
        req=self.feature("customer",self.customer,"support-chat",values,"support-unique-1")
        self.assertEqual(req["status"],"submitted")
        self.assertEqual(self.request("/customer/features/requests",self.other),[])
        self.assertEqual(self.request("/admin/feature-review",self.admin)[0]["id"],req["id"])
        self.request("/admin/feature-review/"+str(req["id"]),self.admin,{"decision":"reviewed","note":"Support has received the request"})
        self.assertEqual(self.request("/customer/features/requests",self.customer)[0]["status"],"reviewed")
        self.assertTrue(any(n["title"]=="Request reviewed" for n in self.request("/notifications",self.customer)))
    def test_concurrent_stock_checkout(self):
        from concurrent.futures import ThreadPoolExecutor
        from copy import deepcopy
        did,body=self.catalogue()
        self.feature("partner",self.partner,"inventory",{"dish":f"Paneer bowl (#{did})","stock":"2","threshold":"1"})
        address=dict(label="Home",line="Near park",city="Vijayawada",area="Benz Circle",pin="520010",coordinates={"lat":16.51,"lng":80.646},coordinateSource="manual")
        other=deepcopy(body)
        other["address_id"]=self.cmd("customer",self.other,"addAddress",address)["state"]["addressId"]
        other["idempotency"]="second-customer-checkout"
        for data,token in [(body,self.customer),(other,self.other)]:
            data["expected_total"]=self.request("/customer/cart/quote",token,data)["bill"]["total"]
        def checkout(pair):
            data,token=pair
            return self.c.post("/api/v1/customer/orders",headers=token,json=data).status_code
        with ThreadPoolExecutor(max_workers=2) as pool:
            statuses=list(pool.map(checkout,[(body,self.customer),(other,self.other)]))
        self.assertEqual(sorted(statuses),[201,409])
        self.assertEqual(self.state("partner",self.partner)["dishes"][0]["stock"],0)
        self.assertEqual(len(self.state("admin",self.admin)["orders"]),1)

    def test_payment_tracking_and_refund(self):
        did,body=self.catalogue();body["payment"]="online"
        bill=self.request("/customer/cart/quote",self.customer,body)["bill"];body["expected_total"]=bill["total"]
        self.request("/customer/orders",self.customer,body,409)
        amount=round(bill["total"]*100)
        payment={"id":"pay_fixture1","order_id":"order_fixture1","amount":amount,"currency":"INR","status":"captured"}
        def provider(path,data=None):
            if path=="/orders":return {"id":"order_fixture1","amount":data["amount"],"currency":"INR"}
            if path.endswith("/refund"):return {"id":"rfnd_fixture1","payment_id":payment["id"],"amount":amount,"status":"processed"}
            if path.endswith("/payments"):return {"items":[payment]}
            if path=="/payments/pay_fixture1":return payment
            self.fail("Unexpected provider request "+path)
        with patch.object(providers,"razorpay",side_effect=provider):
            p=self.request("/customer/payments/intents",self.customer,body,201);pid=p["id"]
            values=dict(razorpay_order_id="order_fixture1",razorpay_payment_id="pay_fixture1",razorpay_signature="0"*64)
            self.request(f"/customer/payments/{pid}/verify",self.customer,values,400)
            self.request(f"/customer/payments/{pid}/reconcile",self.other,{},404)
            self.assertEqual(self.state("customer",self.customer)["orders"],[])
            values["razorpay_signature"]=hmac.new(ENV["RAZORPAY_KEY_SECRET"].encode(),b"order_fixture1|pay_fixture1",hashlib.sha256).hexdigest()
            result=self.request(f"/customer/payments/{pid}/verify",self.customer,values)
            self.assertEqual(result["status"],"completed")
            oid=result["orderId"]
            self.assertEqual(self.request(f"/customer/payments/{pid}/reconcile",self.customer,{})["orderId"],oid)
            event=json.dumps({"event":"payment.captured","payload":{"payment":{"entity":payment}}}).encode()
            url="/api/v1/payments/webhook"
            self.assertEqual(self.c.post(url,content=event,headers={"x-razorpay-signature":"bad"}).status_code,401)
            self.assertEqual(self.c.post(url,content=event,headers={"x-razorpay-signature":hmac.new(ENV["RAZORPAY_WEBHOOK_SECRET"].encode(),event,hashlib.sha256).hexdigest()}).status_code,200)
            self.assertEqual(len(self.state("customer",self.customer)["orders"]),1)
            self.request(f"/admin/payments/{pid}/refund",self.admin,{"reason":"Unauthorized before cancel"},409)
            self.cmd("partner",self.partner,"acceptOrder",oid,12)
            rp=self.state("rider",self.rider)["p"];rp.update(city="Vijayawada",name="Fixture rider")
            self.cmd("rider",self.rider,"saveProfile",rp)
            rider_id=self.state("admin",self.admin)["riders"][0]["id"]
            self.cmd("admin",self.admin,"verifyRider",rider_id)
            self.cmd("rider",self.rider,"toggleOnline")
            loc=dict(order_id=oid,lat=16.51,lng=80.64,accuracy=12)
            self.request("/rider/location",self.rider,loc,404)
            self.cmd("rider",self.rider,"accept",oid)
            prepaid=next(o for o in self.state("rider",self.rider)["orders"] if o["id"]==oid)
            self.assertFalse(prepaid["cod"]);self.assertEqual(prepaid["amt"],0)
            self.assertTrue(self.request("/rider/location",self.rider,loc)["accepted"])
            self.assertEqual(self.request(f"/tracking/{oid}",self.customer)["location"]["lat"],16.51)
            self.request(f"/tracking/{oid}",self.other,status=404)
            self.request(f"/tracking/{oid}",self.partner,status=403)
            with patch.object(providers,"route",return_value={"distanceMeters":500,"duration":"120s","polyline":"fixture"}) as route:
                self.assertEqual(self.request(f"/tracking/{oid}/route",self.customer)["distanceMeters"],500);route.assert_called_once()
            self.request(f"/rider/location/{oid}/stop",self.rider,{})
            self.assertIsNone(self.request(f"/tracking/{oid}",self.customer)["location"])
            self.cmd("admin",self.admin,"cancelOrder",oid,"Fixture cancellation")
            self.assertEqual(self.request(f"/admin/payments/{pid}/refund",self.admin,{"reason":"Cancelled fixture order"})["status"],"refunded")
            self.request(f"/admin/payments/{pid}/refund",self.admin,{"reason":"Duplicate fixture refund"},409)
    def test_otp_push_and_config(self):
        flags=self.request("/integrations/status")
        self.assertTrue(all(flags[k] for k in ("payments","otp","routes","push")))
        self.assertNotIn("mock-secret",json.dumps(flags))
        phone="+919876543210";sid="VE"+"a"*32
        def twilio(action,data):
            if action=="Verifications":return {"sid":sid,"status":"pending"}
            return {"sid":sid,"status":"approved" if data["Code"]=="123456" else "pending","to":phone}
        with patch.object(providers,"verify_api",side_effect=twilio):
            start=dict(role="customer",phone=phone,purpose="enroll",password=PASSWORD)
            challenge=self.request("/auth/otp/start",self.customer,start)["challenge_id"]
            verify=dict(challenge_id=challenge,code="999999")
            self.request("/auth/otp/verify",self.customer,verify,400)
            verify["code"]="123456"
            self.request("/auth/otp/verify",self.other,verify,404)
            self.assertTrue(self.request("/auth/otp/verify",self.customer,verify)["verified"])
            self.request("/auth/otp/verify",self.customer,verify,400)
            with db.transaction(True) as d:d.execute("UPDATE otp_challenges SET created_at=created_at-61000")
            challenge=self.request("/auth/otp/start",body=dict(role="customer",phone=phone,purpose="login"))["challenge_id"]
            login=self.request("/auth/otp/verify",body=dict(challenge_id=challenge,code="123456"))
            self.assertEqual(login["user"]["email"],"client@fixture.local")
        token="fixture-token-not-real-123456789"
        self.request("/notifications/devices",self.customer,{"token":token})
        with db.transaction(True) as d:
            uid=db.one(d,"SELECT id FROM users WHERE email='client@fixture.local'")["id"]
            db.notify(d,uid,"Fixture","Fixture message")
        sent=[];self.assertEqual(process_batch(sent.append),1);self.assertEqual(sent,[token])
        self.request("/notifications/read",self.customer,{})
        self.assertTrue(all(n["read"] for n in self.request("/notifications",self.customer)))
        # Recovery consumes a verified SMS challenge and invalidates old sessions/devices.
        with db.transaction(True) as d:d.execute("UPDATE otp_challenges SET created_at=created_at-61000")
        with patch.object(providers,"verify_api",side_effect=twilio):
            challenge=self.request("/auth/otp/start",body=dict(role="customer",phone=phone,purpose="reset"))["challenge_id"]
            self.assertTrue(self.request("/auth/otp/verify",body=dict(challenge_id=challenge,code="123456",new_password="new-fixture-password"))["reset"])
        self.request("/auth/me",self.customer,status=401)
        self.request("/auth/login",body=dict(role="customer",email="client@fixture.local",password=PASSWORD),status=401)
        self.request("/auth/login",body=dict(role="customer",email="client@fixture.local",password="new-fixture-password"))
        with db.transaction() as d:self.assertEqual(db.one(d,"SELECT COUNT(*) n FROM push_devices")["n"],0)
        with patch.dict(os.environ,{"RAZORPAY_KEY_ID":"","TWILIO_ACCOUNT_SID":"","GOOGLE_MAPS_SERVER_KEY":"","FIREBASE_PROJECT_ID":""}):
            self.assertFalse(any(self.request("/integrations/status")[k] for k in ("payments","otp","routes","push")))
            self.request("/auth/otp/start",body=dict(role="customer",phone=phone,purpose="login"),status=503)

if __name__=="__main__":unittest.main()
