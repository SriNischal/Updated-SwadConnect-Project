"""Database projections and business rules shared by the role-specific APIs."""
from pathlib import Path
import time
import hashlib
import hmac
import math
import os
import secrets
import uuid
from datetime import datetime, timezone, timedelta
from decimal import Decimal, ROUND_HALF_UP
from .db import *
from .validation import *
from .photos import save_photo, remove_unused_photo
from .dish_images import dish_photo, photo_source

IST = timezone(timedelta(hours=5,minutes=30))
CLOSED = ("delivered","cancelled","rejected")
DOCS = ("aadhaar","licence","rc","bank","photo")
DEFAULT_PROFILE = dict(name="",cuisines="",desc="",two=200,cover="",logo="",owner="",phone="",email="",street="",area="",city="",pin="",opens="09:00",closes="22:00",eta=30,fee=35,min=0,banner="",veg=False,fssaiNumber="")
DEFAULT_RIDER = dict(name="",phone="",vehicle="Bike",plate="",city="",bank="",ifsc="",emg="",emgp="")
DEFAULT_PREFERENCES = dict(favourites=[],favouriteDishes=[],addresses=[],addressId="",wallet=0,member=False,notifications=[])
DEFAULT_ORDER_START=7000


def same(a,b):
    def canon(x):
        s=str(x or "").strip().casefold()
        return "delhi ncr" if s in ("delhi","new delhi","delhi ncr") else s
    return canon(a)==canon(b)


def profile(data, old=None):
    data=obj(data)
    p={**DEFAULT_PROFILE,**(old or {})}
    for k in DEFAULT_PROFILE:
        if k not in data: continue
        if k in ("two","fee","min"): p[k]=rupees(money(data[k],100000))
        elif k=="eta": p[k]=integer(data[k],5,240)
        elif k=="veg": p[k]=flag(data[k])
        elif k in ("cover","logo"): p[k]=image(data[k])
        else: p[k]=text(data[k],2000 if k=="desc" else 300,k in ("name","city","area","street"))
    if "coordinates" in data: p["coordinates"]=coords(data["coordinates"])
    for k in ("name","city","area","street"):
        text(p[k],300,True)
    for k in ("opens","closes"):
        if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d",p[k]): fail("Invalid opening hours")
    if p["pin"] and not re.fullmatch(r"\d{6}",p["pin"]): fail("Enter a 6-digit PIN code")
    return p


def create_restaurant(db,user,name):
    p={**DEFAULT_PROFILE,"name":text(name,120,True),"owner":user["name"],"email":user["email"]}
    rid=insert(db,"INSERT INTO restaurants(public_id,owner_id,profile,commission) VALUES(?,?,?,?)",(uuid.uuid4().hex,user["id"],dump(p),settings(db)["comm"]))
    audit(db,user["id"],f"Restaurant #{rid} registered")
    return rid


def restaurant(db,rid,owner=None,public=False):
    row=one(db,"SELECT * FROM restaurants WHERE "+("public_id" if public else "id")+"=?",(rid,))
    if not row or owner is not None and row["owner_id"]!=owner: fail("Restaurant not found",404)
    return row


def own_restaurant(db,user,selected=None):
    if selected is not None: return restaurant(db,identifier(selected),user["id"])
    r=one(db,"SELECT * FROM restaurants WHERE owner_id=? ORDER BY id",(user["id"],))
    if not r: fail("Register your restaurant first",404)
    return r


def dish_data(data):
    d=obj(data)
    result=dict(n=text(d.get("n"),150,True),price=rupees(money(d.get("price"),100000)),prep=integer(d.get("prep",15),1,240),
                sec=text(d.get("sec",""),100),veg=flag(d.get("veg",False)),best=flag(d.get("best",False)),on=flag(d.get("on",True)),
                desc=text(d.get("desc",""),1500),img=image(d.get("img","")),from_=text(d.get("from",""),5),to=text(d.get("to",""),5),
                variants=text(d.get("variants",""),4000),addons=text(d.get("addons",""),4000),until=text(d.get("until",""),100))
    result["from"]=result.pop("from_")
    option_rows(result["variants"]); option_rows(result["addons"])
    for field,maximum in (("protein",200),("kcal",5000)):
        if d.get(field) is not None: result[field]=number(d[field],0,maximum)
    if d.get("diet")=="egg" and not result["veg"]: result["diet"]="egg"
    return result


def dish_row(db,r,rid):
    d=one(db,"SELECT * FROM dishes WHERE id=? AND restaurant_id=? AND deleted=0",(rid,r["id"]))
    if not d: fail("Dish not found",404)
    return d


def save_dish(db,r,data,existing=None):
    d=dish_data(data)
    if load(r["profile"])["veg"] and not d["veg"]: fail("A pure vegetarian kitchen cannot publish non-vegetarian dishes")
    previous=load(existing["data"]).get("img","") if existing else ""
    d["img"]=save_photo(db,r["id"],d["img"])
    if existing:
        db.execute("UPDATE dishes SET data=? WHERE id=?",(dump(d),existing["id"]))
        key=existing["id"]
    else:
        key=insert(db,"INSERT INTO dishes(public_id,restaurant_id,data) VALUES(?,?,?)",(uuid.uuid4().hex,r["id"],dump(d)))
    sec=load(one(db,"SELECT sections FROM restaurants WHERE id=?",(r["id"],))["sections"])
    if d["sec"] and d["sec"] not in sec:
        db.execute("UPDATE restaurants SET sections=? WHERE id=?",(dump(sec+[d["sec"]]),r["id"]))
    if previous != d["img"]: remove_unused_photo(db,r["id"],previous)
    return key


