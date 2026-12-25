"""Focused browser reads and paginated management collections.

Existing /state and command responses remain available to older clients. The
new UI never fetches a full snapshot on the migrated routes. Exact dashboard
counts use SQL, not the current page of records.
"""
from typing import Annotated, Literal
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.security import HTTPBearer
from .db import one, rows, transaction, load, settings, now, audit
from .domain import (own_restaurant, snapshot, dish_photo, customer_orders_batch,
    partner_orders_batch, rider_order, admin_orders_batch, restaurant_public_batch,
    open_restaurant, rupees, CLOSED, tickets_for)
from .security import actor
from . import cache
from .pagination import Limit, Cursor, Search, decode, page_result

router = APIRouter(tags=["Focused application reads"], dependencies=[Depends(HTTPBearer(auto_error=False))])
Role = Literal["admin", "partner", "rider", "customer"]
MAX_ID = 2**63-1

def counts(db, sql, args=()):
    result = {str(r["key"]): r["n"] for r in rows(db, sql, args)}
    result["all"] = sum(result.values())
    return result

def pending(db):
    return one(db, """SELECT
        (SELECT count(*) FROM restaurants WHERE status='pending') restaurants,
        (SELECT count(*) FROM rider_profiles WHERE kyc='pending') riders,
        (SELECT count(*) FROM tickets WHERE status='open') tickets,
        (SELECT count(*) FROM orders WHERE rider_id IS NULL AND status IN ('accepted','ready')) unassigned""")

def dashboard(db):
    metrics = one(db, """SELECT count(*) total,
      count(*) FILTER(WHERE created_at>?) today,
      count(*) FILTER(WHERE o.status NOT IN ('delivered','rejected','cancelled')) live,
      count(*) FILTER(WHERE o.status IN ('rejected','cancelled')) cancelled,
      coalesce(sum((o.payload::jsonb#>>'{bill,total}')::numeric) FILTER(WHERE o.status='delivered'),0) gmv,
      coalesce(sum((o.payload::jsonb#>>'{bill,items}')::numeric*r.commission/100) FILTER(WHERE o.status='delivered'),0) commission
      FROM orders o JOIN restaurants r ON r.id=o.restaurant_id""", (now()-86400000,))
    # Preserve the previous 24-hour window and current commission estimate.
    metrics.update(one(db, """SELECT count(*) FILTER(WHERE online=1) online,
        count(*) FILTER(WHERE kyc='verified') verified FROM rider_profiles"""))
    metrics["hours"]=[0]*8
    for r in rows(db, """SELECT floor(extract(hour FROM to_timestamp(created_at::double precision/1000)
        AT TIME ZONE 'Asia/Kolkata')/3)::int bucket,count(*) n FROM orders GROUP BY 1"""):
        metrics["hours"][r["bucket"]]=r["n"]
    return metrics

def partner_base(db, u, selected):
    r=own_restaurant(db,u,selected)
    return r, dict(restaurantId=r["id"],restaurants=[dict(id=x["id"],name=load(x["profile"])["name"],status=x["status"])
        for x in rows(db,"SELECT id,profile,status FROM restaurants WHERE owner_id=? ORDER BY id",(u["id"],))],
        approved=r["status"]=="approved",approvalStatus=r["status"],accepting=bool(r["accepting"]),reopen=r["reopen"],
        auto=bool(r["auto_accept"]),commission=r["commission"],p=load(r["profile"]),sections=load(r["sections"]),
        leave=r["day_off"],newOrderCount=one(db,"SELECT count(*) n FROM orders WHERE restaurant_id=? AND status='placed'",(r["id"],))["n"],
        signedOut=False,orders=[],dishes=[],reviews=[],offers=[],ads=[],staff=[],tickets=[])

