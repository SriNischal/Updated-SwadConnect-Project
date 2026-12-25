"""Bounded keyset collection routes. All filters are applied before LIMIT and role scope is mandatory."""
import re
from typing import Annotated, Literal
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.security import HTTPBearer
from .db import one,rows,transaction,load,settings,now
from .domain import (IST,datetime,own_restaurant,restaurant_public_batch,customer_orders_batch,
                     partner_orders_batch,admin_orders_batch,rider_order,CLOSED)
from .security import actor
from .scale_config import postgis_enabled
from . import cache

router=APIRouter(tags=["Paginated collections"],dependencies=[Depends(HTTPBearer(auto_error=False))])
Limit=Annotated[int,Query(ge=1,le=100)]
Cursor=Annotated[str|None,Query(max_length=45)]
City=Annotated[str|None,Query(max_length=100)]
Search=Annotated[str|None,Query(max_length=100)]
Status=Literal["placed","accepted","ready","picked","delivered","rejected","cancelled"]
MAX_BIGINT=2**63-1

def decode(cursor,near=False):
    if cursor is None:return None
    pattern=r"[0-9]{1,19}:[0-9]{1,19}" if near else r"[0-9]{1,19}"
    if not re.fullmatch(pattern,cursor):raise HTTPException(422,"Invalid page cursor")
    values=tuple(map(int,cursor.split(":")))
    if any(x>MAX_BIGINT for x in values) or values[-1]<=0:raise HTTPException(422,"Invalid page cursor")
    return values if near else values[0]

def page_result(records,limit,project,cursor_value):
    more=len(records)>limit
    kept=records[:limit]
    return {"items":project(kept),"hasMore":more,"nextCursor":cursor_value(kept[-1]) if more else None}

@router.get("/customer/catalogue/page")
def catalogue_page(request:Request,city:City=None,q:Search=None,limit:Limit=25,cursor:Cursor=None,
                   lat:Annotated[float|None,Query(ge=-90,le=90,allow_inf_nan=False)]=None,
                   lng:Annotated[float|None,Query(ge=-180,le=180,allow_inf_nan=False)]=None,
                   radius_km:Annotated[float|None,Query(gt=0,le=100,allow_inf_nan=False)]=None):
    near=lat is not None and lng is not None
    if (lat is None)!=(lng is None) or (near and not city) or (radius_km is not None and not near):
        raise HTTPException(422,"For nearby discovery provide city, lat and lng together")
    after=decode(cursor,near)
    params=[city,q,limit,cursor,lat,lng,radius_km,postgis_enabled()]
    epoch=cache.generation() if not near else None
    # Do not cache exact-coordinate requests, preventing a high-cardinality location cache.
    with transaction() as db:
        actor(db,request,"customer")
        if not near:
            saved=cache.get("catalogue-page",params,epoch)
            if saved is not None:return saved
        clauses=["r.status='approved'","r.accepting=1","r.day_off IS DISTINCT FROM ?"]
        args=[datetime.now(IST).date().isoformat()]
        if city:
            clauses.append("swad_city(r.profile::jsonb->>'city')=swad_city(?)");args.append(city)
        if q and q.strip():
            # Literal substring; wildcards have no special meaning.
            v=q.strip().lower()
            clauses.append("""(position(? in lower(concat_ws(' ',r.profile::jsonb->>'name',r.profile::jsonb->>'cuisines')))>0
                OR EXISTS (SELECT 1 FROM dishes d LEFT JOIN dish_inventory i ON i.dish_id=d.id
                WHERE d.restaurant_id=r.id AND d.deleted=0 AND (i.quantity IS NULL OR i.quantity>0)
                AND d.data::jsonb->>'on'='true' AND position(? in lower(d.data::jsonb->>'n'))>0))""")
            args.extend([v,v])
        if near:
            radius=min(radius_km or 100,settings(db)["radius"])*1000
            if postgis_enabled():
                # Index-assisted radius filter; use sphere for consistency with application straight-line distance.
                point="ST_SetSRID(ST_MakePoint(?,?),4326)::geography"
                dist=f"ST_Distance(swad_rest_point(r.profile),{point},false)"
                clauses.append(f"ST_DWithin(swad_rest_point(r.profile),{point},?,false)")
                args.extend([lng,lat,radius]); distargs=[lng,lat]
            else:
                # Exact SQL fallback scans eligible city candidates; no PostGIS dependency.
                latcol="(r.profile::jsonb#>>'{coordinates,lat}')::double precision"
                lngcol="(r.profile::jsonb#>>'{coordinates,lng}')::double precision"
                clauses.extend([f"{latcol} BETWEEN -90 AND 90",f"{lngcol} BETWEEN -180 AND 180"])
                dist=f"6371000*2*asin(sqrt(least(1.0,greatest(0.0,power(sin(radians({latcol}-?)/2),2)+cos(radians(?))*cos(radians({latcol}))*power(sin(radians({lngcol}-?)/2),2)))))"
                distargs=[lat,lat,lng]
            sql="SELECT * FROM (SELECT r.*,round("+dist+")::bigint AS distance_m FROM restaurants r WHERE "+" AND ".join(clauses)+") eligible WHERE distance_m<=?"
            allargs=distargs+args+[round(radius)]
            if after is not None:sql+=" AND (distance_m,id)>(?,?)";allargs.extend(after)
            records=rows(db,sql+" ORDER BY distance_m,id LIMIT ?",(*allargs,limit+1))
            def project(rs):
                items=restaurant_public_batch(db,rs)
                for item,row in zip(items,rs):item["distanceKm"]=row["distance_m"]/1000
                return items
            return page_result(records,limit,project,lambda r:f'{r["distance_m"]}:{r["id"]}')
        if after is not None:clauses.append("r.id>?");args.append(after)
        records=rows(db,"SELECT r.* FROM restaurants r WHERE "+" AND ".join(clauses)+" ORDER BY r.id LIMIT ?",(*args,limit+1))
        result=page_result(records,limit,lambda rs:restaurant_public_batch(db,rs),lambda r:str(r["id"]))
    cache.put("catalogue-page",params,result,epoch)
    return result