def public_dish(row):
    d=load(row["data"])
    return dict(id=row["public_id"],name=d["n"],desc=d.get("desc",""),price=d["price"],diet="veg" if d["veg"] else d.get("diet","nonveg"),
                section=d.get("sec") or "Menu",**dish_photo(d),bestseller=d.get("best",False),protein=d.get("protein"),
                kcal=d.get("kcal"),variants=option_rows(d.get("variants","")) or None,addons=option_rows(d.get("addons","")) or None)


def available_dish(d):
    if not d.get("on"): return False
    start,end=d.get("from"),d.get("to")
    if start and end:
        tm=datetime.now(IST).strftime("%H:%M")
        if not (start<=tm<=end if start<=end else tm>=start or tm<=end): return False
    return True


def open_restaurant(r):
    p=load(r["profile"])
    # Opening hours are descriptive; explicit acceptance, admin approval and day off govern ordering.
    return r["status"]=="approved" and bool(r["accepting"]) and r["day_off"]!=datetime.now(IST).date().isoformat()


def restaurant_public_batch(db, restaurants):
    """Constant number of SQL statements per batch, not four per restaurant."""
    from collections import defaultdict
    if not restaurants:return []
    ids=[r["id"] for r in restaurants]
    menus=defaultdict(list); reviews=defaultdict(list); offers=defaultdict(list)
    for d in rows(db,"""SELECT d.* FROM dishes d LEFT JOIN dish_inventory i ON i.dish_id=d.id
        WHERE d.restaurant_id=ANY(?) AND d.deleted=0 AND (i.quantity IS NULL OR i.quantity>0)
        ORDER BY d.restaurant_id,d.id""",(ids,)):
        if available_dish(load(d["data"])):menus[d["restaurant_id"]].append(public_dish(d))
    ratings={r["restaurant_id"]:r for r in rows(db,"""SELECT o.restaurant_id,AVG(a.food) v,COUNT(*) n
        FROM ratings a JOIN orders o ON o.id=a.order_id WHERE o.restaurant_id=ANY(?) GROUP BY o.restaurant_id""",(ids,))}
    for x in rows(db,"""SELECT * FROM (SELECT o.restaurant_id,a.food,a.text,u.name,o.delivered_at,
        row_number() OVER (PARTITION BY o.restaurant_id ORDER BY o.id DESC) rn
        FROM ratings a JOIN orders o ON o.id=a.order_id JOIN users u ON u.id=o.customer_id
        WHERE o.restaurant_id=ANY(?)) ranked WHERE rn<=12 ORDER BY restaurant_id,rn""",(ids,)):
        reviews[x["restaurant_id"]].append(dict(name=x["name"].split()[0]+"." if x["name"].strip() else "Customer",
            stars=x["food"],text=x["text"],when=datetime.fromtimestamp(x["delivered_at"]/1000,IST).strftime("%d %b %Y")))
    for x in rows(db,"SELECT restaurant_id,data FROM restaurant_resources WHERE restaurant_id=ANY(?) AND kind='offer' ORDER BY id",(ids,)):
        offers[x["restaurant_id"]].append(load(x["data"]))
    radius=settings(db)["radius"]; result=[]
    for r in restaurants:
        rid=r["id"];p={**DEFAULT_PROFILE,**load(r["profile"])}; menu=menus[rid]
        rating=ratings.get(rid,{"v":0,"n":0})
        offer=next((f'{o["pct"]}% off above ₹{o["min"]}' for o in offers[rid] if o.get("on")),p.get("banner") or None)
        # Keep real restaurant media ahead of illustrative food; never use a
        # missing-photo cloche when the restaurant has a logo or another photo.
        cover_url=p.get("cover") or ""
        if cover_url:
            cover={"img":cover_url,"imageSource":photo_source(cover_url)}
        else:
            cover=next(({"img":d["img"],"imageSource":d["imageSource"]} for d in menu if d["imageSource"]=="restaurant"),None)
            if cover is None:
                cover=next(({"img":d["img"],"imageSource":d["imageSource"]} for d in menu if d["imageSource"]=="illustrative"),None)
            if cover is None:
                logo=p.get("logo") or ""
                cover={"img":logo,"imageSource":photo_source(logo)} if logo else next(({"img":d["img"],"imageSource":d["imageSource"]} for d in menu if d["img"]),{"img":"","imageSource":None})
        result.append(dict(id=r["public_id"],name=p["name"],city=p["city"],area=p["area"],cuisines=[x.strip() for x in p["cuisines"].split(",") if x.strip()],
            rating=round(rating["v"] or 0,1),ratingCount=str(rating["n"]),costForTwo=p["two"],eta=p["eta"],distanceKm=0,
            coordinates=p.get("coordinates"),img=cover["img"],imageSource=cover["imageSource"],logo=p.get("logo",""),offer=offer,pureVeg=p["veg"],hasEgg=any(d["diet"]=="egg" for d in menu),
            highProtein=any((d["protein"] or 0)>=20 for d in menu),menu=menu,accepting=open_restaurant(r),deliveryFee=p["fee"],
            minimumOrder=p["min"],radius=radius,reviews=reviews[rid]))
    return result

def restaurant_public(db,r,include_closed=False):
    return restaurant_public_batch(db,[r])[0]