def partner_overview(db,rid):
    t=now()
    # Money is aggregated from the immutable order payload. Preserve existing
    # gross/commission/GST rounding in paise, not floating point approximations.
    row=one(db,"""WITH order_values AS (
        SELECT status,created_at,accepted_at,ready_at,
          (payload::jsonb#>>'{bill,items}')::numeric subtotal,
          round((payload::jsonb#>>'{bill,items}')::numeric*100)-round(coalesce((payload::jsonb->>'merchantDiscount')::numeric,0)*100) gross,
          (payload::jsonb->>'commission')::numeric commission,(payload::jsonb->>'commissionGst')::numeric gst
        FROM orders WHERE restaurant_id=?
    ), amounts AS (SELECT *,round(gross*commission/100) fee FROM order_values)
    SELECT count(*) received,count(*) FILTER(WHERE status='delivered') delivered,
      count(*) FILTER(WHERE status='delivered' AND created_at>?) del,
      count(*) FILTER(WHERE created_at>?) placed,
      count(*) FILTER(WHERE status NOT IN ('delivered','rejected','cancelled')) live,
      count(*) FILTER(WHERE status='placed') newc,
      count(*) FILTER(WHERE status NOT IN ('placed','rejected')) accepted,
      count(*) FILTER(WHERE status IN ('rejected','cancelled')) cancelled,
      coalesce(sum((gross-fee-round(fee*gst/100))/100) FILTER(WHERE status='delivered' AND created_at>?),0) today,
      coalesce(sum((gross-fee-round(fee*gst/100))/100) FILTER(WHERE status='delivered' AND created_at>?),0) week,
      avg(greatest(1,round((ready_at-accepted_at)::numeric/60000))) FILTER(WHERE ready_at>0 AND accepted_at>0) prep,
      coalesce(avg(subtotal) FILTER(WHERE status='delivered'),0) aov FROM amounts""",(rid,t-86400000,t-86400000,t-86400000,t-7*86400000))
    stats=one(db,"SELECT count(*) n,avg(a.food) rating FROM ratings a JOIN orders o ON o.id=a.order_id WHERE o.restaurant_id=?",(rid,))
    row.update(reviewCount=stats["n"],rating=f'{stats["rating"]:.1f}' if stats["n"] else "4.2",
        dishCount=one(db,"SELECT count(*) n FROM dishes WHERE restaurant_id=? AND deleted=0",(rid,))["n"])
    row.update(acc=int(row["accepted"]*100/max(1,row["received"])+.5),canc=int(row["cancelled"]*100/max(1,row["received"])+.5),
               prep=int(float(row["prep"])+.5) if row["prep"] is not None else None)
    return row

def rider_focus(db,u,path):
    uid=u["id"];r=one(db,"SELECT * FROM rider_profiles WHERE user_id=?",(uid,));p=load(r["profile"])
    active=rows(db,"SELECT * FROM orders WHERE rider_id=? AND status NOT IN ('delivered','cancelled','rejected') ORDER BY id",(uid,))
    available=[]
    if r["online"] and r["kyc"]=="verified" and not active:
        available=rows(db,"""SELECT o.* FROM orders o WHERE o.status IN ('accepted','ready') AND o.rider_id IS NULL
            AND swad_city(o.payload::jsonb->>'restaurantCity')=swad_city(?)
            AND NOT EXISTS(SELECT 1 FROM delivery_rejections d WHERE d.order_id=o.id AND d.rider_id=?)
            ORDER BY o.id LIMIT 50""",(p["city"],uid))
    t=now()
    earnings=one(db,"""SELECT count(*) FILTER(WHERE delivered_at>?) n,
      coalesce(sum((payload::jsonb#>>'{riderPay,t}')::numeric) FILTER(WHERE delivered_at>?),0) today,
      coalesce(sum((payload::jsonb#>>'{riderPay,t}')::numeric),0) week
      FROM orders WHERE rider_id=? AND status='delivered' AND delivered_at>?""",(t-86400000,t-86400000,uid,t-7*86400000))
    return dict(kycStatus=r["kyc"],online=bool(r["online"]),since=r["since"],mins=r["mins"],shift=r["shift"],p=p,docs=load(r["docs"]),
        orders=[rider_order(o,uid,True) for o in active]+[rider_order(o,uid) for o in available],
        cash=rupees(r["cash"]),rej=r["rejected"],tickets=tickets_for(db,uid) if path=="/help" else [],
        earningsSummary=earnings,signedOut=False)

def customer_base(db,u):
    uid=u["id"]
    fav=rows(db,"SELECT f.dish_id,r.public_id FROM favourites f JOIN restaurants r ON r.id=f.restaurant_id WHERE f.customer_id=?",(uid,))
    addr=[load(a["data"]) for a in rows(db,"SELECT data FROM addresses WHERE customer_id=? ORDER BY added_seq",(uid,))]
    pref=load(one(db,"SELECT preferences FROM customer_profiles WHERE user_id=?",(uid,))["preferences"])
    return dict(name=u["name"],phone=u["email"],addresses=addr,favourites=[f["public_id"] for f in fav if not f["dish_id"]],
        favouriteDishes=[f'{f["public_id"]}:{f["dish_id"]}' for f in fav if f["dish_id"]],
        wallet=0,member=False,addressId=pref.get("addressId",""),notifications=[dict(id=n["id"],title=n["title"],body=n["body"],at=n["at"],read=bool(n["read"]))
        for n in rows(db,"SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100",(uid,))],signedOut=False,tickets=[])