@router.get("/customer/orders/page")
def customer_orders(request:Request,limit:Limit=25,cursor:Cursor=None,status:Status|None=None,
                    group:Literal["active","delivered","cancelled","scheduled"]|None=None):
    return order_page(request,"customer",limit,cursor,status,group=group)

@router.get("/partner/orders/page")
def partner_orders(request:Request,limit:Limit=25,cursor:Cursor=None,status:Status|None=None,restaurant_id:int|None=None,
                   group:Literal["new","kitchen","ready","way","done","cancel"]|None=None,
                   q:Search=None,customer:Search=None,period:Literal["today","week"]|None=None):
    return order_page(request,"partner",limit,cursor,status,restaurant_id,q=q,group=group,customer=customer,period=period)

@router.get("/admin/orders/page")
def admin_orders(request:Request,limit:Limit=25,cursor:Cursor=None,status:Status|None=None,q:Search=None):
    return order_page(request,"admin",limit,cursor,status,q=q)

@router.get("/rider/deliveries/page")
def rider_deliveries(request:Request,limit:Limit=25,cursor:Cursor=None,status:Status|None=None,
                     history:Literal["all","done","rejected"]|None=None,q:Search=None):
    return order_page(request,"rider",limit,cursor,status,q=q,history=history)

def order_page(request,role,limit,cursor,status,restaurant_id=None,q=None,group=None,customer=None,period=None,history=None):
    after=decode(cursor)
    with transaction() as db:
        u=actor(db,request,role);uid=u["id"];clauses=["TRUE"];args=[]
        if role=="customer":clauses.append("o.customer_id=?");args.append(uid)
        elif role=="partner":clauses.append("o.restaurant_id=?");args.append(own_restaurant(db,u,restaurant_id)["id"])
        elif role=="rider":
            clauses.append("""((o.rider_id=? AND o.status NOT IN ('cancelled','rejected')) OR
              (o.rider_id IS DISTINCT FROM ? AND EXISTS (SELECT 1 FROM delivery_rejections d WHERE d.order_id=o.id AND d.rider_id=?)))""")
            args.extend([uid,uid,uid])
        # Counts describe all owned results, never a sampled page. Rider
        # rejections are per-rider records, not global order rejection status.
        base=" AND ".join(clauses);baseargs=list(args)
        if role=="rider":
            buckets=rows(db,"SELECT CASE WHEN o.rider_id IS DISTINCT FROM ? THEN 'rejected' WHEN o.status='delivered' THEN 'done' ELSE 'active' END key,count(*) n FROM orders o WHERE "+base+" GROUP BY 1",(uid,*baseargs))
        else:
            buckets=rows(db,"SELECT o.status key,count(*) n FROM orders o WHERE "+base+" GROUP BY o.status",baseargs)
        totals={r["key"]:r["n"] for r in buckets};totals["all"]=sum(totals.values())
        if role=="customer":
            totals["active"]=sum(totals.get(k,0) for k in ("placed","accepted","ready","picked"))
            totals["cancelled"]=totals.get("cancelled",0)+totals.get("rejected",0)
        elif role=="rider" and history is not None:
            totals["all"]=totals.get("done",0)+totals.get("rejected",0)
        if after is not None:clauses.append("o.id<?");args.append(after)
        if status:clauses.append("o.status=?");args.append(status)
        if group:
            statuses={"new":["placed"],"kitchen":["accepted"],"ready":["ready"],"way":["picked"],
                "done":["delivered"],"cancel":["rejected","cancelled"],"active":["placed","accepted","ready","picked"],
                "delivered":["delivered"],"cancelled":["rejected","cancelled"],"scheduled":[]}[group]
            clauses.append("o.status=ANY(?)");args.append(statuses)
        if history:
            if history=="done":clauses.append("(o.rider_id=? AND o.status='delivered')");args.append(uid)
            elif history=="rejected":clauses.append("o.rider_id IS DISTINCT FROM ?");args.append(uid)
            else:clauses.append("(o.rider_id IS DISTINCT FROM ? OR o.status='delivered')");args.append(uid)
        if customer:clauses.append("position(? in lower(o.payload::jsonb->>'customerName'))>0");args.append(customer.strip().lower())
        if period:clauses.append("o.created_at>?");args.append(now()-(86400000 if period=="today" else 7*86400000))
        if q and q.strip():
            v=q.strip().lower().lstrip("#")
            if role=="rider":
                # Search only the locality/restaurant fields visible to this rider;
                # never let rejected jobs probe a customer's full address.
                clauses.append("position(? in lower(concat_ws(' ',o.id::text,o.payload::jsonb->>'restaurantName',o.payload::jsonb->>'restaurantStreet',o.payload::jsonb->>'restaurantArea',o.payload::jsonb->>'restaurantCity',o.payload::jsonb#>>'{address,area}',o.payload::jsonb#>>'{address,city}',CASE WHEN o.rider_id=? THEN o.payload::jsonb#>>'{address,line}' ELSE '' END)))>0")
                args.extend([v,uid])
            elif role=="partner":
                clauses.append("position(? in lower(concat_ws(' ',o.id::text,o.payload::jsonb->>'customerName',o.payload::jsonb->>'lines')))>0");args.append(v)
            else:
                clauses.append("(position(? in o.id::text)>0 OR position(? in lower(o.payload::jsonb->>'customerName'))>0 OR position(? in lower(o.payload::jsonb->>'restaurantName'))>0)")
                args.extend([v,v,v])
        rs=rows(db,"SELECT o.* FROM orders o WHERE "+" AND ".join(clauses)+" ORDER BY o.id DESC LIMIT ?",(*args,limit+1))
        def project(items):
            if role=="customer":
                data=customer_orders_batch(db,items)
                if not items:return data
                # Photos for the visible page only (not entire account history).
                rests=restaurant_public_batch(db,rows(db,"SELECT * FROM restaurants WHERE status='approved' AND id=ANY(?)",(list({x["restaurant_id"] for x in items}),)))
                photos={r["id"]:r for r in rests}
                for item in data:
                    r=photos.get(item["restaurantId"])
                    if r:item.update(restaurantImage=r["img"],restaurantImageSource=r["imageSource"])
                return data
            if role=="partner":return partner_orders_batch(db,items)
            if role=="rider":
                released={x["order_id"] for x in rows(db,"SELECT order_id FROM rider_release_requests WHERE rider_id=? AND status='approved' AND order_id=ANY(?)",(uid,[o["id"] for o in items]))} if items else set()
                return [dict(rider_order(o,uid,o["rider_id"]==uid,o["rider_id"]!=uid),assignmentReleased=o["id"] in released) for o in items]
            data=admin_orders_batch(db,items)
            riders={r["id"]:r["name"] for r in rows(db,"SELECT id,name FROM users WHERE id=ANY(?)",(list({o["rider_id"] for o in items if o["rider_id"]}),))} if items else {}
            for item,o in zip(data,items):
                item.update(restaurantName=load(o["payload"])["restaurantName"],riderName=riders.get(o["rider_id"]))
            return data
        return {**page_result(rs,limit,project,lambda r:str(r["id"])),"counts":totals}