def catalogue(db,include_closed=False):
    # Read-only shared public data; never cache within a write transaction or cache private snapshots.
    from . import cache
    params=[include_closed,datetime.now(IST).date().isoformat()]
    epoch=cache.generation() if not db.write else None
    if not db.write:
        cached=cache.get("legacy-catalogue",params,epoch)
        if cached is not None:return cached
    result=restaurant_public_batch(db,[r for r in rows(db,"SELECT * FROM restaurants WHERE status='approved' ORDER BY id")
                                       if include_closed or open_restaurant(r)])
    if not db.write:cache.put("legacy-catalogue",params,result,epoch)
    return result


def distance(a,b):
    x,y=math.radians(a["lat"]),math.radians(b["lat"])
    h=math.sin((x-y)/2)**2+math.cos(x)*math.cos(y)*math.sin(math.radians(a["lng"]-b["lng"])/2)**2
    return round(6371*2*math.asin(min(1,math.sqrt(h))),2)


def zone_rules(db,p,addr):
    """Exact city+locality rule, no fuzzy or cross-city matches."""
    city=db.execute("SELECT swad_city(?) city",(p["city"],)).fetchone()["city"]
    return rows(db,"SELECT * FROM delivery_zones WHERE city_key=? AND area_key=ANY(?)",
        (city,[str(a or "").strip().casefold() for a in (p.get("area"),addr.get("area"))]))


def serviceable(db,r,addr):
    p=load(r["profile"]); s=settings(db)
    if not open_restaurant(r) or not same(p["city"],addr.get("city")): fail("Restaurant cannot serve this address",409)
    if s["zones"].get(p["area"]) is False or s["zones"].get(addr.get("area")) is False: fail("Delivery area is closed",409)
    zones=zone_rules(db,p,addr)
    if any(not z["enabled"] for z in zones): fail("Delivery zone is closed",409)
    radius=min([s["radius"],*(float(z["radius_km"]) for z in zones)])
    if p.get("coordinates") and addr.get("coordinates"):
        km=distance(p["coordinates"],addr["coordinates"])
        if km>radius: fail("Address is outside the delivery radius",409)
        return km
    if same(p["area"],addr.get("area")) and addr.get("area"): return None
    fail("Select a mapped address or the kitchen's own locality",409)


def address_data(a):
    a=obj(a)
    R=dict(id=str(uuid.uuid4()),label=choice(a.get("label"),("Home","Work","Other")),line=text(a.get("line"),300,True),
           city=text(a.get("city"),100,True),area=text(a.get("area"),100,True),state=text(a.get("state",""),100),pin=text(a.get("pin",""),6))
    if R["pin"] and not re.fullmatch(r"\d{6}",R["pin"]): fail("Invalid PIN code")
    if a.get("coordinates") is not None: R["coordinates"]=coords(a["coordinates"]);R["coordinateSource"]=choice(a.get("coordinateSource","manual"),("locality","gps","google","manual"))
    return R


def owned_address(db,uid,aid):
    a=one(db,"SELECT data FROM addresses WHERE id=? AND customer_id=?",(text(aid,100),uid))
    if not a: fail("Select a saved delivery address",409)
    return load(a["data"])


def order_by_id(db,oid,user,role,r=None):
    o=one(db,"SELECT * FROM orders WHERE id=?",(identifier(oid),))
    if not o or (role=="customer" and o["customer_id"]!=user["id"]) or (role=="partner" and o["restaurant_id"]!=r["id"]) or (role=="rider" and o["rider_id"]!=user["id"]):
        fail("Order not found",404)
    return o


def quote_dishes(db,r,raw_lines):
    """Validate and price all lines using current menu and stock."""
    lines=[]; items=0; quantities={}
    for item in array(raw_lines,100):
        item=obj(item)
        row=one(db,"SELECT * FROM dishes WHERE public_id=? AND restaurant_id=? AND deleted=0",(text(item.get("dishId"),100,True),r["id"]))
        if not row or not available_dish(load(row["data"])): fail("A selected dish is unavailable. Review your cart.",409)
        d=public_dish(row); qty=integer(item.get("qty"),1,99)
        quantities[row["id"]]=quantities.get(row["id"],0)+qty
        stock=one(db,"SELECT quantity FROM dish_inventory WHERE dish_id=?",(row["id"],))
        if stock and quantities[row["id"]]>stock["quantity"]:fail("Insufficient quantity for "+d["name"],409)
        options=[text(v,100,True) for v in array(item.get("options",[]),31)]
        if len(set(options))!=len(options): fail("Duplicate menu option")
        base=money(d["price"]); variants=dict(d["variants"] or []); addons=dict(d["addons"] or [])
        selected=[x for x in options if x in variants]
        if variants and len(selected)!=1: fail("Select one dish size")
        if selected: base=money(variants[selected[0]])
        for option in options:
            if option in selected: continue
            if option not in addons: fail("Menu options have changed",409)
            base+=money(addons[option])
        items+=base*qty
        lines.append(dict(key="|".join([d["id"],*options]),dishId=d["id"],name=d["name"],diet=d["diet"],qty=qty,unit=rupees(base),options=options))
    if not lines: fail("Cart is empty")
    return lines,items