def customer_catalogue(db,base,city,extra_ids,include_city=True):
    """Only selected city, plus explicit cart/detail/favourites on their views.
    Still includes full menus to preserve current browsing filters/suggestions.
    """
    ids=list(dict.fromkeys(extra_ids))
    result=[]
    if include_city and city:
        params=[city.strip().casefold()]
        epoch=cache.generation()
        saved=cache.get("city-catalogue",params,epoch)
        if saved is None:
            saved=restaurant_public_batch(db,rows(db,"SELECT * FROM restaurants WHERE status='approved' AND swad_city(profile::jsonb->>'city')=swad_city(?) ORDER BY id",(city,)))
            cache.put("city-catalogue",params,saved,epoch)
        result=saved
    seen={r["id"] for r in result}
    missing=[rid for rid in ids if rid and rid not in seen]
    if missing:
        result=result+restaurant_public_batch(db,rows(db,"SELECT * FROM restaurants WHERE status='approved' AND public_id=ANY(?) ORDER BY id",(missing,)))
    return result

@router.get("/{role}/view")
def application_view(role:Role, request:Request, path:Annotated[str,Query(max_length=220)]="/",
                     restaurant_id:int|None=None,city:Annotated[str|None,Query(max_length=100)]=None,
                     cart_restaurant:Annotated[str|None,Query(max_length=100)]=None,ops_dashboard:bool=False):
    with transaction() as db:
        u=actor(db,request,role)
        if role=="admin" and path in ("/","/orders","/customers","/restaurants","/riders","/support","/settings","/tools/zones","/tools/cash-reconciliation","/tools/scheduled-orders","/payouts","/tools/dispatch","/tools/payments","/tools/refunds","/tools/settlements","/tools/risk","/tools/order-cases","/tools/verification","/tools/privacy","/tools/audit","/tools/reports","/tools/system","/tools"):
            base=dict(signedOut=False,pendingCounts=pending(db),rests=[],riders=[],custs=[],orders=[],tickets=[],settlementRows=[],paid={})
            if path=="/" and not ops_dashboard:base["dashboard"]=dashboard(db)
            if path=="/settings":
                platform=settings(db)
                for area in rows(db,"SELECT DISTINCT profile::jsonb->>'area' area FROM restaurants"):
                    if area["area"]:platform["zones"].setdefault(area["area"],True)
                base.update(set=platform,admins=[dict(id=x["id"],n=x["name"],r="Admin") for x in rows(db,"SELECT id,name FROM users WHERE role='admin' AND blocked=0")],
                    log=[dict(t=x["at"],a=x["action"]) for x in rows(db,"SELECT at,action FROM audit_log ORDER BY id DESC LIMIT 300")])
            return base
        if role=="partner" and path in ("/","/menu","/orders","/reviews","/profile","/offers","/ads","/staff","/help","/tools/inventory","/tools/scheduled-orders","/payouts","/tools/verification","/tools/handover","/tools/banking","/tools/reports","/tools/operations"):
            r,base=partner_base(db,u,restaurant_id);rid=r["id"]
            if path=="/":
                base["overviewStats"]=partner_overview(db,rid)
                base["orders"]=partner_orders_batch(db,rows(db,"SELECT * FROM orders WHERE restaurant_id=? AND status NOT IN ('delivered','rejected','cancelled') ORDER BY (status='placed') DESC,id DESC LIMIT 4",(rid,)))
            elif path in ("/offers","/ads","/staff"):
                k={"/offers":"offer","/ads":"ad","/staff":"staff"}[path]
                base[path[1:]]=[dict(**load(x["data"]),id=x["id"]) for x in rows(db,"SELECT id,data FROM restaurant_resources WHERE restaurant_id=? AND kind=? ORDER BY id",(rid,k))]
                if k=="ad":
                    base["dishes"]=[dict(id=x["id"],n=x["name"]) for x in rows(db,"SELECT id,data::jsonb->>'n' name FROM dishes WHERE restaurant_id=? AND deleted=0 ORDER BY id",(rid,))]
            elif path=="/help":base["tickets"]=tickets_for(db,u["id"],rid)
            return base
        if role=="rider" and path in ("/","/deliveries","/earnings","/incentives","/profile","/help","/tools/cash","/tools/payout","/tools/performance","/tools/navigation","/tools/proof","/tools/communication","/tools/documents","/tools/safety","/tools/shifts","/tools/notifications","/tools"):
            return rider_focus(db,u,path)
        if role=="customer":
            base=customer_base(db,u)
            addr=next((a for a in base["addresses"] if a["id"]==base["addressId"]),None)
            city=city or (addr or {}).get("city") or "Delhi NCR"
            uid=u["id"]; extra_ids=[cart_restaurant] if cart_restaurant else []
            # Older order detail links remain accessible without loading all history.
            if path.startswith("/orders/") and path[8:].isdigit() and len(path[8:])<=19 and int(path[8:])<=MAX_ID:
                order=one(db,"SELECT * FROM orders WHERE id=? AND customer_id=?",(int(path[8:]),uid))
                orders=[order] if order else []
                if order:extra_ids.append(load(order["payload"])["restaurantId"])
            elif path in ("/orders","/help","/account/services/receipts","/account/services/refunds","/account/services/security","/account/services/support-chat","/account/services/schedule","/account/services/group","/account/services/rewards"):
                orders=[] # independent, server-paginated history
            elif path in ("/","/search","/checkout") or path.startswith("/r/"):
                orders=rows(db,"SELECT * FROM orders WHERE customer_id=? AND status NOT IN ('delivered','cancelled','rejected') ORDER BY id DESC",(uid,))
            else:
                orders=rows(db,"SELECT * FROM orders WHERE customer_id=? ORDER BY id DESC",(uid,))
            if path.startswith("/r/"):extra_ids.append(path[3:])
            if path=="/account":
                extra_ids.extend(base["favourites"])
                extra_ids.extend(x.split(":",1)[0] for x in base["favouriteDishes"])
            if path=="/":
                base["pastRestaurantIds"]=[x["public_id"] for x in rows(db,"""SELECT DISTINCT r.public_id FROM orders o
                    JOIN restaurants r ON r.id=o.restaurant_id WHERE o.customer_id=? AND o.status NOT IN ('cancelled','rejected')
                    AND swad_city(r.profile::jsonb->>'city')=swad_city(?)""",(uid,city))]
            if path=="/account" or (path.startswith("/account/services") and path not in ("/account/services/receipts","/account/services/refunds","/account/services/security","/account/services/support-chat")):
                base["tickets"]=tickets_for(db,uid)
            base["orders"]=customer_orders_batch(db,orders)
            base["deliveryZones"]=[dict(area=z["area"],enabled=z["enabled"],radius=float(z["radius_km"]),minimum=rupees(z["minimum_paise"]))
                for z in rows(db,"SELECT area,enabled,radius_km,minimum_paise FROM delivery_zones WHERE city_key=swad_city(?)",(city,))]
            food_pref=one(db,"SELECT data FROM feature_preferences WHERE user_id=? AND scope='0' AND module='diet'",(uid,))
            base["foodPreference"]=load(food_pref["data"]) if food_pref else None
            base["legacyClosedZones"]=[k for k,v in settings(db)["zones"].items() if not v]
            base["catalogue"]=customer_catalogue(db,base,city,extra_ids,include_city=path in ("/","/account"))
            return base
        # Compatibility for analytics, finance and tools that still need complete
        # datasets. Never silently truncate historical reports.
        state=snapshot(db,u,role,restaurant_id)
        if role=="admin":state["pendingCounts"]=pending(db)
        if role=="partner":state.update(newOrderCount=sum(o["st"]=="placed" for o in state["orders"]),overviewStats=None)
        if role=="rider":state["earningsSummary"]=None
        return state

