"""Allowlisted commands. Each command is validated and committed atomically."""
from .domain import *
from .security import create_user


def partner_action(db,u,r,action,a):
    uid=u["id"]; rid=r["id"]; p=load(r["profile"])
    if action=="saveProfile":
        new=profile(a[0],p)
        for field in ("cover","logo"):new[field]=save_photo(db,rid,new[field])
        # Changing business identity/location requires renewed approval.
        identity=any(p.get(k)!=new.get(k) for k in ("name","city","area","street","pin","coordinates","fssaiNumber"))
        if new["veg"] and any(not load(d["data"])["veg"] for d in rows(db,"SELECT data FROM dishes WHERE restaurant_id=? AND deleted=0",(rid,))): fail("Remove non-vegetarian dishes before marking this kitchen pure veg")
        if identity and r["status"]=="approved":
            db.execute("UPDATE restaurants SET profile=?, status='pending',accepting=0,docs_checked=0 WHERE id=?",(dump(new),rid))
        else: db.execute("UPDATE restaurants SET profile=?,docs_checked=? WHERE id=?",(dump(new),0 if identity else r["docs_checked"],rid))
        for field in ("cover","logo"):
            if p.get(field,"")!=new[field]:remove_unused_photo(db,rid,p.get(field,""))
    elif action=="setAccepting":
        value=flag(a[0])
        if value and r["status"]!="approved":fail("Admin must approve the restaurant first",409)
        db.execute("UPDATE restaurants SET accepting=? WHERE id=?",(int(value),rid))
    elif action=="toggleAuto": db.execute("UPDATE restaurants SET auto_accept=1-auto_accept WHERE id=?",(rid,))
    elif action=="setReopen": db.execute("UPDATE restaurants SET reopen=? WHERE id=?",(text(a[0],100),rid))
    elif action=="setLeave":
        val=text(a[0],10)
        if val:
            try:datetime.fromisoformat(val)
            except ValueError:fail("Invalid date")
        db.execute("UPDATE restaurants SET day_off=? WHERE id=?",(val,rid))
    elif action in ("addSection","removeSection"):
        sec=text(a[0],100,True); L=load(r["sections"])
        if action=="addSection":
            if sec not in L: L.append(sec)
        else:
            L=[x for x in L if x!=sec]
            for d in rows(db,"SELECT * FROM dishes WHERE restaurant_id=? AND deleted=0",(rid,)):
                value=load(d["data"])
                if value["sec"]==sec:
                    value["sec"]="";db.execute("UPDATE dishes SET data=? WHERE id=?",(dump(value),d["id"]))
        db.execute("UPDATE restaurants SET sections=? WHERE id=?",(dump(L),rid))
    elif action=="saveDish":
        d=obj(a[0]); key=integer(d.get("id",0),0,2**53-1)
        save_dish(db,r,d,dish_row(db,r,key) if key else None)
    elif action=="importDishes":
        for d in array(a[0],500):save_dish(db,r,d)
    elif action in ("deleteDish","snoozeDish","restockDish"):
        d=dish_row(db,r,identifier(a[0]));v=load(d["data"])
        if action=="deleteDish":
            db.execute("UPDATE dishes SET deleted=1 WHERE id=?",(d["id"],))
            remove_unused_photo(db,rid,v.get("img",""))
        else:
            v["on"]=action=="restockDish";v["until"]="" if v["on"] else text(a[1],100)
            db.execute("UPDATE dishes SET data=? WHERE id=?",(dump(v),d["id"]))
    elif action in ("acceptOrder","rejectOrder","moveOrder"):
        o=order_by_id(db,a[0],u,"partner",r)
        if action=="acceptOrder":
            if o["status"]!="placed":fail("Order is no longer awaiting acceptance",409)
            if o["accept_deadline"] and o["accept_deadline"]<=now():fail("Acceptance deadline passed. The background worker will expire this order.",409)
            eta=integer(a[1],1,240)
            db.execute("UPDATE orders SET accepted_at=?,prep_minutes=? WHERE id=?",(now(),eta,o["id"]))
            event(db,o,"accepted",u)
        elif action=="rejectOrder":
            if o["status"]!="placed":fail("Only new orders can be rejected",409)
            db.execute("UPDATE orders SET reason=? WHERE id=?",(text(a[1],300,True),o["id"]))
            event(db,o,"rejected",u)
        else:
            if a[1]!="ready" or o["status"]!="accepted":fail("Only mark an accepted order ready. Rider confirms pickup and delivery.",409)
            db.execute("UPDATE orders SET ready_at=? WHERE id=?",(now(),o["id"]))
            event(db,o,"ready",u)
    elif action=="replyReview":
        o=order_by_id(db,a[0],u,"partner",r)
        if not one(db,"SELECT order_id FROM ratings WHERE order_id=?",(o["id"],)):fail("Review not found",404)
        db.execute("UPDATE ratings SET reply=? WHERE order_id=?",(text(a[1],1000,True),o["id"]))
        notify(db,o["customer_id"],"Restaurant reply",text(a[1],1000,True))
    elif action=="addTicket":
        ticket(db,u,a[0],a[1],None,rid)
    elif action in ("addOffer","toggleOffer","deleteOffer","addAd","toggleAd","deleteAd","addStaff","deleteStaff"):
        kind="offer" if "Offer" in action else "ad" if "Ad" in action else "staff"
        if action.startswith("add"):
            d=obj(a[0])
            if kind=="offer": value=dict(t=text(d.get("t"),120,True),pct=number(d.get("pct"),1,90),min=rupees(money(d.get("min",0))),on=True)
            elif kind=="ad": value=dict(t=text(d.get("t"),120,True),b=rupees(money(d.get("b",0))),d=integer(d.get("d",1),1,365),on=False) # No paid ad delivery.
            else:value=dict(n=text(d.get("n"),100,True),p=text(d.get("p"),50),r=choice(d.get("r"),("Manager","Kitchen","Cashier")))
            insert(db,"INSERT INTO restaurant_resources(restaurant_id,kind,data) VALUES(?,?,?)",(rid,kind,dump(value)))
        else:
            item=one(db,"SELECT * FROM restaurant_resources WHERE id=? AND restaurant_id=? AND kind=?",(identifier(a[0]),rid,kind))
            if not item:fail("Record not found",404)
            if action.startswith("delete"):db.execute("DELETE FROM restaurant_resources WHERE id=?",(item["id"],))
            elif kind=="ad":fail("Paid advertising requires a billing integration",409)
            else:
                v=load(item["data"]);v["on"]=not v["on"];db.execute("UPDATE restaurant_resources SET data=? WHERE id=?",(dump(v),item["id"]))
    else: fail("Unsupported restaurant action",404)
    audit(db,uid,f"Restaurant #{rid}: {action}")