def price_quote(db,user,data):
    data=obj(data)
    r=restaurant(db,text(data.get("restaurant_id"),100,True),public=True)
    if not open_restaurant(r): fail("This restaurant is not accepting orders",409)
    addr=owned_address(db,user["id"],data.get("address_id"))
    km=serviceable(db,r,addr)
    lines,items=quote_dishes(db,r,data.get("lines"))
    p=load(r["profile"]); st=settings(db)
    if items<max(money(p["min"]),money(st["minOrder"]),*(z["minimum_paise"] for z in zone_rules(db,p,addr))): fail("Restaurant minimum order has not been met",409)
    tip=money(data.get("tip",0),5000)
    donate=flag(data.get("donate",False))
    if donate:fail("Donation collection is not configured",409)
    code=text(data.get("coupon") or "",30).upper()
    discount=0; coupon_free=False
    first=not one(db,"SELECT id FROM orders WHERE customer_id=? AND status NOT IN ('cancelled','rejected')",(user["id"],))
    if code=="SWAD50":
        if not first or items<19900: fail("SWAD50 is not eligible",409)
        discount=min(10000,items//2)
    elif code=="FEAST60":
        if items<39900: fail("FEAST60 requires ₹399",409)
        discount=6000
    elif code:
        c=one(db,"SELECT * FROM platform_coupons WHERE code=? AND enabled=1",(code,))
        today=datetime.now(IST).date().isoformat()
        if not c or not c["starts"]<=today<=c["ends"] or items<c["minimum"]:fail("Coupon unavailable or minimum order not met",409)
        count=one(db,"SELECT COUNT(*) n FROM coupon_redemptions cr JOIN orders o ON o.id=cr.order_id WHERE cr.code=? AND o.status NOT IN ('cancelled','rejected')",(code,))["n"]
        if count>=c["redemption_limit"] or c["audience"]=="New customers" and not first or c["audience"]=="Returning customers" and first:fail("Coupon eligibility or redemption limit not met",409)
        if c["kind"]=="Percentage":discount=min(items,int((Decimal(items)*Decimal(str(c["value"]))/100).quantize(Decimal("1"),rounding=ROUND_HALF_UP)))
        elif c["kind"]=="Fixed rupee amount":discount=min(items,money(c["value"]))
        elif c["kind"]=="Free delivery":coupon_free=True
        else:fail("Coupon configuration invalid",409)
    else:
        for o in rows(db,"SELECT data FROM restaurant_resources WHERE restaurant_id=? AND kind='offer'",(r["id"],)):
            offer=load(o["data"])
            if offer["on"] and items>=money(offer["min"]):
                discount=max(discount,int((Decimal(items)*Decimal(str(offer["pct"]))/100).quantize(Decimal("1"),rounding=ROUND_HALF_UP)))
    waived=items>=29900 or coupon_free; delivery=money(p["fee"]); platform=money(st["fee"]); packaging=2000
    gst=int((Decimal(items)*Decimal("0.05")).quantize(Decimal("1"),rounding=ROUND_HALF_UP))
    donation=300 if donate else 0
    total=items+(0 if waived else delivery)+platform+packaging+gst-discount+tip+donation
    bill=dict(items=rupees(items),delivery=rupees(delivery),deliveryWaived=waived,platform=rupees(platform),packaging=rupees(packaging),gst=rupees(gst),discount=rupees(discount),tip=rupees(tip),donation=rupees(donation),total=rupees(total))
    return r,addr,lines,bill,km


def handover_key():
    raw=os.environ.get("SWAD_HANDOVER_SECRET")
    if raw:
        if len(raw)<32: raise RuntimeError("SWAD_HANDOVER_SECRET must have at least 32 characters")
        return raw.encode()
    from . import db as storage
    path=Path(os.environ.get("SWAD_HANDOVER_KEY_FILE", str(storage.BACKEND_DIR / "data" / "swadconnect.handover.key")))
    path.parent.mkdir(parents=True,exist_ok=True)
    try:
        key=path.read_bytes()
        if len(key)<32:raise RuntimeError("Invalid handover key file; restore the matching key or set SWAD_HANDOVER_SECRET")
        return key
    except FileNotFoundError:
        key=secrets.token_bytes(32)
        try:
            with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),"wb") as f:f.write(key)
            return key
        except FileExistsError:
            for _ in range(20):
                key=path.read_bytes()
                if len(key)>=32:return key
                time.sleep(.05)
            raise RuntimeError("Handover key file is incomplete")


def code_for(nonce):
    return f'{int.from_bytes(hmac.new(handover_key(),nonce.encode(),hashlib.sha256).digest()[:4],"big")%10000:04d}'


def event(db,o,status,user,extra=""):
    db.execute("UPDATE orders SET status=? WHERE id=?",(status,o["id"]))
    db.execute("INSERT INTO order_events(order_id,status,at,actor_id) VALUES(?,?,?,?)",(o["id"],status,now(),user["id"]))
    notify(db,o["customer_id"],f"Order #{o['id']}",f"Status: {status}. {extra}".strip(),preference=("notifications","orders"))
    if status=="delivered" and o["status"]!="delivered":
        from .phase3 import record_delivery_rewards
        record_delivery_rewards(db,o)
    if status in CLOSED:
        db.execute("DELETE FROM rider_locations WHERE order_id=?",(o["id"],))
    if status in ("cancelled","rejected") and o["status"]=="placed":
        # Before kitchen acceptance reserved stock returns; after preparation begins stock is adjusted manually.
        for reserved in rows(db,"SELECT * FROM stock_reservations WHERE order_id=? AND released=0",(o["id"],)):
            db.execute("UPDATE dish_inventory SET quantity=quantity+?,updated_at=? WHERE dish_id=?",(reserved["quantity"],now(),reserved["dish_id"]))
            db.execute("UPDATE stock_reservations SET released=1 WHERE order_id=? AND dish_id=?",(o["id"],reserved["dish_id"]))
    if status in ("cancelled","rejected"):
        db.execute("UPDATE payment_intents SET status='refund_required',detail='Order cancelled or rejected; full refund requires admin review',updated_at=? WHERE order_id=? AND status='completed'",(now(),o["id"]))
    audit(db,user["id"],f"Order #{o['id']}: {status}")