def descending_page(db,query,args,limit,cursor,project):
    records=rows(db,query+" ORDER BY id DESC LIMIT ?",(*args,limit+1))
    return page_result(records,limit,project,lambda r:str(r["id"]))

@router.get("/admin/restaurants/page")
def restaurants_page(request:Request,limit:Limit=25,cursor:Cursor=None,q:Search=None,status:Literal["pending","approved","suspended"]|None=None):
    after=decode(cursor)
    with transaction() as db:
        actor(db,request,"admin")
        conditions=["r.id<?"];args=[after or MAX_ID]
        if status:conditions.append("r.status=?");args.append(status)
        if q:conditions.append("position(? in lower(concat_ws(' ',r.profile::jsonb->>'name',r.profile::jsonb->>'area',r.profile::jsonb->>'city')))>0");args.append(q.strip().lower())
        result=rows(db,"SELECT r.* FROM restaurants r WHERE "+" AND ".join(conditions)+" ORDER BY id DESC LIMIT ?",(*args,limit+1))
        def project(items):
            if not items:return []
            stats={x["restaurant_id"]:x["rating"] for x in rows(db,"SELECT o.restaurant_id,avg(a.food) rating FROM orders o JOIN ratings a ON a.order_id=o.id WHERE o.restaurant_id=ANY(?) GROUP BY o.restaurant_id",([x["id"] for x in items],))}
            return [dict(id=r["id"],n=p["name"],area=p["area"]+", "+p["city"],status=r["status"],comm=r["commission"],
                fssai=bool(r["docs_checked"]),licenseNumber=p.get("fssaiNumber",""),rating=f'{stats[r["id"]]:.1f}' if r["id"] in stats else "New")
                for r in items for p in [load(r["profile"])]]
        return {**page_result(result,limit,project,lambda r:str(r["id"])),"counts":counts(db,"SELECT status key,count(*) n FROM restaurants GROUP BY status")}