def ticket(db,u,subject,message,oid=None,rid=None):
    if oid is not None:order_by_id(db,oid,u,"customer")
    return insert(db,"INSERT INTO tickets(user_id,order_id,restaurant_id,subject,message,at) VALUES(?,?,?,?,?,?)",(u["id"],oid,rid,text(subject,120,True),text(message,3000,True),now()))


def customer_action(db,u,action,a):
    uid=u["id"]; pref=load(one(db,"SELECT preferences FROM customer_profiles WHERE user_id=?",(uid,))["preferences"])
    if action=="addAddress":
        address=address_data(a[0])
        db.execute("INSERT INTO addresses(id,customer_id,data) VALUES(?,?,?)",(address["id"],uid,dump(address)));pref["addressId"]=address["id"]
    elif action=="selectAddress":
        addr=owned_address(db,uid,a[0]);pref["addressId"]=addr["id"]
    elif action=="selectLocation":pref["addressId"]=""
    elif action=="removeAddress":
        owned_address(db,uid,a[0]);db.execute("DELETE FROM addresses WHERE id=? AND customer_id=?",(a[0],uid))
        if pref.get("addressId")==a[0]:pref["addressId"]=""
    elif action in ("toggleFavourite","toggleFavouriteDish"):
        r=restaurant(db,text(a[0],100),public=True);did=text(a[1],100) if action.endswith("Dish") else ""
        if did and not one(db,"SELECT id FROM dishes WHERE public_id=? AND restaurant_id=? AND deleted=0",(did,r["id"])):fail("Dish not found",404)
        if one(db,"SELECT 1 FROM favourites WHERE customer_id=? AND restaurant_id=? AND dish_id=?",(uid,r["id"],did)):
            db.execute("DELETE FROM favourites WHERE customer_id=? AND restaurant_id=? AND dish_id=?",(uid,r["id"],did))
        else:db.execute("INSERT INTO favourites VALUES(?,?,?)",(uid,r["id"],did))
    elif action=="placeOrder": return place(db,u,a[0])
    elif action=="cancelOrder":
        o=order_by_id(db,a[0],u,"customer")
        if o["status"]!="placed":fail("Kitchen has accepted the order. Contact support.",409)
        event(db,o,"cancelled",u)
    elif action=="rateOrder":
        o=order_by_id(db,a[0],u,"customer")
        if o["status"]!="delivered":fail("Rate the order after delivery",409)
        if one(db,"SELECT 1 FROM ratings WHERE order_id=?",(o["id"],)):fail("This order is already rated",409)
        db.execute("INSERT INTO ratings(order_id,food,rider,text) VALUES(?,?,?,?)",(o["id"],integer(a[1],1,5),integer(a[2],1,5),text(a[3],1000)))
    elif action=="markNotificationsRead":db.execute("UPDATE notifications SET read=1 WHERE user_id=?",(uid,))
    elif action=="createTicket":return ticket(db,u,a[1],a[2],a[0])
    else:fail("Unsupported customer action",404)
    db.execute("UPDATE customer_profiles SET preferences=? WHERE user_id=?",(dump(pref),uid))


