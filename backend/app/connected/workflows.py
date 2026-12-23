"""Role-scoped feature workflows. Saving a request is distinct from applying a business action."""
import json,re,math
from pathlib import Path
from datetime import datetime
from typing import Literal
from fastapi import APIRouter,Request,Depends,HTTPException
from fastapi.security import HTTPBearer
from pydantic import BaseModel,Field
from .domain import *
from .security import actor
from .actions import ticket
from .api import throttle

router=APIRouter(tags=["Feature workflows"])
auth=[Depends(HTTPBearer(auto_error=False))]
Role=Literal["customer","partner","rider","admin"]
CONTRACT=json.loads(Path(__file__).with_name("feature_contract.json").read_text())
DIRECT={
 ("customer","notifications"),("customer","diet"),("customer","payments"),("customer","location"),
 ("partner","inventory"),("partner","alerts"),("rider","alerts"),("admin","zones"),("admin","campaigns")
}
class Submission(BaseModel):
    values:dict[str,str]=Field(max_length=20)
    restaurant_id:int|None=None
    request_key:str|None=Field(default=None,min_length=8,max_length=100)
class Review(BaseModel):
    decision:Literal["reviewed","rejected"]
    note:str=Field(min_length=3,max_length=500)

def scope_for(db,u,selected):
    return own_restaurant(db,u,selected)["id"] if u["role"]=="partner" else None

def values_for(role,module,values):
    spec=CONTRACT.get(role,{}).get(module)
    if spec is None:fail("Feature not found",404)
    if set(values)!=set(spec):fail("Invalid feature fields")
    out={}
    for key,field in spec.items():
        kind=field["kind"];v=text(values[key],500 if kind=="noteField" else 160,field["required"])
        if kind=="checkField":
            if v not in ("true","false"):fail("Invalid checkbox value")
            out[key]=v=="true"
        elif kind=="numberField":
            try:num=float(v)
            except ValueError:fail("Enter a valid number")
            if not math.isfinite(num) or not field.get("min",0)<=num<=field.get("max",1000000):fail("Number outside the allowed range")
            out[key]=int(num) if num.is_integer() else num
        elif kind=="dateField":
            try:datetime.strptime(v,"%Y-%m-%d")
            except ValueError:fail("Invalid date")
            out[key]=v
        elif kind=="timeField":
            if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d",v):fail("Invalid time")
            out[key]=v
        else:
            if "options" in field and v not in field["options"]:fail("Choose an available option")
            out[key]=v
    return out

def order_ref(db,u,value,role,rid=None):
    m=re.fullmatch(r"#(\d+)",value)
    if not m:fail("Select an actual order")
    return order_by_id(db,int(m[1]),u,role,own_restaurant(db,u,rid) if role=="partner" else None)

def address_ref(db,u,value):
    # The current UI carries a label + ID. Resolve by ID, not the display label.
    aid=value.rsplit(" · ",1)[-1]
    return owned_address(db,u["id"],aid)

def dish_ref(db,u,rid,value):
    m=re.search(r"\(#(\d+)\)$",value)
    if not m:fail("Select an actual menu item")
    return dish_row(db,own_restaurant(db,u,rid),int(m[1]))

def store_pref(db,u,rid,module,values):
    db.execute("INSERT INTO feature_preferences VALUES(?,?,?,?,?) ON CONFLICT(user_id,scope,module) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at",
               (u["id"],str(rid or 0),module,dump(values),now()))

