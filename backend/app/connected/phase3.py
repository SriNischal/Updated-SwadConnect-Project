"""Transactional Phase 3 pilot workflows; existing payment/order rules remain authoritative."""
import secrets
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPBearer
from pydantic import BaseModel, Field
from .db import transaction, rows, one, insert, now, load, dump, audit, notify
from .domain import restaurant, own_restaurant, open_restaurant, owned_address, price_quote, quote_dishes, place, IST
from .validation import text, integer, money, rupees, fail, array
from .security import actor
from .pagination import Limit, Cursor, decode, page_result, MAX_BIGINT
from .api import throttle

router=APIRouter(tags=["Phase 3 business operations"],dependencies=[Depends(HTTPBearer(auto_error=False))])
DAY=86400000
MINUTE=60000
MAX_GROUP_MEMBERS=8
MAX_MEMBER_LINES=12

class CartInput(BaseModel):
    restaurant_id:str=Field(min_length=1,max_length=100)
    address_id:str=Field(min_length=1,max_length=100)
    lines:list[dict]=Field(min_length=1,max_length=100)
    coupon:str|None=Field(None,max_length=30)
    tip:float=Field(0,ge=0,le=5000,allow_inf_nan=False)
    instructions:list[str]=Field(default_factory=list,max_length=10)
    note:str=Field("",max_length=500)
    expected_total:float=Field(ge=0,allow_inf_nan=False)
    request_key:str=Field(min_length=8,max_length=100)

class ScheduleInput(CartInput):
    requested_at:int=Field(gt=0,le=2**63-1)

def schedule_record(x,partner=False):
    p=load(x["payload"])
    out=dict(id=x["id"],restaurantName=x["restaurant_name"],requestedAt=x["requested_at"],
             releaseAt=x["release_at"],status=x["status"],expectedTotal=rupees(x["expected_paise"]),
             orderId=x["order_id"],detail=x["detail"],createdAt=x["created_at"],
             lines=[dict(name=l["name"],qty=l["qty"]) for l in p["lines"]])
    # Only the booking's owner sees their own cancellation reason/details.
    if partner:out.pop("detail",None)
    return out