def rider_action(db,u,action,a):
    uid=u["id"];r=one(db,"SELECT * FROM rider_profiles WHERE user_id=?",(uid,));p=load(r["profile"])
    active=one(db,"SELECT * FROM orders WHERE rider_id=? AND status NOT IN ('cancelled','rejected','delivered') AND rider_stage NOT IN ('','req')",(uid,))
    if action=="saveProfile":
        v=obj(a[0])
        new={k:text(v.get(k,p.get(k,"")),200,k in ("name","city","vehicle")) for k in DEFAULT_RIDER if k not in ("bank","ifsc","emg","emgp")}
        new.update(bank="",ifsc="",emg="",emgp="") # Do not collect sensitive banking/contact details in development.
        if active and not same(new["city"],p["city"]): fail("Finish active delivery before changing city",409)
        from .rider_ops import profile_identity_changed
        profile_identity_changed(db,r,new,active)
        db.execute("UPDATE rider_profiles SET profile=? WHERE user_id=?",(dump(new),uid))
        db.execute("UPDATE users SET name=? WHERE id=?",(new["name"],uid))
    elif action=="setShift":db.execute("UPDATE rider_profiles SET shift=? WHERE user_id=?",(choice(a[0],("full","part")),uid))
    elif action=="toggleOnline":
        if not r["online"]:
            if r["kyc"]!="verified" or not p.get("city"):fail("Admin verification and a city are required",409)
            from .rider_ops import start_session
            started=now()
            db.execute("UPDATE rider_profiles SET online=1,since=? WHERE user_id=?",(started,uid))
            start_session(db,r,started)
        else:
            if active or one(db,"SELECT id FROM orders WHERE rider_id=? AND status NOT IN ('cancelled','rejected','delivered')",(uid,)):fail("Finish or decline your current assignment first",409)
            from .rider_ops import end_session
            ended=now()
            db.execute("UPDATE rider_profiles SET online=0,mins=mins+? WHERE user_id=?",(max(0,(ended-r["since"])/60000),uid))
            end_session(db,r,ended)
    elif action in ("accept","reject"):
        o=one(db,"SELECT * FROM orders WHERE id=?",(identifier(a[0]),))
        if not o or o["status"] not in ("accepted","ready") or o["rider_id"] not in (None,uid) or o["rider_stage"] not in ("","req") or not same(p["city"],load(o["payload"])["restaurantCity"]):
            fail("Delivery request is no longer available",409)
        if r["kyc"]!="verified" or not r["online"]:fail("Go online as a verified rider first",409)
        if action=="reject":
            rejected=db.execute("INSERT INTO delivery_rejections VALUES(?,?) ON CONFLICT DO NOTHING",(o["id"],uid)).rowcount
            if o["rider_id"]==uid:db.execute("UPDATE orders SET rider_id=NULL,rider_stage='' WHERE id=?",(o["id"],))
            if rejected:db.execute("UPDATE rider_profiles SET rejected=rejected+1 WHERE user_id=?",(uid,))
        else:
            if active or one(db,"SELECT id FROM orders WHERE rider_id=? AND id<>? AND status NOT IN ('delivered','cancelled','rejected')",(uid,o["id"])):fail("Finish your current delivery first",409)
            if one(db,"SELECT 1 FROM delivery_rejections WHERE order_id=? AND rider_id=?",(o["id"],uid)): fail("You already rejected this request",409)
            db.execute("UPDATE orders SET rider_id=?,rider_stage='toRest' WHERE id=?",(uid,o["id"]))
            notify(db,o["customer_id"],"Rider assigned",f"{u['name']} is assigned to order #{o['id']}",preference=("notifications","orders"))
            notify(db,u["id"],"Delivery assigned",f"Order #{o['id']} is assigned to you.",preference=("alerts","requests"))
    elif action=="step":
        o=order_by_id(db,a[0],u,"rider")
        if o["status"] in CLOSED:fail("Order already closed",409)
        transition={"toRest":"atRest","atRest":"picked","picked":"atCust"}
        to=choice(a[1],("atRest","picked","atCust"))
        if transition.get(o["rider_stage"])!=to:fail("Invalid delivery step",409)
        if to=="picked":
            if o["status"]!="ready":fail("Wait for the restaurant to mark food ready",409)
            if o["pickup_required"] and (not o["pickup_confirmed_at"] or o["pickup_confirmed_rider"]!=uid):fail("Ask the restaurant to confirm pickup first",409)
            event(db,o,"picked",u)
        db.execute("UPDATE orders SET rider_stage=? WHERE id=?",(to,o["id"]))
        notify(db,o["customer_id"],"Delivery update",f"Order #{o['id']}: "+{"atRest":"Rider reached the kitchen","picked":"Food picked up","atCust":"Rider reached your address"}[to],preference=("notifications","orders"))
    elif action=="deliver":
        o=order_by_id(db,a[0],u,"rider")
        if o["status"]!="picked" or o["rider_stage"]!="atCust":fail("Reach the customer first",409)
        code=text(a[1],4)
        if o["code_retry_at"]>now(): fail("Too many wrong codes. Try again in 5 minutes.",429)
        if not re.fullmatch(r"\d{4}",code) or not hmac.compare_digest(hashlib.sha256((o["code_secret"]+code).encode()).hexdigest(),o["code_digest"]):
            count=o["code_attempts"]+1
            db.execute("UPDATE orders SET code_attempts=?,code_retry_at=? WHERE id=?",(0 if count>=5 else count,now()+300000 if count>=5 else 0,o["id"]))
            # Return sentinel so the transaction commits the failed-attempt count.
            return {"error":"Customer code does not match"}
        event(db,o,"delivered",u)
        db.execute("UPDATE orders SET rider_stage='done',delivered_at=? WHERE id=?",(now(),o["id"]))
        payload=load(o["payload"])
        if payload["payment"]=="cod":
            amount=money(payload["bill"]["total"])
            db.execute("UPDATE rider_profiles SET cash=cash+? WHERE user_id=?",(amount,uid))
            insert(db,"INSERT INTO cash_records(rider_id,amount,at,actor_id,kind) VALUES(?,?,?,?,?)",(uid,amount,now(),uid,"delivery"))
    elif action=="addTicket":ticket(db,u,a[0],a[1])
    elif action=="deposit": fail("Cash must be received and recorded by admin; no payment service is connected.",409)
    elif action=="uploadDoc":fail("Secure document upload/review is not configured. Do not upload Aadhaar or bank data here.",409)
    else:fail("Unsupported rider action",404)
    audit(db,uid,f"Rider #{uid}: {action}")


