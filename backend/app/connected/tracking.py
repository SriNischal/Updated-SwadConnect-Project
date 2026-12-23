"""Consent-driven foreground location sharing, scoped to an active assigned delivery."""
from fastapi import APIRouter, Request, Depends
from fastapi.security import HTTPBearer
from pydantic import BaseModel, Field
from .domain import *
from .security import actor
from .api import throttle
from . import providers
from threading import Lock
import time

router=APIRouter(tags=["Live delivery tracking"])
auth=[Depends(HTTPBearer(auto_error=False))]
FRESH_MS=120000
class Location(BaseModel):
    order_id:int=Field(gt=0)
    lat:float=Field(ge=-90,le=90,allow_inf_nan=False)
    lng:float=Field(ge=-180,le=180,allow_inf_nan=False)
    accuracy:float=Field(ge=0,le=5000,allow_inf_nan=False)

def authorized_order(db,u,oid):
    if u["role"] not in ("customer","rider","admin"):fail("Tracking is limited to the customer, assigned rider and operations",403)
    return order_by_id(db,oid,u,u["role"])

@router.post("/rider/location",dependencies=auth)
def location(body:Location,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"rider");o=authorized_order(db,u,body.order_id)
        if o["status"] in CLOSED or o["rider_stage"] not in ("toRest","atRest","picked","atCust"):fail("Location is permitted only during an active accepted delivery",409)
        last=one(db,"SELECT recorded_at FROM rider_locations WHERE order_id=?",(o["id"],))
        if last and now()-last["recorded_at"]<2000:return {"accepted":False,"message":"Location update throttled"}
        db.execute("INSERT INTO rider_locations VALUES(?,?,?,?,?,?) ON CONFLICT(order_id) DO UPDATE SET rider_id=excluded.rider_id,lat=excluded.lat,lng=excluded.lng,accuracy=excluded.accuracy,recorded_at=excluded.recorded_at",
                   (o["id"],u["id"],body.lat,body.lng,body.accuracy,now()))
        return {"accepted":True,"recordedAt":now()}

@router.post("/rider/location/{order_id}/stop",dependencies=auth)
def stop(order_id:int,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"rider");authorized_order(db,u,order_id)
        db.execute("DELETE FROM rider_locations WHERE order_id=? AND rider_id=?",(order_id,u["id"]))
        return {"ok":True}

def tracking_data(db,u,o):
    if o["status"] in CLOSED:
        return {"orderId":o["id"],"status":o["status"],"location":None,"pickup":None,"dropoff":None,"stage":o["rider_stage"]}
    p=load(o["payload"])
    pickup=p.get("restaurantCoordinates")
    if not pickup:pickup=load(restaurant(db,o["restaurant_id"])["profile"]).get("coordinates")
    # Never expose the rider/customer position to unrelated accounts or before assignment.
    l=one(db,"SELECT * FROM rider_locations WHERE order_id=? AND rider_id=? AND recorded_at>?",(o["id"],o["rider_id"],now()-FRESH_MS))
    return {"orderId":o["id"],"status":o["status"],"stage":o["rider_stage"],
            "location":dict(lat=l["lat"],lng=l["lng"],accuracy=l["accuracy"],recordedAt=l["recorded_at"]) if l else None,
            "pickup":pickup,"dropoff":p["address"].get("coordinates"),"routeEnabled":providers.maps_enabled()}

@router.get("/tracking/{order_id}",dependencies=auth)
def tracking(order_id:int,request:Request):
    with transaction() as db:
        u=actor(db,request);o=authorized_order(db,u,order_id)
        return tracking_data(db,u,o)

_cache={};_lock=Lock()
@router.get("/tracking/{order_id}/route",dependencies=auth)
def tracking_route(order_id:int,request:Request):
    throttle(request,"routes",12)
    with transaction() as db:
        u=actor(db,request);o=authorized_order(db,u,order_id)
        data=tracking_data(db,u,o)
    location=data["location"];target=data["dropoff"] if data["stage"] in ("picked","atCust") else data["pickup"]
    if not location or not target:fail("Fresh rider coordinates and a mapped destination are required",409)
    key=(order_id,data["stage"],round(location["lat"],3),round(location["lng"],3),target["lat"],target["lng"])
    with _lock:
        t=time.monotonic()
        for k,v in list(_cache.items()):
            if t-v[0]>60:del _cache[k]
        if key in _cache:return _cache[key][1]
    route=providers.route(location,target)
    with _lock:
        if len(_cache)<1000:_cache[key]=(time.monotonic(),route)
    return route
