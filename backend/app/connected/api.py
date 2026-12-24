"""Connected FastAPI routes. Browser clients use role-scoped state + named commands."""
from typing import Literal, Any
from collections import defaultdict, deque
from threading import Lock
import time
from fastapi import APIRouter, HTTPException, Request, Query, Depends
from fastapi.security import HTTPBearer
from pydantic import BaseModel, Field
from .domain import *
from .actions import *
from .security import actor, session, verify_password, token_hash, create_user
from .dish_images import dish_photo

router=APIRouter()
bearer=Depends(HTTPBearer(auto_error=False))
Role=Literal["partner","admin","customer","rider"]


class Register(BaseModel):
    role: Literal["partner","customer","rider"]
    email: str=Field(max_length=254)
    password: str=Field(min_length=8,max_length=128)
    name: str=Field(min_length=1,max_length=100)
    restaurant_name: str=Field(default="",max_length=120)


class Login(BaseModel):
    role: Role
    email: str=Field(max_length=254)
    password: str=Field(max_length=128)


class Command(BaseModel):
    args: list[Any]=Field(default_factory=list,max_length=6)
    restaurant_id: int|None=None
    return_state: bool=True


def provision(db,u,restaurant_name=""):
    if u["role"]=="partner":create_restaurant(db,u,restaurant_name or (u["name"]+"'s kitchen"))
    elif u["role"]=="rider":
        p={**DEFAULT_RIDER,"name":u["name"]}
        db.execute("INSERT INTO rider_profiles(user_id,profile,docs) VALUES(?,?,?)",(u["id"],dump(p),dump({k:0 for k in DOCS})))
    elif u["role"]=="customer":db.execute("INSERT INTO customer_profiles(user_id) VALUES(?)",(u["id"],))


_limit=defaultdict(deque);_lock=Lock()
def throttle(request,key,max_count=15):
    ip=request.client.host if request.client else "unknown"
    with _lock:
        k=(ip,key);q=_limit[k];t=time.monotonic()
        while q and q[0]<t-60:q.popleft()
        if len(q)>=max_count:raise HTTPException(429,"Too many requests. Wait one minute.")
        q.append(t)
        if len(_limit)>5000:
            for x in list(_limit):
                if not _limit[x] or _limit[x][-1]<t-60:del _limit[x]


@router.post("/auth/register",tags=["Authentication"],status_code=201)
def register(body:Register,request:Request):
    throttle(request,"register",10)
    with transaction(True) as db:
        u=create_user(db,body.email,body.name,body.password,body.role)
        provision(db,u,body.restaurant_name)
        return session(db,u)


@router.post("/auth/login",tags=["Authentication"])
def login(body:Login,request:Request):
    throttle(request,"login",30)
    with transaction(True) as db:
        u=one(db,"SELECT * FROM users WHERE lower(email)=?",(body.email.strip().lower(),))
        if not u or u["blocked"] or u["role"]!=body.role or not verify_password(body.password,u["password"]):
            raise HTTPException(401,"Incorrect credentials or account unavailable")
        return session(db,u)


@router.get("/auth/me",tags=["Authentication"],dependencies=[bearer])
def me(request:Request):
    with transaction() as db:
        u=actor(db,request)
        return dict(id=u["id"],name=u["name"],email=u["email"],role=u["role"])


@router.post("/auth/logout",tags=["Authentication"],dependencies=[bearer])
def logout(request:Request):
    with transaction(True) as db:
        actor(db,request)
        db.execute("DELETE FROM push_devices WHERE session_digest=?",(token_hash(request.headers["Authorization"][7:]),))
        db.execute("DELETE FROM sessions WHERE digest=?",(token_hash(request.headers["Authorization"][7:]),))
        return {"ok":True}


@router.get("/customer/restaurants",tags=["Discovery"],dependencies=[bearer])
def restaurants(request:Request,city:str|None=None, q:str|None=None):
    with transaction() as db:
        actor(db,request,"customer")
        data=catalogue(db)
        if city:data=[r for r in data if same(r["city"],city)]
        if q:
            v=q.casefold()
            data=[r for r in data if v in (r["name"]+" "+" ".join(r["cuisines"])+" "+" ".join(d["name"] for d in r["menu"])).casefold()]
        return data


@router.get("/customer/restaurants/{restaurant_id}",tags=["Discovery"],dependencies=[bearer])
def get_restaurant(restaurant_id:str,request:Request):
    with transaction() as db:
        actor(db,request,"customer")
        r=restaurant(db,restaurant_id,public=True)
        if not open_restaurant(r):fail("Restaurant not available",404)
        return restaurant_public(db,r)


@router.post("/customer/cart/quote",tags=["Checkout"],dependencies=[bearer])
def quote(body:dict,request:Request):
    with transaction() as db:
        u=actor(db,request,"customer")
        r,addr,lines,bill,km=price_quote(db,u,body)
        return {"bill":bill,"lines":lines,"distanceKm":km}


@router.post("/customer/orders",tags=["Checkout"],status_code=201,dependencies=[bearer])
def order_create(body:dict,request:Request):
    with transaction(True) as db:
        u=actor(db,request,"customer")
        oid=place(db,u,body)
        return customer_order(db,order_by_id(db,oid,u,"customer"))