def admin_action(db,u,action,a):
    uid=u["id"]
    if action in ("approveRestaurant","suspendRestaurant","setCommission","verifyRestaurantDocuments"):
        r=restaurant(db,identifier(a[0]))
        if action=="verifyRestaurantDocuments":
            p=profile(load(r["profile"]))
            if not p.get("fssaiNumber"):fail("Restaurant must enter its licence reference before review",409)
            from .partner_ops import enforce_document_review
            enforce_document_review(db,r)
            db.execute("UPDATE restaurants SET docs_checked=1 WHERE id=?",(r["id"],))
        elif action=="approveRestaurant":
            p=profile(load(r["profile"]))
            from .partner_ops import enforce_document_review
            enforce_document_review(db,r)
            if not r["docs_checked"]:fail("Review the restaurant licence before approval",409)
            db.execute("UPDATE restaurants SET status='approved',accepting=0 WHERE id=?",(r["id"],))
            notify(db,r["owner_id"],"Restaurant approved","Your kitchen is approved. Turn on accepting orders to go live.")
        elif action=="suspendRestaurant":
            db.execute("UPDATE restaurants SET status='suspended',accepting=0 WHERE id=?",(r["id"],))
            notify(db,r["owner_id"],"Restaurant suspended","The kitchen is no longer visible to customers.")
        else:db.execute("UPDATE restaurants SET commission=? WHERE id=?",(number(a[1],0,40),r["id"]))
    elif action in ("verifyRider","suspendRider","collectCash"):
        r=one(db,"SELECT * FROM rider_profiles WHERE user_id=?",(identifier(a[0]),))
        if not r:fail("Rider not found",404)
        if action=="verifyRider":
            if not load(r["profile"]).get("city"):fail("Rider must complete their profile before verification")
            from .rider_ops import prevent_legacy_verification
            if prevent_legacy_verification(db,r):db.execute("UPDATE rider_profiles SET kyc='verified' WHERE user_id=?",(r["user_id"],))
            else:db.execute("UPDATE rider_profiles SET kyc='verified',docs=? WHERE user_id=?",(dump({k:2 for k in DOCS}),r["user_id"]))
        elif action=="suspendRider":
            if one(db,"SELECT id FROM orders WHERE rider_id=? AND status NOT IN ('cancelled','rejected','delivered')",(r["user_id"],)):fail("Resolve active rider deliveries before suspension",409)
            from .rider_ops import end_session
            ended=now()
            end_session(db,r,ended)
            db.execute("UPDATE rider_profiles SET kyc='suspended',mins=mins+CASE WHEN online=1 THEN greatest(0,(?-since)/60000) ELSE 0 END,online=0 WHERE user_id=?",(ended,r["user_id"]))
        else:
            if one(db,"SELECT 1 FROM cash_deposits WHERE rider_id=? AND status='pending'",(r["user_id"],)):fail("Review the rider's pending receipt in Cash reconciliation first",409)
            if r["cash"]<=0:fail("No cash to collect",409)
            db.execute("INSERT INTO cash_records(rider_id,amount,at,actor_id,kind) VALUES(?,?,?,?,?)",(r["user_id"],r["cash"],now(),uid,"physical collection recorded"))
            db.execute("UPDATE rider_profiles SET cash=0 WHERE user_id=?",(r["user_id"],))
    elif action=="toggleBlockCustomer":
        c=one(db,"SELECT * FROM users WHERE id=? AND role='customer'",(identifier(a[0]),))
        if not c:fail("Customer not found",404)
        db.execute("UPDATE users SET blocked=1-blocked WHERE id=?",(c["id"],))
        if not c["blocked"]:db.execute("DELETE FROM sessions WHERE user_id=?",(c["id"],))
    elif action=="cancelOrder":
        o=order_by_id(db,a[0],u,"admin")
        if o["status"] in CLOSED or o["status"]=="picked" or (o["pickup_confirmed_at"] and o["pickup_confirmed_rider"]==o["rider_id"]):fail("Cannot cancel a closed or collected order. Contact operations support.",409)
        db.execute("UPDATE orders SET reason=? WHERE id=?",(text(a[1],300,True),o["id"]))
        event(db,o,"cancelled",u)
    elif action=="assignRider":
        o=order_by_id(db,a[0],u,"admin")
        if o["status"] not in ("accepted","ready") or o["rider_stage"] not in ("","req"):fail("Assignment is only allowed before pickup",409)
        r=one(db,"SELECT * FROM rider_profiles WHERE user_id=?",(identifier(a[1]),))
        if not r or r["kyc"]!="verified" or not r["online"] or not same(load(r["profile"])["city"],load(o["payload"])["restaurantCity"]):fail("Select an online verified rider in the same city",409)
        if one(db,"SELECT id FROM orders WHERE rider_id=? AND id<>? AND status NOT IN ('delivered','rejected','cancelled')",(r["user_id"],o["id"])):fail("Rider already has a delivery",409)
        if one(db,"SELECT 1 FROM rider_release_requests WHERE order_id=? AND rider_id=? AND status='approved'",(o["id"],r["user_id"])):fail("Select a different rider; this rider was released from the order",409)
        db.execute("DELETE FROM delivery_rejections WHERE order_id=? AND rider_id=?",(o["id"],r["user_id"]))
        db.execute("UPDATE orders SET rider_id=?,rider_stage='req' WHERE id=?",(r["user_id"],o["id"]))
    elif action in ("replyTicket","resolveTicket"):
        t=one(db,"SELECT * FROM tickets WHERE id=?",(identifier(a[0]),))
        if not t:fail("Ticket not found",404)
        if action=="replyTicket":
            msg=text(a[1],3000,True);db.execute("UPDATE tickets SET reply=? WHERE id=?",(msg,t["id"]));notify(db,t["user_id"],"Support reply",msg)
        else:
            if one(db,"SELECT 1 FROM rider_release_requests WHERE ticket_id=? AND status='pending'",(t["id"],)):fail("Review the pending rider release request before resolving this ticket",409)
            db.execute("UPDATE tickets SET status='resolved' WHERE id=?",(t["id"],));notify(db,t["user_id"],"Support update",f"Ticket #{t['id']} resolved")
    elif action in ("setSetting","toggleZone","saveSettings"):
        s=settings(db)
        if action=="setSetting":
            k=choice(a[0],("comm","gst","fee","base","perkm","peak","minOrder","radius"))
            maximum={"comm":40,"gst":100,"radius":100}.get(k,10000)
            s[k]=number(a[1],1 if k=="radius" else 0,maximum)
        elif action=="toggleZone":
            zone=text(a[0],100,True);s["zones"][zone]=not s["zones"].get(zone,True)
        db.execute("UPDATE platform_settings SET data=? WHERE id=1",(dump(s),))
    elif action=="markPaid":
        key=text(a[0],60,True); ref=text(a[1],100,True)
        if not re.fullmatch(r"[rd]:[0-9]{1,19}",key) or int(key[2:])>2**63-1:fail("Invalid settlement reference")
        o=one(db,"SELECT id,rider_id FROM orders WHERE id=? AND status='delivered'",(int(key[2:]),))
        if not o or (key.startswith("d:") and not o["rider_id"]):fail("Delivered order settlement not found",404)
        if one(db,"SELECT 1 FROM settlements WHERE key=?",(key,)):fail("Settlement already recorded",409)
        db.execute("INSERT INTO settlements(key,paid_at,actor_id,reference) VALUES(?,?,?,?)",(key,now(),uid,ref))
        audit(db,uid,"Offline settlement recorded: "+key)
    elif action in ("addAdmin","removeAdmin"):
        fail("Admin accounts are provisioned securely through the backend CLI",409)
    else:fail("Unsupported admin action",404)
    audit(db,uid,f"Admin: {action} {str(a[0])[:100] if a and isinstance(a[0],(int,str)) else ''}")