def place(db,user,data,captured_intent=None):
    idem=text(data.get("idempotency"),100,True)
    existing=one(db,"SELECT * FROM orders WHERE customer_id=? AND idempotency=?",(user["id"],idem))
    if existing:
        if captured_intent:fail("Checkout already has an order; payment requires review",409)
        return existing["id"]
    if captured_intent:
        payment=one(db,"SELECT * FROM payment_intents WHERE id=? AND customer_id=? AND idempotency=? AND status='captured_review'",(captured_intent,user["id"],idem))
        if not payment or not payment["gateway_payment_id"]:fail("Verified captured payment required",409)
    else:
        if data.get("payment")!="cod":fail("Use the secure online checkout endpoint for online payment",409)
        if one(db,"SELECT 1 FROM payment_intents WHERE customer_id=? AND idempotency=?",(user["id"],idem)):fail("This checkout has an online payment attempt",409)
    if data.get("scheduledFor"): fail("Scheduled delivery is not enabled in connected mode",409)
    r,addr,lines,bill,km=price_quote(db,user,data)
    # A stale quote cannot silently charge a changed price.
    if data.get("expected_total") is None or money(data["expected_total"])!=money(bill["total"]): fail("The price changed. Refresh the quote before ordering.",409)
    if captured_intent and payment["amount"]!=money(bill["total"]):fail("Payment amount changed",409)
    note=text(data.get("note",""),500); instructions=[text(x,100) for x in array(data.get("instructions",[]),10)]
    nonce=secrets.token_hex(32); code=code_for(nonce)
    p=load(r["profile"])
    pay_settings=settings(db)
    d=0 if km is None else max(0,round((km-2)*pay_settings["perkm"],2))
    peak=pay_settings["peak"] if pay_settings["peakFrom"]<=datetime.now(IST).strftime("%H:%M")<=pay_settings["peakTo"] else 0
    pay=dict(b=pay_settings["base"],d=d,p=peak,tip=bill["tip"],t=round(pay_settings["base"]+d+peak+bill["tip"],2))
    payload=dict(restaurantId=r["public_id"],restaurantName=p["name"],restaurantArea=p["area"],restaurantStreet=p["street"],restaurantCity=p["city"],restaurantCoordinates=p.get("coordinates"),
                 customerName=user["name"],address=addr,lines=lines,bill=bill,payment="online" if captured_intent else "cod",instructions=instructions,note=note,km=km, riderPay=pay,commission=r["commission"],commissionGst=pay_settings["gst"],merchantDiscount=bill["discount"] if not data.get("coupon") else 0)
    st="accepted" if r["auto_accept"] else "placed"
    # PostgreSQL identity sequence generates unique IDs without a table-wide MAX query.
    oid=insert(db,"""INSERT INTO orders(customer_id,restaurant_id,status,created_at,accepted_at,prep_minutes,payload,code_digest,code_secret,idempotency)
               VALUES(?,?,?,?,?,?,?,?,?,?)""",(user["id"],r["id"],st,now(),now() if st=="accepted" else 0,p["eta"] if st=="accepted" else 0,dump(payload),hashlib.sha256((nonce+code).encode()).hexdigest(),nonce,idem))
    from .partner_ops import snapshot_order_policy
    snapshot_order_policy(db,r["id"],oid,now(),st=="placed")
    for line in lines:
        row=one(db,"SELECT id FROM dishes WHERE public_id=?",(line["dishId"],))
        stock=one(db,"SELECT * FROM dish_inventory WHERE dish_id=?",(row["id"],))
        if stock:
            if not db.execute("UPDATE dish_inventory SET quantity=quantity-?,updated_at=? WHERE dish_id=? AND quantity>=?",(line["qty"],now(),row["id"],line["qty"])).rowcount:fail("Stock changed",409)
            db.execute("INSERT INTO stock_reservations(order_id,dish_id,quantity) VALUES(?,?,?) ON CONFLICT(order_id,dish_id) DO UPDATE SET quantity=stock_reservations.quantity+excluded.quantity",(oid,row["id"],line["qty"]))
            if stock["quantity"]>stock["threshold"]>=stock["quantity"]-line["qty"]:
                notify(db,r["owner_id"],"Low menu stock",line["name"]+" is at or below its stock threshold.",preference=("alerts","stock"),scope=r["id"])
    coupon=text(data.get("coupon") or "",30).upper()
    if coupon and one(db,"SELECT code FROM platform_coupons WHERE code=?",(coupon,)):
        db.execute("INSERT INTO coupon_redemptions VALUES(?,?)",(oid,coupon))
    o=one(db,"SELECT * FROM orders WHERE id=?",(oid,));event(db,o,st,user)
    notify(db,r["owner_id"],"New order",f"Order #{oid} received",preference=("alerts","orders"),scope=r["id"])
    return oid