@router.get("/customer/orders",tags=["Checkout"],dependencies=[bearer])
def orders_list(request:Request):
    with transaction() as db:
        u=actor(db,request,"customer")
        return customer_orders_batch(db,rows(db,"SELECT * FROM orders WHERE customer_id=? ORDER BY id DESC",(u["id"],)))


@router.get("/customer/orders/{order_id}",tags=["Checkout"],dependencies=[bearer])
def orders_get(order_id:int,request:Request):
    with transaction() as db:
        u=actor(db,request,"customer")
        return customer_order(db,order_by_id(db,order_id,u,"customer"))


@router.get("/{role}/state",tags=["Applications"],dependencies=[bearer])
def get_state(role:Role,request:Request,restaurant_id:int|None=Query(None)):
    with transaction() as db:
        u=actor(db,request,role)
        return snapshot(db,u,role,restaurant_id)


@router.post("/{role}/actions/{action}",tags=["Applications"],dependencies=[bearer])
def command(role:Role,action:str,body:Command,request:Request):
    arity=ARITIES[role].get(action)
    if arity is None:fail("Unknown action",404)
    if len(body.args)!=arity:fail("Invalid command arguments")
    error=None;result=None
    with transaction(True) as db:
        u=actor(db,request,role)
        selected=body.restaurant_id
        if role=="partner":
            if action=="createRestaurant":
                selected=create_restaurant(db,u,body.args[0]);result=selected
            else: result=partner_action(db,u,own_restaurant(db,u,selected),action,body.args)
        elif role=="admin":result=admin_action(db,u,action,body.args)
        elif role=="rider":result=rider_action(db,u,action,body.args)
        else:result=customer_action(db,u,action,body.args)
        if isinstance(result,dict) and result.get("error"):
            error=result["error"];state=None
        else:state=snapshot(db,u,role,selected) if body.return_state else None
    if error:fail(error,409)
    return {"state":state,"result":result,"restaurantId":selected if role=="partner" else None}


# Conventional collection paths useful for API consumers; the UI uses /state.
@router.get("/admin/restaurants",tags=["Admin"],dependencies=[bearer])
def admin_restaurants(request:Request):
    with transaction() as db:
        u=actor(db,request,"admin");return snapshot(db,u,"admin")["rests"]


@router.get("/admin/orders",tags=["Admin"],dependencies=[bearer])
def admin_orders(request:Request):
    with transaction() as db:
        actor(db,request,"admin");return admin_orders_batch(db,rows(db,"SELECT * FROM orders ORDER BY id DESC"))


@router.get("/admin/dashboard",tags=["Admin"],dependencies=[bearer])
def admin_dashboard(request:Request):
    with transaction() as db:
        actor(db,request,"admin")
        return one(db,"""SELECT (SELECT count(*) FROM orders) AS orders,
            (SELECT count(*) FROM restaurants) AS restaurants,
            (SELECT count(*) FROM rider_profiles) AS riders,
            (SELECT count(*) FROM users WHERE role='customer') AS customers,
            (SELECT count(*) FROM orders WHERE status NOT IN ('delivered','cancelled','rejected')) AS "activeOrders" """)


@router.get("/partner/orders",tags=["Partner"],dependencies=[bearer])
def partner_orders(request:Request,restaurant_id:int|None=None):
    with transaction() as db:
        u=actor(db,request,"partner");r=own_restaurant(db,u,restaurant_id);return partner_orders_batch(db,rows(db,"SELECT * FROM orders WHERE restaurant_id=? ORDER BY id",(r["id"],)))


class DishPhotoPreview(BaseModel):
    name: str=Field(default="",max_length=150)
    section: str=Field(default="",max_length=100)
    veg: bool=False


class PhotoPreviewBatch(BaseModel):
    dishes: list[DishPhotoPreview]=Field(max_length=500)


@router.post("/partner/menu/photo-matches",tags=["Partner"],dependencies=[bearer])
def preview_dish_photos(body:PhotoPreviewBatch,request:Request):
    with transaction() as db:
        actor(db,request,"partner")
    return {"items":[dish_photo({"n":d.name,"sec":d.section,"veg":d.veg}) for d in body.dishes]}


@router.get("/partner/menu/dishes",tags=["Partner"],dependencies=[bearer])
def partner_dishes(request:Request,restaurant_id:int|None=None):
    with transaction() as db:
        u=actor(db,request,"partner");return snapshot(db,u,"partner",restaurant_id)["dishes"]


@router.get("/rider/requests",tags=["Rider"],dependencies=[bearer])
def rider_requests(request:Request):
    with transaction() as db:
        u=actor(db,request,"rider");return [o for o in snapshot(db,u,"rider")["orders"] if o["st"]=="req"]


@router.get("/rider/deliveries",tags=["Rider"],dependencies=[bearer])
def rider_deliveries(request:Request):
    with transaction() as db:
        u=actor(db,request,"rider");return snapshot(db,u,"rider")["orders"]