# Exact arity prevents malformed payloads becoming server errors.
ARITIES={
 "partner":{"saveProfile":1,"setAccepting":1,"toggleAuto":0,"setReopen":1,"setLeave":1,"addSection":1,"removeSection":1,"saveDish":1,"importDishes":1,"deleteDish":1,"snoozeDish":2,"restockDish":1,"acceptOrder":2,"rejectOrder":2,"moveOrder":2,"replyReview":2,"addTicket":2,"addOffer":1,"toggleOffer":1,"deleteOffer":1,"addAd":1,"toggleAd":1,"deleteAd":1,"addStaff":1,"deleteStaff":1,"createRestaurant":1},
 "customer":{"addAddress":1,"removeAddress":1,"selectAddress":1,"selectLocation":1,"toggleFavourite":1,"toggleFavouriteDish":2,"placeOrder":1,"cancelOrder":1,"rateOrder":4,"markNotificationsRead":0,"createTicket":3},
 "rider":{"saveProfile":1,"setShift":1,"toggleOnline":0,"accept":1,"reject":1,"step":2,"deliver":2,"addTicket":2,"deposit":0,"uploadDoc":1},
 "admin":{"verifyRestaurantDocuments":1,"approveRestaurant":1,"suspendRestaurant":1,"setCommission":2,"verifyRider":1,"suspendRider":1,"collectCash":1,"toggleBlockCustomer":1,"cancelOrder":2,"assignRider":2,"replyTicket":2,"resolveTicket":1,"setSetting":2,"toggleZone":1,"saveSettings":0,"markPaid":2,"addAdmin":2,"removeAdmin":1}
}