_MISSING=object()

def customer_order(db,o,rider=_MISSING,rate=_MISSING):
    p=load(o["payload"]); a=p["address"]
    if rider is _MISSING:rider=one(db,"SELECT u.name,r.profile FROM users u JOIN rider_profiles r ON r.user_id=u.id WHERE u.id=?",(o["rider_id"],)) if o["rider_id"] else None
    if rate is _MISSING:rate=one(db,"SELECT food,rider,text FROM ratings WHERE order_id=?",(o["id"],))
    state=o["status"]; rs=o["rider_stage"]
    stage="delivered" if state=="delivered" else "arriving" if rs=="atCust" else "picked" if state=="picked" else "placed" if state=="placed" else "assigned" if rs in ("toRest","atRest") else "preparing"
    return dict(id=o["id"],restaurantId=p["restaurantId"],restaurantName=p["restaurantName"],lines=p["lines"],bill=p["bill"],payment=p["payment"],
        address=f'{a["label"]}: {a["line"]}, {a["area"]}, {a["city"]}',instructions=p["instructions"],note=p["note"],placedAt=o["created_at"],
        handoverCode="" if state in CLOSED else code_for(o["code_secret"]),rider=dict(name=rider["name"] if rider else "Not assigned",vehicle=load(rider["profile"])["vehicle"] if rider else "",rating=0),
        cancelled=state in ("cancelled","rejected"),rating=dict(rate) if rate else None,serverStage=stage,serverStatus=state,canCancel=state=="placed",etaMinutes=o["prep_minutes"] or None)


def customer_orders_batch(db,orders):
    if not orders:return []
    ids=[o["id"] for o in orders]
    rider_ids=list({o["rider_id"] for o in orders if o["rider_id"] is not None})
    riders={r["id"]:r for r in rows(db,"SELECT u.id,u.name,r.profile FROM users u JOIN rider_profiles r ON r.user_id=u.id WHERE u.id=ANY(?)",(rider_ids,))} if rider_ids else {}
    rates={r["order_id"]:{"food":r["food"],"rider":r["rider"],"text":r["text"]} for r in rows(db,"SELECT order_id,food,rider,text FROM ratings WHERE order_id=ANY(?)",(ids,))}
    return [customer_order(db,o,riders.get(o["rider_id"]),rates.get(o["id"])) for o in orders]


def settlement_for(o):
    p=load(o["payload"])
    gross=money(p["bill"]["items"])-money(p.get("merchantDiscount",0))
    commission=int((Decimal(gross)*Decimal(str(p["commission"]))/100).quantize(Decimal("1"),rounding=ROUND_HALF_UP))
    gst=int((Decimal(commission)*Decimal(str(p["commissionGst"]))/100).quantize(Decimal("1"),rounding=ROUND_HALF_UP))
    return dict(gross=rupees(gross),commission=rupees(commission),gst=rupees(gst),net=rupees(gross-commission-gst))


def payout_rows(db):
    result=[]
    for o in rows(db,"SELECT o.*,u.name AS rider_name FROM orders o LEFT JOIN users u ON u.id=o.rider_id WHERE o.status='delivered' ORDER BY o.id DESC"):
        p=load(o["payload"]); settled=settlement_for(o)
        result.append(dict(key=f'r:{o["id"]}',name=p["restaurantName"]+f' · #{o["id"]}',type="Restaurant",count=1,**settled))
        result.append(dict(key=f'd:{o["id"]}',name=(o["rider_name"] or "Rider")+f' · #{o["id"]}',type="Rider",count=1,gross=p["riderPay"]["t"],commission=0,gst=0,net=p["riderPay"]["t"]))
    return result


def partner_order(o, db=None,paid=None):
    p=load(o["payload"])
    return dict(id=o["id"],acceptDeadline=o["accept_deadline"],pickupRequired=o["pickup_required"],pickupConfirmed=bool(o["pickup_confirmed_at"] and o["pickup_confirmed_rider"]==o["rider_id"]),cust=p["customerName"],items=", ".join(f'{l["qty"]} × {l["name"]}'+(" ("+", ".join(l["options"])+")" if l["options"] else "") for l in p["lines"]),
        sub=p["bill"]["items"],st=o["status"],at=o["created_at"],acc=o["accepted_at"],eta=o["prep_minutes"],prep=max(1,round((o["ready_at"]-o["accepted_at"])/60000)) if o["ready_at"] and o["accepted_at"] else None,note=p["note"],why=o["reason"],settlement=settlement_for(o) if o["status"]=="delivered" else None,paid=bool(db and one(db,"SELECT 1 FROM settlements WHERE key=?",(f'r:{o["id"]}',))) if paid is None else paid)


def partner_orders_batch(db,orders):
    if not orders:return []
    keys=[f'r:{o["id"]}' for o in orders]
    paid={r["key"] for r in rows(db,"SELECT key FROM settlements WHERE key=ANY(?)",(keys,))}
    return [partner_order(o,paid=key in paid) for o,key in zip(orders,keys)]