@router.post("/customer/scheduled-orders",status_code=201)
def create_schedule(body:ScheduleInput,request:Request):
    throttle(request,"schedule-create",20)
    data=body.model_dump(exclude={"requested_at","request_key"})
    with transaction(True) as db:
        u=actor(db,request,"customer")
        previous=one(db,"SELECT * FROM scheduled_orders WHERE customer_id=? AND request_key=?",(u["id"],body.request_key))
        if previous:
            original=load(previous["payload"])
            if previous["requested_at"]!=body.requested_at or original["request"]!=data:fail("Booking key was already used with different details",409)
            return schedule_record(previous)
        if one(db,"SELECT count(*) n FROM scheduled_orders WHERE customer_id=? AND status='pending'",(u["id"],))["n"]>=10:fail("You have ten pending bookings",409)
        r,addr,lines,bill,_=price_quote(db,u,data)
        if money(body.expected_total)!=money(bill["total"]):fail("Price changed. Refresh your cart quote",409)
        lead=max(30,int(load(r["profile"])["eta"])+15)*MINUTE
        t=now();release=body.requested_at-lead
        if release<t+5*MINUTE or body.requested_at>t+7*DAY:fail("Choose a delivery target with enough preparation time, within the next seven days",422)
        sid=insert(db,"""INSERT INTO scheduled_orders(customer_id,restaurant_id,request_key,release_key,requested_at,release_at,
            created_at,payload,address_snapshot,restaurant_name,expected_paise,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
            (u["id"],r["id"],body.request_key,"schedule-"+secrets.token_hex(24),body.requested_at,release,t,
             dump(dict(request=data,lines=lines)),dump(addr),load(r["profile"])["name"],money(bill["total"]),t))
        notify(db,u["id"],"Scheduled order saved",f"Booking #{sid} will be rechecked before sending to the kitchen. No payment has been taken.")
        notify(db,r["owner_id"],"Upcoming booking",f"Booking #{sid} is pending stock and price revalidation.",push=False)
        audit(db,u["id"],f"Scheduled booking #{sid} created")
        return schedule_record(one(db,"SELECT * FROM scheduled_orders WHERE id=?",(sid,)))

@router.get("/customer/scheduled-orders/page")
@router.get("/partner/scheduled-orders/page")
def schedule_page(request:Request,limit:Limit=25,cursor:Cursor=None,restaurant_id:int|None=None):
    role="partner" if request.url.path.startswith("/api/v1/partner/") else "customer"
    with transaction() as db:
        u=actor(db,request,role)
        field,scope=("restaurant_id",own_restaurant(db,u,restaurant_id)["id"]) if role=="partner" else ("customer_id",u["id"])
        items=rows(db,f"SELECT * FROM scheduled_orders WHERE {field}=? AND id<? ORDER BY id DESC LIMIT ?",
                   (scope,decode(cursor) or MAX_BIGINT,limit+1))
        return page_result(items,limit,lambda rs:[schedule_record(x,role=="partner") for x in rs],lambda x:str(x["id"]))

@router.post("/customer/scheduled-orders/{booking_id}/cancel")
def cancel_schedule(booking_id:int,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"customer")
        x=one(db,"SELECT * FROM scheduled_orders WHERE id=? AND customer_id=? FOR UPDATE",(booking_id,u["id"]))
        if not x:fail("Booking not found",404)
        if x["status"]=="cancelled":return schedule_record(x)
        if x["status"]!="pending":fail("Booking is no longer pending. Manage a released order in order history.",409)
        db.execute("UPDATE scheduled_orders SET status='cancelled',updated_at=?,detail='Cancelled by customer' WHERE id=?",(now(),booking_id))
        owner=one(db,"SELECT owner_id FROM restaurants WHERE id=?",(x["restaurant_id"],))
        notify(db,owner["owner_id"],"Booking cancelled",f"Booking #{booking_id} was cancelled.",push=False)
        audit(db,u["id"],f"Scheduled booking #{booking_id} cancelled")
        return schedule_record(one(db,"SELECT * FROM scheduled_orders WHERE id=?",(booking_id,)))

def release_due_schedules(t=None,limit=20):
    """A claimed booking and normal order commit atomically. No late or changed-price order."""
    t=now() if t is None else t
    count=0
    for _ in range(limit):
        with transaction(True) as db:
            x=one(db,"SELECT * FROM scheduled_orders WHERE status='pending' AND release_at<=? ORDER BY release_at,id LIMIT 1 FOR UPDATE SKIP LOCKED",(t,))
            if not x:break
            u=one(db,"SELECT * FROM users WHERE id=?",(x["customer_id"],))
            oid=None;reason=""
            if u["blocked"]:reason="Account is unavailable"
            elif t>x["release_at"]+15*MINUTE:reason="The booking release window was missed"
            else:
                try:
                    # Savepoint isolates validation/business failures, including partial stock changes.
                    with db.conn.transaction():
                        data=load(x["payload"])["request"]
                        if owned_address(db,u["id"],data["address_id"])!=load(x["address_snapshot"]):
                            fail("Saved address changed",409)
                        oid=place(db,u,{**data,"payment":"cod","idempotency":x["release_key"]})
                except HTTPException as e:
                    if e.status_code not in (404,409,422):raise
                    reason=str(e.detail)[:250]
            if oid:
                db.execute("UPDATE scheduled_orders SET status='released',order_id=?,updated_at=?,detail='Order sent to kitchen' WHERE id=?",(oid,t,x["id"]))
                notify(db,u["id"],"Scheduled order released",f"Booking #{x['id']} became order #{oid}. Track it in Your orders.")
            else:
                db.execute("UPDATE scheduled_orders SET status='failed',detail=?,updated_at=? WHERE id=?",(reason,t,x["id"]))
                notify(db,u["id"],"Scheduled order not placed",f"Booking #{x['id']} was not released. {reason}. No payment was taken.")
                owner=one(db,"SELECT owner_id FROM restaurants WHERE id=?",(x["restaurant_id"],))
                notify(db,owner["owner_id"],"Booking not released",f"Booking #{x['id']} did not become an order.",push=False)
            count+=1
    return count

class GroupCreate(BaseModel):
    restaurant_id:str=Field(min_length=1,max_length=100)
    name:str=Field(min_length=1,max_length=80)
    deadline:int=Field(gt=0,le=2**63-1)
    request_key:str=Field(min_length=8,max_length=100)
class GroupJoin(BaseModel):
    code:str=Field(min_length=12,max_length=80)
class GroupItems(BaseModel):
    lines:list[dict]=Field(max_length=MAX_MEMBER_LINES)
class GroupQuote(BaseModel):
    address_id:str=Field(min_length=1,max_length=100)
class GroupCheckout(GroupQuote):
    revision:int=Field(ge=1)
    expected_total:float=Field(ge=0,allow_inf_nan=False)

def group_row(db,gid,u,host=False,lock=False):
    g=one(db,"SELECT g.* FROM group_orders g JOIN group_members m ON m.group_id=g.id WHERE g.id=? AND m.customer_id=?"+(" FOR UPDATE OF g" if lock else ""),(gid,u["id"]))
    if not g or host and g["host_id"]!=u["id"]:fail("Group not found",404)
    return g

def group_open(g):
    if g["status"]!="open" or g["deadline"]<=now():fail("This group is closed or its deadline passed",409)

def group_data(db,g,uid):
    r=restaurant(db,g["restaurant_id"]);members=rows(db,"SELECT m.*,u.name FROM group_members m JOIN users u ON u.id=m.customer_id WHERE m.group_id=? ORDER BY m.joined_at,m.customer_id",(g["id"],))
    host=g["host_id"]==uid
    return dict(id=g["id"],name=g["name"],restaurantId=r["public_id"],restaurantName=load(r["profile"])["name"],
                status="expired" if g["status"]=="open" and g["deadline"]<=now() else g["status"],deadline=g["deadline"],
                revision=g["revision"],isHost=host,inviteCode=g["invite_code"] if host and g["status"]=="open" and g["deadline"]>now() else None,
                orderId=g["order_id"] if host else None,members=[dict(name=m["name"].split()[0] if m["name"].strip() else "Member",isYou=m["customer_id"]==uid,lines=load(m["lines"])) for m in members])

@router.post("/customer/group-orders",status_code=201)
def group_create(body:GroupCreate,request:Request):
    throttle(request,"group-create",20)
    with transaction(True) as db:
        u=actor(db,request,"customer")
        old=one(db,"SELECT * FROM group_orders WHERE host_id=? AND request_key=?",(u["id"],body.request_key))
        r=restaurant(db,body.restaurant_id,public=True)
        if old:
            if (old["restaurant_id"],old["name"],old["deadline"])!=(r["id"],body.name.strip(),body.deadline):fail("Group key already used with different details",409)
            return group_data(db,old,u["id"])
        if not open_restaurant(r):fail("Choose an accepting restaurant",409)
        if not now()+5*MINUTE<=body.deadline<=now()+DAY:fail("Choose a deadline five minutes to 24 hours ahead")
        if one(db,"SELECT count(*) n FROM group_orders WHERE host_id=? AND status='open' AND deadline>?",(u["id"],now()))["n"]>=5:fail("Close an existing group before creating another",409)
        gid=insert(db,"""INSERT INTO group_orders(host_id,restaurant_id,name,invite_code,deadline,created_at,release_key,request_key)
            VALUES(?,?,?,?,?,?,?,?)""",(u["id"],r["id"],text(body.name,80,True),secrets.token_urlsafe(24),body.deadline,now(),"group-"+secrets.token_hex(24),body.request_key))
        db.execute("INSERT INTO group_members(group_id,customer_id,joined_at) VALUES(?,?,?)",(gid,u["id"],now()))
        return group_data(db,one(db,"SELECT * FROM group_orders WHERE id=?",(gid,)),u["id"])

@router.post("/customer/group-orders/join")
def group_join(body:GroupJoin,request:Request):
    throttle(request,"group-join",20)
    with transaction(True) as db:
        u=actor(db,request,"customer")
        g=one(db,"SELECT * FROM group_orders WHERE invite_code=? FOR UPDATE",(body.code.strip(),))
        if not g:fail("Invalid or expired invitation",404)
        group_open(g)
        if not one(db,"SELECT 1 FROM group_members WHERE group_id=? AND customer_id=?",(g["id"],u["id"])):
            if one(db,"SELECT count(*) n FROM group_members WHERE group_id=?",(g["id"],))["n"]>=MAX_GROUP_MEMBERS:fail("Group has reached eight participants",409)
            db.execute("INSERT INTO group_members(group_id,customer_id,joined_at) VALUES(?,?,?)",(g["id"],u["id"],now()))
            db.execute("UPDATE group_orders SET revision=revision+1 WHERE id=?",(g["id"],))
            g=one(db,"SELECT * FROM group_orders WHERE id=?",(g["id"],))
        return group_data(db,g,u["id"])

@router.get("/customer/group-orders/page")
def group_list(request:Request,limit:Limit=25,cursor:Cursor=None):
    with transaction() as db:
        u=actor(db,request,"customer")
        items=rows(db,"SELECT g.* FROM group_orders g JOIN group_members m ON m.group_id=g.id WHERE m.customer_id=? AND g.id<? ORDER BY g.id DESC LIMIT ?",(u["id"],decode(cursor) or MAX_BIGINT,limit+1))
        # List is light. Each selected group fetches its bounded participant cart.
        return page_result(items,limit,lambda rs:[dict(id=g["id"],name=g["name"],isHost=g["host_id"]==u["id"],status="expired" if g["status"]=="open" and g["deadline"]<=now() else g["status"],deadline=g["deadline"]) for g in rs],lambda g:str(g["id"]))

@router.get("/customer/group-orders/{group_id}")
def group_detail(group_id:int,request:Request):
    with transaction() as db:
        u=actor(db,request,"customer");return group_data(db,group_row(db,group_id,u),u["id"])

@router.post("/customer/group-orders/{group_id}/items")
def group_items(group_id:int,body:GroupItems,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"customer");g=group_row(db,group_id,u,lock=True);group_open(g)
        r=restaurant(db,g["restaurant_id"])
        if not open_restaurant(r):fail("Restaurant is not accepting orders",409)
        lines,_=quote_dishes(db,r,body.lines) if body.lines else ([],0)
        db.execute("UPDATE group_members SET lines=? WHERE group_id=? AND customer_id=?",(dump(lines),group_id,u["id"]))
        db.execute("UPDATE group_orders SET revision=revision+1 WHERE id=?",(group_id,))
        return group_data(db,one(db,"SELECT * FROM group_orders WHERE id=?",(group_id,)),u["id"])

def group_cart(db,g,aid):
    r=restaurant(db,g["restaurant_id"])
    combined={}
    for m in rows(db,"SELECT lines FROM group_members WHERE group_id=? ORDER BY customer_id",(g["id"],)):
        for l in load(m["lines"]):
            key=(l["dishId"],tuple(sorted(l["options"])))
            if key not in combined:combined[key]={**l,"qty":0}
            combined[key]["qty"]+=l["qty"]
            if combined[key]["qty"]>99:fail("A group item exceeds 99 portions. Reduce its quantity.",422)
    return dict(restaurant_id=r["public_id"],address_id=aid,lines=list(combined.values()),payment="cod",idempotency=g["release_key"])

@router.post("/customer/group-orders/{group_id}/quote")
def group_quote(group_id:int,body:GroupQuote,request:Request):
    with transaction() as db:
        u=actor(db,request,"customer");g=group_row(db,group_id,u,host=True);group_open(g)
        _,_,lines,bill,_=price_quote(db,u,group_cart(db,g,body.address_id))
        return dict(revision=g["revision"],bill=bill,lines=lines)

@router.post("/customer/group-orders/{group_id}/checkout")
def group_checkout(group_id:int,body:GroupCheckout,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"customer");g=group_row(db,group_id,u,host=True,lock=True)
        if g["status"]=="ordered":return dict(orderId=g["order_id"])
        group_open(g)
        if g["revision"]!=body.revision:fail("Group items changed. Request a fresh quote.",409)
        oid=place(db,u,{**group_cart(db,g,body.address_id),"expected_total":body.expected_total})
        db.execute("UPDATE group_orders SET status='ordered',order_id=?,revision=revision+1 WHERE id=?",(oid,group_id))
        for m in rows(db,"SELECT customer_id FROM group_members WHERE group_id=?",(group_id,)):
            notify(db,m["customer_id"],"Group meal ordered","Your group's host placed the order. Contact the host for the delivery details.",push=False)
        return dict(orderId=oid)

@router.post("/customer/group-orders/{group_id}/cancel")
def group_cancel(group_id:int,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"customer");g=group_row(db,group_id,u,host=True,lock=True)
        if g["status"]=="cancelled":return group_data(db,g,u["id"])
        group_open(g)
        db.execute("UPDATE group_orders SET status='cancelled',revision=revision+1 WHERE id=?",(group_id,))
        return group_data(db,one(db,"SELECT * FROM group_orders WHERE id=?",(group_id,)),u["id"])

# Delivery points are non-cash tracking only. No wallet credit or cash redemption.
def record_delivery_rewards(db,o):
    uid=o["customer_id"];t=now()
    db.execute("INSERT INTO reward_ledger(user_id,order_id,kind,points,created_at) VALUES(?,?,'delivery',10,?) ON CONFLICT DO NOTHING",(uid,o["id"],t))
    ref=one(db,"SELECT * FROM reward_referrals WHERE invitee_id=? AND qualified_order IS NULL FOR UPDATE",(uid,))
    if ref:
        db.execute("UPDATE reward_referrals SET qualified_order=? WHERE invitee_id=?",(o["id"],uid))
        for who,kind in ((ref["inviter_id"],"referral_inviter"),(uid,"referral_invitee")):
            db.execute("INSERT INTO reward_ledger(user_id,order_id,kind,points,created_at) VALUES(?,?,?,25,?) ON CONFLICT DO NOTHING",(who,o["id"],kind,t))

@router.get("/customer/rewards")
def rewards(request:Request):
    with transaction() as db:
        u=actor(db,request,"customer");uid=u["id"]
        code=one(db,"SELECT code FROM reward_codes WHERE user_id=?",(uid,))
        return dict(points=one(db,"SELECT coalesce(sum(points),0) n FROM reward_ledger WHERE user_id=?",(uid,))["n"],
              inviteCode=code["code"] if code else None,
              referralApplied=bool(one(db,"SELECT 1 FROM reward_referrals WHERE invitee_id=?",(uid,))),
              qualifiedReferrals=one(db,"SELECT count(*) n FROM reward_referrals WHERE inviter_id=? AND qualified_order IS NOT NULL",(uid,))["n"],
              recent=rows(db,"SELECT id,kind,points,created_at FROM reward_ledger WHERE user_id=? ORDER BY id DESC LIMIT 25",(uid,)))

@router.post("/customer/rewards/invite")
def reward_invite(request:Request):
    with transaction(True) as db:
        u=actor(db,request,"customer")
        db.execute("INSERT INTO reward_codes(user_id,code) VALUES(?,?) ON CONFLICT(user_id) DO NOTHING",(u["id"],secrets.token_urlsafe(12)))
        return dict(code=one(db,"SELECT code FROM reward_codes WHERE user_id=?",(u["id"],))["code"])

class ReferralInput(BaseModel):
    code:str=Field(min_length=10,max_length=80)
@router.post("/customer/rewards/referral")
def apply_referral(body:ReferralInput,request:Request):
    throttle(request,"reward-referral",10)
    with transaction(True) as db:
        u=actor(db,request,"customer");uid=u["id"]
        inviter=one(db,"SELECT c.user_id FROM reward_codes c JOIN users u ON u.id=c.user_id WHERE c.code=? AND u.blocked=0",(body.code.strip(),))
        if not inviter or inviter["user_id"]==uid:fail("Invalid referral code")
        if one(db,"SELECT 1 FROM orders WHERE customer_id=?",(uid,)):fail("Apply a referral before your first order",409)
        if one(db,"SELECT 1 FROM reward_referrals WHERE invitee_id=?",(uid,)):fail("A referral is already linked",409)
        db.execute("INSERT INTO reward_referrals(invitee_id,inviter_id,created_at) VALUES(?,?,?)",(uid,inviter["user_id"],now()))
        return dict(ok=True)

class ZoneInput(BaseModel):
    city:str=Field(min_length=1,max_length=100)
    area:str=Field(min_length=1,max_length=100)
    enabled:bool
    radius_km:float=Field(gt=0,le=100,allow_inf_nan=False)
    minimum:float=Field(ge=0,le=100000,allow_inf_nan=False)
def save_zone(db,u,city,area,enabled,radius,minimum):
    city=text(city,100,True);area=text(area,100,True)
    city_key=one(db,"SELECT swad_city(?) city",(city,))["city"]
    z=one(db,"""INSERT INTO delivery_zones(city,area,city_key,area_key,enabled,radius_km,minimum_paise,updated_at,updated_by)
         VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(city_key,area_key) DO UPDATE SET city=excluded.city,area=excluded.area,
         enabled=excluded.enabled,radius_km=excluded.radius_km,minimum_paise=excluded.minimum_paise,
         updated_at=excluded.updated_at,updated_by=excluded.updated_by RETURNING *""",
         (city,area,city_key,area.casefold(),enabled,radius,money(minimum),now(),u["id"]))
    audit(db,u["id"],f"Updated delivery zone #{z['id']}")
    return public_zone(z)
def public_zone(z):
    return dict(id=z["id"],city=z["city"],area=z["area"],enabled=z["enabled"],radius=float(z["radius_km"]),minimum=rupees(z["minimum_paise"]))

@router.get("/admin/delivery-zones/page")
def zones(request:Request,limit:Limit=25,cursor:Cursor=None):
    with transaction() as db:
        actor(db,request,"admin")
        return page_result(rows(db,"SELECT * FROM delivery_zones WHERE id<? ORDER BY id DESC LIMIT ?",(decode(cursor) or MAX_BIGINT,limit+1)),limit,lambda rs:[public_zone(x) for x in rs],lambda x:str(x["id"]))

@router.post("/admin/delivery-zones")
def zone_save(body:ZoneInput,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"admin");return save_zone(db,u,body.city,body.area,body.enabled,body.radius_km,body.minimum)

class CashInput(BaseModel):
    amount:float=Field(gt=0,le=100000,allow_inf_nan=False)
    reference:str=Field(min_length=3,max_length=120)
    request_key:str=Field(min_length=8,max_length=100)
class CashReview(BaseModel):
    decision:Literal["confirmed","rejected"]
    note:str=Field(min_length=5,max_length=300)
    verified:bool=False
def cash_record(x):
    return dict(id=x["id"],riderId=x["rider_id"],riderName=x.get("name"),amount=rupees(x["amount_paise"]),reference=x["reference"],
                status=x["status"],createdAt=x["created_at"],reviewedAt=x["reviewed_at"],note=x["review_note"])
@router.get("/rider/cash-deposits/page")
@router.get("/admin/cash-deposits/page")
def cash_list(request:Request,limit:Limit=25,cursor:Cursor=None,status:Literal["pending","confirmed","rejected","cancelled"]|None=None):
    role="admin" if request.url.path.startswith("/api/v1/admin/") else "rider"
    with transaction() as db:
        u=actor(db,request,role);clauses=["d.id<?"];args=[decode(cursor) or MAX_BIGINT]
        if role=="rider":clauses.append("d.rider_id=?");args.append(u["id"])
        if status:clauses.append("d.status=?");args.append(status)
        rs=rows(db,"SELECT d.*,u.name FROM cash_deposits d JOIN users u ON u.id=d.rider_id WHERE "+" AND ".join(clauses)+" ORDER BY d.id DESC LIMIT ?",(*args,limit+1))
        return {**page_result(rs,limit,lambda a:[cash_record(x) for x in a],lambda x:str(x["id"])),
                **({"balance":rupees(one(db,"SELECT cash FROM rider_profiles WHERE user_id=?",(u["id"],))["cash"])} if role=="rider" else {})}

@router.post("/rider/cash-deposits",status_code=201)
def cash_submit(body:CashInput,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"rider");uid=u["id"];amount=money(body.amount);reference=text(body.reference,120,True)
        old=one(db,"SELECT * FROM cash_deposits WHERE rider_id=? AND request_key=?",(uid,body.request_key))
        if old:
            if old["amount_paise"]!=amount or old["reference"]!=reference:fail("Request key has different values",409)
            return cash_record(old)
        r=one(db,"SELECT cash FROM rider_profiles WHERE user_id=? FOR UPDATE",(uid,))
        if not amount or amount>r["cash"]:fail("Amount exceeds recorded COD balance",409)
        if one(db,"SELECT 1 FROM cash_deposits WHERE rider_id=? AND status='pending'",(uid,)):fail("You already have a pending cash receipt",409)
        did=insert(db,"INSERT INTO cash_deposits(rider_id,amount_paise,reference,request_key,created_at) VALUES(?,?,?,?,?)",(uid,amount,reference,body.request_key,now()))
        audit(db,uid,f"COD receipt #{did} submitted")
        return cash_record(one(db,"SELECT * FROM cash_deposits WHERE id=?",(did,)))

@router.post("/rider/cash-deposits/{deposit_id}/cancel")
def cash_cancel(deposit_id:int,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"rider");x=one(db,"SELECT * FROM cash_deposits WHERE id=? AND rider_id=? FOR UPDATE",(deposit_id,u["id"]))
        if not x:fail("Receipt not found",404)
        if x["status"]=="cancelled":return cash_record(x)
        if x["status"]!="pending":fail("Receipt already reviewed",409)
        db.execute("UPDATE cash_deposits SET status='cancelled',reviewed_at=?,review_note='Cancelled by rider' WHERE id=?",(now(),deposit_id))
        return cash_record(one(db,"SELECT * FROM cash_deposits WHERE id=?",(deposit_id,)))

@router.post("/admin/cash-deposits/{deposit_id}/review")
def cash_review(deposit_id:int,body:CashReview,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"admin")
        x=one(db,"SELECT * FROM cash_deposits WHERE id=? FOR UPDATE",(deposit_id,))
        if not x:fail("Receipt not found",404)
        if x["status"]!="pending":fail("Receipt already reviewed",409)
        record=None
        if body.decision=="confirmed":
            if not body.verified:fail("Confirm physical receipt or independently verified collection first")
            if not db.execute("UPDATE rider_profiles SET cash=cash-? WHERE user_id=? AND cash>=?",(x["amount_paise"],x["rider_id"],x["amount_paise"])).rowcount:
                fail("Current COD balance is lower than this receipt. Reject and investigate.",409)
            record=insert(db,"INSERT INTO cash_records(rider_id,amount,at,actor_id,kind) VALUES(?,?,?,?,?)",
                (x["rider_id"],x["amount_paise"],now(),u["id"],"verified deposit receipt"))
        db.execute("UPDATE cash_deposits SET status=?,reviewed_at=?,reviewer_id=?,review_note=?,cash_record_id=? WHERE id=?",
                   (body.decision,now(),u["id"],text(body.note,300,True),record,deposit_id))
        notify(db,x["rider_id"],"COD receipt reviewed",f"Receipt #{deposit_id}: {body.decision}. Check your cash balance.")
        audit(db,u["id"],f"COD receipt #{deposit_id} {body.decision}")
        return cash_record(one(db,"SELECT * FROM cash_deposits WHERE id=?",(deposit_id,)))

@router.get("/partner/inventory/page")
def inventory_page(request:Request,restaurant_id:int|None=None,limit:Limit=25,cursor:Cursor=None,
                   filter:Literal["all","low","untracked","out"]="all",q:str|None=None):
    with transaction() as db:
        u=actor(db,request,"partner");rid=own_restaurant(db,u,restaurant_id)["id"]
        conditions=["d.restaurant_id=?","d.deleted=0","d.id<?"];args=[rid,decode(cursor) or MAX_BIGINT]
        if filter=="low":conditions.append("i.quantity<=i.threshold")
        elif filter=="untracked":conditions.append("i.quantity IS NULL")
        elif filter=="out":conditions.append("i.quantity=0")
        if q:conditions.append("position(? in lower(d.data::jsonb->>'n'))>0");args.append(text(q,100).lower())
        rs=rows(db,"""SELECT d.id,d.data::jsonb->>'n' name,i.quantity,i.threshold,i.updated_at
          FROM dishes d LEFT JOIN dish_inventory i ON i.dish_id=d.id WHERE """+" AND ".join(conditions)+" ORDER BY d.id DESC LIMIT ?",(*args,limit+1))
        counts=one(db,"""SELECT count(*) all_count,count(*) FILTER(WHERE i.quantity<=i.threshold) low,
            count(*) FILTER(WHERE i.quantity=0) out,count(*) FILTER(WHERE i.quantity IS NULL) untracked
            FROM dishes d LEFT JOIN dish_inventory i ON i.dish_id=d.id WHERE d.restaurant_id=? AND d.deleted=0""",(rid,))
        return {**page_result(rs,limit,lambda v:v,lambda x:str(x["id"])),"counts":counts}

class StockInput(BaseModel):
    restaurant_id:int|None=None
    quantity:int=Field(ge=0,le=1000000)
    threshold:int=Field(ge=0,le=1000000)
    expected_quantity:int|None=None
    expected_threshold:int|None=None
    expected_updated_at:int|None=None
@router.post("/partner/inventory/{dish_id}")
def stock_update(dish_id:int,body:StockInput,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"partner");rid=own_restaurant(db,u,body.restaurant_id)["id"]
        if not one(db,"SELECT 1 FROM dishes WHERE id=? AND restaurant_id=? AND deleted=0",(dish_id,rid)):fail("Dish not found",404)
        old=one(db,"SELECT * FROM dish_inventory WHERE dish_id=? FOR UPDATE",(dish_id,))
        prev=(old["quantity"],old["threshold"],old["updated_at"]) if old else (None,None,None)
        if prev!=(body.expected_quantity,body.expected_threshold,body.expected_updated_at):fail("Stock changed since this page was loaded. Refresh and count stock again.",409)
        db.execute("""INSERT INTO dish_inventory(dish_id,quantity,threshold,updated_at) VALUES(?,?,?,?)
          ON CONFLICT(dish_id) DO UPDATE SET quantity=excluded.quantity,threshold=excluded.threshold,updated_at=excluded.updated_at""",
          (dish_id,body.quantity,body.threshold,max(now(),(old["updated_at"]+1 if old else 0))))
        audit(db,u["id"],f"Inventory count updated for dish #{dish_id}")
        return dict(ok=True)

@router.get("/customer/discovery/page")
def discovery(request:Request,city:str,area:str="",q:str="",kind:Literal["dishes","restaurants"]="dishes",
              lat:float|None=None,lng:float|None=None,veg:bool=False,high_protein:bool=False,
              max_price:float|None=None,limit:Limit=25,cursor:Cursor=None):
    """Apply location and meal filters before a stable distance/id cursor."""
    import math
    from .db import settings
    from .domain import datetime, restaurant_public_batch, public_dish
    city=text(city,100,True);area=text(area,100);term=text(q,100).lower()
    if (lat is None)!=(lng is None) or lat is not None and (not math.isfinite(lat) or not -90<=lat<=90 or not math.isfinite(lng) or not -180<=lng<=180):
        fail("Provide valid latitude and longitude together")
    if max_price is not None:money(max_price,100000)
    after=decode(cursor,True)
    with transaction() as db:
        actor(db,request,"customer");st=settings(db)
        dest=one(db,"SELECT * FROM delivery_zones WHERE city_key=swad_city(?) AND area_key=?",(city,area.casefold()))
        if area and (st["zones"].get(area) is False or dest and not dest["enabled"]):return dict(items=[],hasMore=False,nextCursor=None)
        radius=min(float(st["radius"]),float(dest["radius_km"]) if dest else 100.0)
        is_near=lat is not None
        if is_near:
            dist="""CASE WHEN a.rlat BETWEEN -90 AND 90 AND a.rlng BETWEEN -180 AND 180 THEN
               round(6371000*2*asin(sqrt(least(1.0,greatest(0.0,power(sin(radians(a.rlat-?)/2),2)+
               cos(radians(?))*cos(radians(a.rlat))*power(sin(radians(a.rlng-?)/2),2))))))::bigint END"""
            distargs=[lat,lat,lng]
        else:
            dist="NULL::bigint";distargs=[]
        sql="""WITH candidates AS (
          SELECT r.*,r.profile::jsonb->>'area' locality,
           (r.profile::jsonb#>>'{coordinates,lat}')::double precision rlat,
           (r.profile::jsonb#>>'{coordinates,lng}')::double precision rlng,
           least(?::numeric,coalesce(z.radius_km,100)) max_radius
          FROM restaurants r LEFT JOIN delivery_zones z
           ON z.city_key=swad_city(r.profile::jsonb->>'city') AND z.area_key=lower(btrim(r.profile::jsonb->>'area'))
          WHERE r.status='approved' AND r.accepting=1 AND r.day_off IS DISTINCT FROM ?
           AND swad_city(r.profile::jsonb->>'city')=swad_city(?)
           AND coalesce(z.enabled,true) AND NOT ((r.profile::jsonb->>'area')=ANY(?))
        ), measured AS (SELECT a.*,"""+dist+""" distance_m FROM candidates a),
        eligible AS (SELECT *,coalesce(distance_m,100000001) rank_distance FROM measured
          WHERE (distance_m IS NOT NULL AND distance_m<=max_radius*1000)
             OR (distance_m IS NULL AND (?='' OR lower(btrim(locality))=lower(btrim(?))))) """
        args=[radius,datetime.now(IST).date().isoformat(),city,[k for k,v in st["zones"].items() if not v],*distargs,area,area]
        tm=datetime.now(IST).strftime("%H:%M")
        conditions=["d.deleted=0","coalesce(i.quantity,1)>0","d.data::jsonb->>'on'='true'",
               """(coalesce(d.data::jsonb->>'from','')='' OR coalesce(d.data::jsonb->>'to','')='' OR
                CASE WHEN d.data::jsonb->>'from'<=d.data::jsonb->>'to'
                  THEN ? BETWEEN d.data::jsonb->>'from' AND d.data::jsonb->>'to'
                  ELSE ?>=d.data::jsonb->>'from' OR ?<=d.data::jsonb->>'to' END)"""]
        dargs=[tm,tm,tm]
        if term:
            conditions.append("""position(? in lower(concat_ws(' ',d.data::jsonb->>'n',d.data::jsonb->>'desc',
                      d.data::jsonb->>'sec',e.profile::jsonb->>'name',e.profile::jsonb->>'cuisines')))>0""");dargs.append(term)
        if veg:conditions.append("d.data::jsonb->>'veg'='true'")
        if high_protein:conditions.append("coalesce((d.data::jsonb->>'protein')::numeric,0)>=20")
        if max_price is not None:conditions.append("(d.data::jsonb->>'price')::numeric<=?");dargs.append(max_price)
        predicate=" AND ".join(conditions)
        if kind=="dishes":
            sql+=" SELECT d.*,e.distance_m,e.rank_distance FROM eligible e JOIN dishes d ON d.restaurant_id=e.id LEFT JOIN dish_inventory i ON i.dish_id=d.id WHERE "+predicate
            args+=dargs
            if after:sql+=" AND (e.rank_distance,d.id)>(?,?)";args.extend(after)
            sql+=" ORDER BY e.rank_distance,d.id LIMIT ?"
        else:
            sql+=" SELECT e.* FROM eligible e WHERE EXISTS (SELECT 1 FROM dishes d LEFT JOIN dish_inventory i ON i.dish_id=d.id WHERE d.restaurant_id=e.id AND "+predicate+")"
            args+=dargs
            if after:sql+=" AND (e.rank_distance,e.id)>(?,?)";args.extend(after)
            sql+=" ORDER BY e.rank_distance,e.id LIMIT ?"
        records=rows(db,sql,(*args,limit+1))
        def project(kept):
            if not kept:return []
            rests=rows(db,"SELECT * FROM restaurants WHERE id=ANY(?)",(list({x["restaurant_id"] if kind=="dishes" else x["id"] for x in kept}),))
            projected={r["id"]:p for r,p in zip(rests,restaurant_public_batch(db,rests))}
            out=[]
            for x in kept:
                p={**projected[x["restaurant_id"] if kind=="dishes" else x["id"]],"menu":[],
                   "distanceKm":float(x["distance_m"] or 0)/1000,"distanceKnown":x["distance_m"] is not None}
                out.append(dict(restaurant=p,dish=public_dish(x) if kind=="dishes" else None))
            return out
        return page_result(records,limit,project,lambda x:f'{x["rank_distance"]}:{x["id"]}')
