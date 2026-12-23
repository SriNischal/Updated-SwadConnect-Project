"""Authenticated inbox and optional Firebase device registration."""
from fastapi import APIRouter, Request, Depends
from fastapi.responses import Response
from fastapi.security import HTTPBearer
from pydantic import BaseModel,Field
import json,re
from .db import *
from .security import actor,token_hash
from .api import throttle
from . import providers

router=APIRouter(tags=["Notifications and configuration"])
auth=[Depends(HTTPBearer(auto_error=False))]
def web_config():
    names={"apiKey":"FIREBASE_WEB_API_KEY","authDomain":"FIREBASE_AUTH_DOMAIN","projectId":"FIREBASE_PROJECT_ID","messagingSenderId":"FIREBASE_MESSAGING_SENDER_ID","appId":"FIREBASE_WEB_APP_ID"}
    return {k:providers.env(v) for k,v in names.items()}
def web_push_configured():
    return providers.push_enabled() and all(web_config().values()) and bool(providers.env("FIREBASE_VAPID_PUBLIC_KEY"))

@router.get("/integrations/status")
def integration_status():
    return {"payments":providers.razorpay_enabled(),"otp":providers.otp_enabled(),
            "routes":providers.maps_enabled(),"push":web_push_configured(),
            "firebase":web_config() if web_push_configured() else None,
            "vapidKey":providers.env("FIREBASE_VAPID_PUBLIC_KEY") if web_push_configured() else None}

@router.get("/notifications",dependencies=auth)
def inbox(request:Request):
    with transaction() as db:
        u=actor(db,request)
        return [dict(id=n["id"],title=n["title"],body=n["body"],at=n["at"],read=bool(n["read"])) for n in rows(db,"SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100",(u["id"],))]

@router.post("/notifications/read",dependencies=auth)
def mark_read(request:Request):
    with transaction(True) as db:
        u=actor(db,request);db.execute("UPDATE notifications SET read=1 WHERE user_id=?",(u["id"],))
        return {"ok":True}

class Device(BaseModel):
    token:str=Field(min_length=20,max_length=4096)

@router.post("/notifications/devices",dependencies=auth)
def register_device(body:Device,request:Request):
    throttle(request,"push-device",10)
    if not web_push_configured():
        from fastapi import HTTPException
        raise HTTPException(503,"Push notifications are not configured")
    with transaction(True) as db:
        u=actor(db,request);digest=token_hash(request.headers["Authorization"][7:])
        db.execute("INSERT INTO push_devices VALUES(?,?,?,?) ON CONFLICT(token) DO UPDATE SET user_id=excluded.user_id,session_digest=excluded.session_digest,created_at=excluded.created_at",(body.token,u["id"],digest,now()))
        return {"registered":True}

@router.post("/notifications/devices/remove",dependencies=auth)
def remove_device(body:Device,request:Request):
    with transaction(True) as db:
        u=actor(db,request);db.execute("DELETE FROM push_devices WHERE token=? AND user_id=?",(body.token,u["id"]))
        return {"ok":True}

@router.get("/notifications/firebase-sw.js",include_in_schema=False)
def service_worker():
    if not web_push_configured():return Response("/* Push not configured */",media_type="application/javascript",status_code=503)
    # Public Firebase Web config only, never credentials. Use a fixed official SDK version.
    config=json.dumps(web_config(),ensure_ascii=True).replace("<","\\u003c")
    script="""importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js','https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');
firebase.initializeApp("""+config+""");
firebase.messaging();
"""
    return Response(script,media_type="application/javascript",headers={"Service-Worker-Allowed":"/","Cache-Control":"no-store"})