def rider_order(o,uid,assigned=False,rejected=False):
    p=load(o["payload"]);a=p["address"]
    st="rejected" if rejected else "done" if o["status"]=="delivered" else "req" if o["rider_stage"] in ("","req") else o["rider_stage"]
    return dict(id=o["id"],codeRetryAt=o["code_retry_at"] if assigned and o["status"]=="picked" and o["code_retry_at"]>now() else None,kitchenReady=o["status"]=="ready",pickupRequired=o["pickup_required"],pickupConfirmed=bool(o["pickup_confirmed_at"] and o["pickup_confirmed_rider"]==o["rider_id"]),st=st,rest=p["restaurantName"],ra=f'{p["restaurantStreet"]}, {p["restaurantArea"]}, {p["restaurantCity"]}',cust=p["customerName"] if assigned else "Customer",ca=f'{a["line"]}, {a["area"]}, {a["city"]}' if assigned else f'{a["area"]}, {a["city"]}',pk=0,dr=p["km"] or 0,
        pay=p["riderPay"],cod=p["payment"]=="cod",amt=p["bill"]["total"] if p["payment"]=="cod" else 0,at=o["delivered_at"] or o["created_at"])


def admin_order(db,o,events=None):
    p=load(o["payload"])
    return dict(id=o["id"],pickupConfirmed=bool(o["pickup_confirmed_at"] and o["rider_id"] and o["pickup_confirmed_rider"]==o["rider_id"]),riderStage=o["rider_stage"],cust=p["customerName"],rest=o["restaurant_id"],rider=o["rider_id"],st=o["status"],sub=p["bill"]["items"],fee=0 if p["bill"]["deliveryWaived"] else p["bill"]["delivery"],total=p["bill"]["total"],pay=p["payment"],at=o["created_at"],
       ev=events if events is not None else [[x["status"],x["at"]] for x in rows(db,"SELECT status,at FROM order_events WHERE order_id=? ORDER BY id DESC",(o["id"],))])


def admin_orders_batch(db,orders):
    from collections import defaultdict
    if not orders:return []
    events=defaultdict(list)
    for x in rows(db,"SELECT order_id,status,at FROM order_events WHERE order_id=ANY(?) ORDER BY order_id,id DESC",([o["id"] for o in orders],)):
        events[x["order_id"]].append([x["status"],x["at"]])
    return [admin_order(db,o,events[o["id"]]) for o in orders]


def tickets_for(db,uid,rid=None):
    clause="user_id=? AND restaurant_id=?" if rid else "user_id=?"
    res=rows(db,"SELECT * FROM tickets WHERE "+clause+" ORDER BY id DESC",(uid,rid) if rid else (uid,))
    return [dict(id=t["id"],s=t["subject"],m=t["message"],at=t["at"],status=t["status"],reply=t["reply"]) for t in res]