@router.get("/admin/riders/page")
def riders_page(request:Request,limit:Limit=25,cursor:Cursor=None,q:Search=None,status:Literal["pending","verified","suspended"]|None=None,
                order_id:int|None=None):
    after=decode(cursor)
    with transaction() as db:
        actor(db,request,"admin");conditions=["r.user_id<?"];args=[after or MAX_ID]
        if status:conditions.append("r.kyc=?");args.append(status)
        if q:conditions.append("position(? in lower(concat_ws(' ',u.name,r.profile::jsonb->>'vehicle')))>0");args.append(q.strip().lower())
        if order_id is not None:
            o=one(db,"SELECT payload FROM orders WHERE id=?",(order_id,))
            if not o:raise HTTPException(404,"Order not found")
            conditions.extend(["r.online=1","r.kyc='verified'","u.blocked=0","swad_city(r.profile::jsonb->>'city')=swad_city(?)",
                "NOT EXISTS (SELECT 1 FROM orders o WHERE o.rider_id=r.user_id AND o.id<>? AND o.status NOT IN ('delivered','rejected','cancelled'))"])
            args.extend([load(o["payload"])["restaurantCity"],order_id])
        records=rows(db,"SELECT r.*,r.user_id id,u.name FROM rider_profiles r JOIN users u ON u.id=r.user_id WHERE "+" AND ".join(conditions)+" ORDER BY r.user_id DESC LIMIT ?",(*args,limit+1))
        def project(items):
            if not items:return []
            totals={x["rider_id"]:x["n"] for x in rows(db,"SELECT rider_id,count(*) n FROM orders WHERE status='delivered' AND rider_id=ANY(?) GROUP BY rider_id",([x["id"] for x in items],))}
            return [dict(id=r["id"],n=r["name"],veh=load(r["profile"])["vehicle"],kyc=r["kyc"],on=bool(r["online"]),cash=rupees(r["cash"]),
                docs="Verified by admin" if r["kyc"]=="verified" else "Review required",deliv=totals.get(r["id"],0)) for r in items]
        return {**page_result(records,limit,project,lambda r:str(r["id"])),"counts":counts(db,"SELECT kyc key,count(*) n FROM rider_profiles GROUP BY kyc") if order_id is None else {}}

@router.get("/admin/tickets/page")
def admin_tickets(request:Request,limit:Limit=25,cursor:Cursor=None,q:Search=None,status:Literal["open","resolved"]|None=None):
    after=decode(cursor)
    with transaction() as db:
        actor(db,request,"admin");conditions=["t.id<?"];args=[after or MAX_ID]
        if status:conditions.append("t.status=?");args.append(status)
        if q:
            conditions.append("""position(? in lower(concat_ws(' ',u.name,CASE u.role WHEN 'partner' THEN 'Restaurant' ELSE u.role END,t.subject,t.message,t.reply,t.id::text,t.order_id::text,t.restaurant_id::text)))>0""");args.append(q.strip().lower())
        records=rows(db,"SELECT t.*,u.name,u.role,rr.status release_status FROM tickets t JOIN users u ON u.id=t.user_id LEFT JOIN rider_release_requests rr ON rr.ticket_id=t.id WHERE "+" AND ".join(conditions)+" ORDER BY t.id DESC LIMIT ?",(*args,limit+1))
        return {**page_result(records,limit,lambda rs:[dict(id=t["id"],who={"partner":"Restaurant","rider":"Rider","customer":"Customer"}.get(t["role"],"Customer"),name=t["name"],msg=t["subject"]+": "+t["message"],orderId=t["order_id"],restaurantId=t["restaurant_id"],releaseStatus=t["release_status"],st=t["status"],at=t["at"],reply=t["reply"]) for t in rs],lambda r:str(r["id"])),
            "counts":counts(db,"SELECT status key,count(*) n FROM tickets GROUP BY status")}