def result_for(db,u,role,module,rid,v):
    """Return applied only for an action whose effect is implemented now."""
    if role=="customer":
        if module in ("notifications","diet","payments"):
            if module=="payments" and v.get("remember"):fail("Saved payment methods are not enabled. Do not enter financial credentials.",409)
            store_pref(db,u,rid,module,v);return "applied","Preferences saved. Provider integrations remain independent."
        if module=="location":
            a=address_ref(db,u,v["address"])
            if v["pin"] and not re.fullmatch(r"\d{6}",v["pin"]):fail("Enter a valid six-digit PIN code")
            if a["area"]!=v["area"] or a.get("pin","")!=v["pin"]:
                a.pop("coordinates",None);a.pop("coordinateSource",None)
            a.update(label=v["label"],area=v["area"],pin=v["pin"])
            db.execute("UPDATE addresses SET data=? WHERE id=? AND customer_id=?",(dump(a),a["id"],u["id"]))
            return "applied","Saved address updated. Re-map the location if the locality changed."
        if module=="refunds":
            o=order_ref(db,u,v["order"],"customer")
            ticket(db,u,"Refund review for order #"+str(o["id"]),v["reason"]+"\n"+v["details"],o["id"])
            return "submitted","Refund support ticket created. No refund has been initiated."
        if module=="support-chat":
            ticket(db,u,"Support: "+v["topic"],v["message"] or v["channel"])
            return "submitted","Support ticket created. Live chat or call has not started."
        if module=="schedule":
            address_ref(db,u,v["address"])
            if datetime.fromisoformat(v["date"]+"T"+v["time"]).replace(tzinfo=IST)<=datetime.now(IST):fail("Choose a future delivery time")
        if module=="group":
            if v["people"]!=int(v["people"]) or datetime.fromisoformat(v["date"]+"T"+v["deadline"]).replace(tzinfo=IST)<=datetime.now(IST):fail("Choose a valid group size and future deadline")
        if module=="security" and not v["confirm"]:fail("Confirm the request first")
    if role=="partner":
        if module=="alerts":
            store_pref(db,u,rid,module,v);return "applied","Alert preferences saved."
        if module=="inventory":
            d=dish_ref(db,u,rid,v["dish"])
            q,t=v["stock"],v["threshold"]
            if q!=int(q) or t!=int(t) or t>q:fail("Stock and threshold must be whole numbers; threshold cannot exceed stock")
            db.execute("INSERT INTO dish_inventory VALUES(?,?,?,?) ON CONFLICT(dish_id) DO UPDATE SET quantity=excluded.quantity,threshold=excluded.threshold,updated_at=excluded.updated_at",(d["id"],q,t,now()))
            return "applied","Quantity and low-stock threshold saved. Checkout enforces available quantity."
        if module=="customizations":dish_ref(db,u,rid,v["dish"])
        if module=="service-area" and v["date"]<datetime.now(IST).date().isoformat():fail("Choose today or a future date")
    if role=="rider":
        if module=="alerts":
            store_pref(db,u,rid,module,v);return "applied","Alert preferences saved."
        if module=="proof":order_ref(db,u,v["order"],"rider")
        if module=="cash":
            r=one(db,"SELECT cash FROM rider_profiles WHERE user_id=?",(u["id"],))
            if money(v["amount"])>r["cash"]:fail("Deposit cannot exceed recorded cash balance",409)
            # Physical collection still requires explicit admin confirmation.
    if role=="admin":
        if module=="zones":
            st=settings(db); name=text(v["zone"],100,True)
            st["zones"][name]=v["open"]
            db.execute("UPDATE platform_settings SET data=? WHERE id=1",(dump(st),))
            return "applied","Zone availability saved. City boundaries/radius and zone-specific minimum are not yet enforced."
        if module=="campaigns":
            code=v["code"].upper()
            if not re.fullmatch(r"[A-Z0-9_-]{3,30}",code) or code in ("SWAD50","FEAST60","UPI25"):fail("Choose a new coupon code (3–30 letters, digits or hyphens)")
            if v["start"]>v["end"] or v["end"]<datetime.now(IST).date().isoformat():fail("Choose a valid date range")
            if v["type"]=="Percentage" and not 0<v["value"]<=100:fail("Percentage must be 1–100")
            if v["type"]=="Fixed rupee amount" and v["value"]<=0:fail("Discount must be positive")
            if v["limit"]!=int(v["limit"]):fail("Redemption limit must be a whole number")
            if one(db,"SELECT code FROM platform_coupons WHERE code=?",(code,)):fail("Coupon code already exists",409)
            db.execute("INSERT INTO platform_coupons(code,label,kind,value,minimum,redemption_limit,starts,ends,audience) VALUES(?,?,?,?,?,?,?,?,?)",
                       (code,v["name"],v["type"],v["value"],money(v["minimum"]),v["limit"],v["start"],v["end"],v["audience"]))
            return "applied","Coupon created. Checkout validates eligibility, dates and redemption limits."
        if module=="refunds":
            o=order_ref(db,u,v["order"],"admin")
            if money(v["amount"])>money(load(o["payload"])["bill"]["total"]):fail("Requested refund exceeds recorded order total")
        if module=="notifications" and v["channel"]=="In-app":
            # For future campaigns use a request; this route intentionally publishes only current/past-scheduled ones.
            t=datetime.fromisoformat(v["date"]+"T"+v["time"]).replace(tzinfo=IST)
            if t<=datetime.now(IST):
                roles={"Customers":"customer","Restaurant partners":"partner","Riders":"rider"}
                users=rows(db,"SELECT id FROM users WHERE blocked=0"+(" AND role=?" if v["audience"]!="All users" else ""),(roles[v["audience"]],) if v["audience"]!="All users" else ())
                if len(users)>1000:fail("Large campaigns require a background delivery service",409)
                if not v["body"].strip():fail("Enter a notification message")
                for x in users:notify(db,x["id"],v["heading"],v["body"],push=False)
                return "applied",f"Published {len(users)} in-app notifications."
    return "submitted","Request saved for administrative review. No pending external service or financial action was executed."