def snapshot(db,u,role,selected=None):
    uid=u["id"]
    if role=="partner":
        r=own_restaurant(db,u,selected)
        rid=r["id"]
        ds=[]
        for x in rows(db,"SELECT d.*,i.quantity,i.threshold FROM dishes d LEFT JOIN dish_inventory i ON i.dish_id=d.id WHERE d.restaurant_id=? AND d.deleted=0 ORDER BY d.id",(rid,)):
            raw=load(x["data"]); display=dish_photo(raw)
            ds.append({**raw,"id":x["id"],"stock":x["quantity"],
                       "lowStock":x["quantity"] is not None and x["quantity"]<=x["threshold"],
                       "displayImg":display["img"],"imageSource":display["imageSource"]})
        resources={k:[dict(**load(x["data"]),id=x["id"]) for x in rows(db,"SELECT * FROM restaurant_resources WHERE restaurant_id=? AND kind=? ORDER BY id",(rid,k))] for k in ("offer","ad","staff")}
        reviews=[dict(r=v["food"],t=v["text"],cust=v["name"],oid=v["order_id"],reply=v["reply"]) for v in rows(db,"SELECT a.*,u.name FROM ratings a JOIN orders o ON o.id=a.order_id JOIN users u ON u.id=o.customer_id WHERE o.restaurant_id=?",(rid,))]
        return dict(restaurantId=rid,restaurants=[dict(id=x["id"],name=load(x["profile"])["name"],status=x["status"]) for x in rows(db,"SELECT * FROM restaurants WHERE owner_id=? ORDER BY id",(uid,))],
            approved=r["status"]=="approved",approvalStatus=r["status"],accepting=bool(r["accepting"]),reopen=r["reopen"],auto=bool(r["auto_accept"]),commission=r["commission"],p=load(r["profile"]),
            sections=load(r["sections"]),dishes=ds,orders=partner_orders_batch(db,rows(db,"SELECT * FROM orders WHERE restaurant_id=? ORDER BY id",(rid,))),
            reviews=reviews,offers=resources["offer"],ads=resources["ad"],staff=resources["staff"],tickets=tickets_for(db,uid,rid),leave=r["day_off"],signedOut=False)
    if role=="customer":
        fav=rows(db,"SELECT f.dish_id,r.public_id FROM favourites f JOIN restaurants r ON r.id=f.restaurant_id WHERE f.customer_id=?",(uid,))
        addr=[load(a["data"]) for a in rows(db,"SELECT data FROM addresses WHERE customer_id=? ORDER BY added_seq",(uid,))]
        pref=load(one(db,"SELECT preferences FROM customer_profiles WHERE user_id=?",(uid,))["preferences"])
        return dict(name=u["name"],phone=u["email"],addresses=addr,favourites=[f["public_id"] for f in fav if not f["dish_id"]],favouriteDishes=[f'{f["public_id"]}:{f["dish_id"]}' for f in fav if f["dish_id"]],
            orders=customer_orders_batch(db,rows(db,"SELECT * FROM orders WHERE customer_id=? ORDER BY id DESC",(uid,))),wallet=0,member=False,
            notifications=[dict(id=n["id"],title=n["title"],body=n["body"],at=n["at"],read=bool(n["read"])) for n in rows(db,"SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100",(uid,))],
            catalogue=catalogue(db,True),addressId=pref.get("addressId",""),tickets=tickets_for(db,uid),signedOut=False)
    if role=="rider":
        r=one(db,"SELECT * FROM rider_profiles WHERE user_id=?",(uid,)); p=load(r["profile"])
        deliveries=[]
        for o in rows(db,"SELECT * FROM orders WHERE rider_id=? ORDER BY id",(uid,)):
            if o["status"] not in ("rejected","cancelled"):
                deliveries.append(rider_order(o,uid,True))
        for o in rows(db,"SELECT o.* FROM orders o JOIN delivery_rejections d ON d.order_id=o.id WHERE d.rider_id=? AND (o.rider_id IS NULL OR o.rider_id<>?)",(uid,uid)):
            deliveries.append(rider_order(o,uid,False,True))
        if r["online"] and r["kyc"]=="verified" and not any(x["st"] in ("toRest","atRest","picked","atCust") for x in deliveries):
            for o in rows(db,"""SELECT o.* FROM orders o WHERE o.status IN ('accepted','ready') AND o.rider_id IS NULL
                 AND swad_city(o.payload::jsonb->>'restaurantCity')=swad_city(?)
                 AND NOT EXISTS (SELECT 1 FROM delivery_rejections d WHERE d.order_id=o.id AND d.rider_id=?) ORDER BY o.id LIMIT 50""",(p["city"],uid)):
                if same(p["city"],load(o["payload"])["restaurantCity"]):deliveries.append(rider_order(o,uid))
        return dict(kycStatus=r["kyc"],online=bool(r["online"]),since=r["since"],mins=r["mins"],shift=r["shift"],p=p,docs=load(r["docs"]),orders=deliveries,cash=rupees(r["cash"]),rej=r["rejected"],tickets=tickets_for(db,uid),signedOut=False)
    rests=[]
    for r in rows(db,"""SELECT r.*,a.v FROM restaurants r LEFT JOIN
        (SELECT o.restaurant_id,avg(a.food) v FROM ratings a JOIN orders o ON o.id=a.order_id GROUP BY o.restaurant_id) a
        ON a.restaurant_id=r.id ORDER BY r.id"""):
        p=load(r["profile"]); rate=r
        rests.append(dict(id=r["id"],n=p["name"],area=p["area"]+", "+p["city"],status=r["status"],comm=r["commission"],fssai=bool(r["docs_checked"]),licenseNumber=p.get("fssaiNumber",""),rating=f'{rate["v"]:.1f}' if rate["v"] else "New"))
    riders=[]
    for r in rows(db,"""SELECT r.*,u.name,coalesce(t.n,0) n FROM rider_profiles r JOIN users u ON u.id=r.user_id
        LEFT JOIN (SELECT rider_id,count(*) n FROM orders WHERE status='delivered' GROUP BY rider_id) t
        ON t.rider_id=r.user_id ORDER BY r.user_id"""):
        p=load(r["profile"]);n=r["n"]
        riders.append(dict(id=r["user_id"],n=r["name"],veh=p["vehicle"],kyc=r["kyc"],on=bool(r["online"]),cash=rupees(r["cash"]),docs="Verified by admin" if r["kyc"]=="verified" else "Review required",deliv=n))
    customers=[]
    for c in rows(db,"""SELECT u.id,u.name,u.blocked,coalesce(t.n,0) n,coalesce(t.spend,0) spend FROM users u
        LEFT JOIN (SELECT customer_id,count(*) n,sum((payload::jsonb#>>'{bill,total}')::numeric) FILTER (WHERE status='delivered') spend
        FROM orders GROUP BY customer_id) t ON t.customer_id=u.id WHERE u.role='customer' ORDER BY u.id"""):
        customers.append(dict(id=c["id"],n=c["name"],orders=c["n"],spend=float(round(c["spend"],2)),blocked=bool(c["blocked"])))
    ts=[dict(id=t["id"],who={"partner":"Restaurant","rider":"Rider","customer":"Customer"}.get(t["role"],"Customer"),name=t["name"],msg=t["subject"]+": "+t["message"],orderId=t["order_id"],restaurantId=t["restaurant_id"],st=t["status"],at=t["at"],reply=t["reply"]) for t in rows(db,"SELECT t.*,u.name,u.role FROM tickets t JOIN users u ON u.id=t.user_id ORDER BY t.id DESC")]
    platform=settings(db)
    for r in rows(db,"SELECT profile FROM restaurants"):
        area=load(r["profile"]).get("area")
        if area:platform["zones"].setdefault(area,True)
    return dict(rests=rests,riders=riders,custs=customers,orders=admin_orders_batch(db,rows(db,"SELECT * FROM orders ORDER BY id DESC")),tickets=ts,
        admins=[dict(id=x["id"],n=x["name"],r="Admin") for x in rows(db,"SELECT id,name FROM users WHERE role='admin' AND blocked=0")],set=platform,settlementRows=payout_rows(db),log=[dict(t=x["at"],a=x["action"]) for x in rows(db,"SELECT * FROM audit_log ORDER BY id DESC LIMIT 300")],paid={x["key"]:True for x in rows(db,"SELECT key FROM settlements")},signedOut=False)