@router.get("/partner/menu/page")
def partner_menu(request:Request,limit:Limit=25,cursor:Cursor=None,q:Search=None,section:Annotated[str|None,Query(max_length=100)]=None,
                 stock:Literal["in","out"]|None=None,restaurant_id:int|None=None):
    after=decode(cursor)
    with transaction() as db:
        u=actor(db,request,"partner");rid=own_restaurant(db,u,restaurant_id)["id"]
        conditions=["d.restaurant_id=?","d.deleted=0","d.id<?"];args=[rid,after or MAX_ID]
        if section is not None:conditions.append("coalesce(d.data::jsonb->>'sec','')=?");args.append(section)
        if stock:conditions.append("coalesce(d.data::jsonb->>'on','false')=?");args.append("true" if stock=="in" else "false")
        if q:conditions.append("position(? in lower(concat_ws(' ',d.data::jsonb->>'n',d.data::jsonb->>'desc',d.data::jsonb->>'sec')))>0");args.append(q.strip().lower())
        records=rows(db,"SELECT d.*,i.quantity,i.threshold FROM dishes d LEFT JOIN dish_inventory i ON i.dish_id=d.id WHERE "+" AND ".join(conditions)+" ORDER BY d.id DESC LIMIT ?",(*args,limit+1))
        def project(items):
            result=[]
            for x in items:
                raw=load(x["data"]);display=dish_photo(raw)
                result.append({**raw,"id":x["id"],"stock":x["quantity"],"lowStock":x["quantity"] is not None and x["quantity"]<=x["threshold"],"displayImg":display["img"],"imageSource":display["imageSource"]})
            return result
        totals=counts(db,"SELECT CASE WHEN data::jsonb->>'on'='true' THEN 'in' ELSE 'out' END key,count(*) n FROM dishes WHERE restaurant_id=? AND deleted=0 GROUP BY 1",(rid,))
        return {**page_result(records,limit,project,lambda r:str(r["id"])),"counts":totals}

@router.get("/partner/reviews/page")
def partner_reviews(request:Request,limit:Limit=25,cursor:Cursor=None,filter:Literal["all","unreplied","1","2","3","4","5"]="all",restaurant_id:int|None=None):
    after=decode(cursor)
    with transaction() as db:
        u=actor(db,request,"partner");rid=own_restaurant(db,u,restaurant_id)["id"]
        conditions=["o.restaurant_id=?","a.order_id<?"];args=[rid,after or MAX_ID]
        if filter=="unreplied":conditions.append("coalesce(a.reply,'')=''")
        elif filter!="all":conditions.append("a.food=?");args.append(int(filter))
        records=rows(db,"SELECT a.*,u.name FROM ratings a JOIN orders o ON o.id=a.order_id JOIN users u ON u.id=o.customer_id WHERE "+" AND ".join(conditions)+" ORDER BY a.order_id DESC LIMIT ?",(*args,limit+1))
        totals=counts(db,"SELECT a.food key,count(*) n FROM ratings a JOIN orders o ON o.id=a.order_id WHERE o.restaurant_id=? GROUP BY a.food",(rid,))
        return {**page_result(records,limit,lambda rs:[dict(r=v["food"],t=v["text"],cust=v["name"],oid=v["order_id"],reply=v["reply"]) for v in rs],lambda r:str(r["order_id"])),"counts":totals}

@router.post("/admin/background-jobs/{job_id}/retry")
def retry_job(job_id:int,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"admin")
        if not db.execute("""UPDATE background_jobs SET status='pending',attempts=0,available_at=?,finished_at=NULL,
            last_error=NULL,lease_token=NULL,lease_until=0 WHERE id=? AND status='dead' AND kind='maintenance'""",(now(),job_id)).rowcount:
            raise HTTPException(409,"Only a dead maintenance job can be retried")
        audit(db,u["id"],f"Retried maintenance job #{job_id}")
        return {"ok":True}