@router.get("/{role}/features",dependencies=auth)
def features(role:Role,request:Request,restaurant_id:int|None=None):
    with transaction() as db:
        u=actor(db,request,role);rid=scope_for(db,u,restaurant_id)
        return {"modules":list(CONTRACT[role]),"direct":[m for r,m in sorted(DIRECT) if r==role],
                "preferences":{x["module"]:load(x["data"]) for x in rows(db,"SELECT * FROM feature_preferences WHERE user_id=? AND scope=?",(u["id"],str(rid or 0)))}}

def public_record(row):
    return dict(id=row["id"],role=row["role"],module=row["module"],restaurantId=row["restaurant_id"],status=row["status"],values=load(row["payload"]),createdAt=row["created_at"],reviewedAt=row["reviewed_at"],note=row["review_note"])

@router.get("/{role}/features/requests",dependencies=auth)
def feature_records(role:Role,request:Request,restaurant_id:int|None=None,module:str|None=None):
    with transaction() as db:
        u=actor(db,request,role);rid=scope_for(db,u,restaurant_id)
        args=[u["id"]];sql="SELECT * FROM feature_requests WHERE user_id=?"
        if rid:sql+=" AND restaurant_id=?";args.append(rid)
        if module:sql+=" AND module=?";args.append(module)
        return [public_record(x) for x in rows(db,sql+" ORDER BY id DESC LIMIT 100",args)]

@router.post("/{role}/features/{module}",dependencies=auth,status_code=201)
def submit_feature(role:Role,module:str,body:Submission,request:Request):
    throttle(request,"feature-submit",25)
    with transaction(True) as db:
        u=actor(db,request,role);rid=scope_for(db,u,body.restaurant_id)
        values=values_for(role,module,body.values)
        if body.request_key:
            existing=one(db,"SELECT r.* FROM feature_submission_keys k JOIN feature_requests r ON r.id=k.request_id WHERE k.user_id=? AND k.request_key=?",(u["id"],body.request_key))
            if existing:
                if existing["module"]!=module or existing["restaurant_id"]!=rid or load(existing["payload"])!=values:fail("Submission key has different values",409)
                return public_record(existing)
        status,note=result_for(db,u,role,module,rid,values)
        key=insert(db,"INSERT INTO feature_requests(user_id,role,restaurant_id,module,payload,status,created_at,review_note) VALUES(?,?,?,?,?,?,?,?)",
                   (u["id"],role,rid,module,dump(values),status,now(),note))
        if body.request_key:db.execute("INSERT INTO feature_submission_keys VALUES(?,?,?)",(u["id"],body.request_key,key))
        audit(db,u["id"],f"Feature {role}/{module} #{key}: {status}")
        return public_record(one(db,"SELECT * FROM feature_requests WHERE id=?",(key,)))

@router.get("/admin/feature-review",dependencies=auth)
def review_queue(request:Request):
    with transaction() as db:
        actor(db,request,"admin")
        return [public_record(x) for x in rows(db,"SELECT * FROM feature_requests WHERE status IN ('submitted','reviewed','rejected') ORDER BY id DESC LIMIT 200")]

@router.post("/admin/feature-review/{request_id}",dependencies=auth)
def review(request_id:int,body:Review,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"admin")
        x=one(db,"SELECT * FROM feature_requests WHERE id=?",(request_id,))
        if not x:fail("Feature request not found",404)
        if x["status"]!="submitted":fail("Request has already been reviewed",409)
        db.execute("UPDATE feature_requests SET status=?,review_note=?,reviewed_at=?,reviewer_id=? WHERE id=?",(body.decision,text(body.note,500,True),now(),u["id"],request_id))
        notify(db,x["user_id"],"Request reviewed",f"Request #{request_id}: {body.decision}. Open its history for details.")
        audit(db,u["id"],f"Feature request #{request_id} {body.decision}")
        return public_record(one(db,"SELECT * FROM feature_requests WHERE id=?",(request_id,)))

@router.get("/admin/coupons",dependencies=auth)
def coupons(request:Request):
    with transaction() as db:
        actor(db,request,"admin")
        return [dict(x) for x in rows(db,"SELECT * FROM platform_coupons ORDER BY code")]

class ToggleCoupon(BaseModel):
    enabled:bool
@router.post("/admin/coupons/{code}",dependencies=auth)
def update_coupon(code:str,body:ToggleCoupon,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"admin")
        if not db.execute("UPDATE platform_coupons SET enabled=? WHERE code=?",(int(body.enabled),code.upper())).rowcount:fail("Coupon not found",404)
        audit(db,u["id"],f"Coupon {code.upper()} {'enabled' if body.enabled else 'disabled'}")
        return {"enabled":body.enabled}