@router.get("/admin/customers/page")
def admin_customers(request:Request,limit:Limit=25,cursor:Cursor=None,q:Search=None,status:Literal["active","blocked"]|None=None):
    after=decode(cursor)
    with transaction() as db:
        actor(db,request,"admin")
        clauses=["role='customer'","id<?"];args=[after or MAX_BIGINT]
        if status:clauses.append("blocked=?");args.append(1 if status=="blocked" else 0)
        if q:clauses.append("position(? in lower(name))>0");args.append(q.strip().lower())
        rs=rows(db,"SELECT id,name,blocked FROM users WHERE "+" AND ".join(clauses)+" ORDER BY id DESC LIMIT ?",(*args,limit+1))
        def project(items):
            if not items:return []
            agg={r["customer_id"]:r for r in rows(db,"""SELECT customer_id,count(*) n,
              coalesce(sum((payload::jsonb#>>'{bill,total}')::numeric) FILTER (WHERE status='delivered'),0) spend
              FROM orders WHERE customer_id=ANY(?) GROUP BY customer_id""",([x["id"] for x in items],))}
            return [dict(id=u["id"],n=u["name"],blocked=bool(u["blocked"]),orders=agg.get(u["id"],{}).get("n",0),
                         spend=float(agg.get(u["id"],{}).get("spend",0))) for u in items]
        totals={"blocked" if r["blocked"] else "active":r["n"] for r in rows(db,"SELECT blocked,count(*) n FROM users WHERE role='customer' GROUP BY blocked")}
        totals["all"]=sum(totals.values())
        return {**page_result(rs,limit,project,lambda r:str(r["id"])),"counts":totals}

@router.get("/admin/background-jobs")
def background_jobs(request:Request):
    with transaction() as db:
        actor(db,request,"admin")
        return {"counts":{r["status"]:r["n"] for r in rows(db,"SELECT status,count(*) n FROM background_jobs GROUP BY status")},
                "recent":rows(db,"SELECT id,kind,status,attempts,created_at,finished_at,last_error FROM background_jobs ORDER BY id DESC LIMIT 25")}
