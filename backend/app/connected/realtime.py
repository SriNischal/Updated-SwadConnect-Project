"""Authenticated scoped WebSocket invalidation using one PostgreSQL LISTEN per API process.

NOTIFY carries only audience metadata after commit. Clients fetch authorized HTTP state;
events are not a durable message history and never contain personal/financial payloads.
"""
import asyncio
import json
import logging
from collections import defaultdict
from contextlib import suppress
from threading import Event
import psycopg
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException
from starlette.concurrency import run_in_threadpool
from .db import database_url,transaction,one,load,now
from .security import token_hash
from . import cache
from .rate_limit import setting

router=APIRouter()
log=logging.getLogger("swad.realtime")

class Hub:
    def __init__(self):
        self.groups=defaultdict(set)
        self.connected=False
        self.started=asyncio.Event()
        self.stop=Event()
        self.open_count=0
        self.users=defaultdict(int)

    def admit(self):
        if self.open_count>=setting("SWAD_WS_MAX_CONNECTIONS",2000):return False
        self.open_count+=1;return True

    def admit_user(self,key):
        if self.users[key]>=setting("SWAD_WS_MAX_PER_USER",5):return False
        self.users[key]+=1;return True

    def release_user(self,key):
        if key is None:return
        self.users[key]-=1
        if self.users[key]<=0:self.users.pop(key,None)

    def subscribe(self,keys,q):
        for key in keys:self.groups[key].add(q)

    def unsubscribe(self,keys,q):
        for key in keys:
            self.groups[key].discard(q)
            if not self.groups[key]:self.groups.pop(key,None)

    def publish(self,keys,event):
        for q in set().union(*(self.groups.get(k,set()) for k in keys)):
            self.offer(q,event)

    @staticmethod
    def offer(q,event):
        # Coalesce; missed hints are harmless because the periodic fallback refreshes.
        # At most one identical pending hint; the eight-slot queue is bounded.
        if event=="ready" or event=="fallback":
            # Connectivity state wins over old invalidations.
            while not q.empty():q.get_nowait()
        # Check only public asyncio.Queue APIs, keep a tiny fixed local buffer.
        pending=[]
        while not q.empty():pending.append(q.get_nowait())
        if event not in pending and len(pending)<q.maxsize:pending.append(event)
        elif event not in pending and q.maxsize==0:pending.append(event)
        for item in pending:q.put_nowait(item)

    def broadcast(self,event):
        for q in set().union(*self.groups.values()):self.offer(q,event)

    def _ready(self):
        self.connected=True;self.started.set();self.broadcast("ready")

    def _down(self):
        self.connected=False;self.broadcast("fallback")

    def _event(self,event,schema):
        if event.get("schema")!=schema:return
        role=event.get("role");uid=event.get("uid")
        if uid is not None:keys=[(role,"user",uid)]
        elif role=="rider" and event.get("city"):keys=[(role,"city",event["city"])]
        elif role=="admin":keys=[("admin","all",None)]
        else:return
        self.publish(keys,"tracking_changed" if event.get("kind")=="tracking" else "state_changed")

    def _listen_thread(self,loop):
        # One dedicated blocking connection works with Windows' default Proactor event loop too.
        # The notification generator blocks on the socket, not on an API connection-pool slot.
        while not self.stop.is_set():
            try:
                with psycopg.connect(database_url(),autocommit=True,connect_timeout=5) as conn:
                    schema=conn.execute("SELECT current_schema()").fetchone()[0]
                    conn.execute("LISTEN swad_changes")
                    loop.call_soon_threadsafe(self._ready)
                    while not self.stop.is_set():
                        for n in conn.notifies(timeout=1):
                            if self.stop.is_set():break
                            try:event=json.loads(n.payload)
                            except ValueError:continue
                            if isinstance(event,dict):
                                if event.get("schema")==schema and event.get("role")=="catalogue":
                                    cache.invalidate_catalogue()
                                else:loop.call_soon_threadsafe(self._event,event,schema)
            except Exception as exc:
                log.warning("Realtime listener disconnected (%s); retrying",type(exc).__name__)
            finally:
                loop.call_soon_threadsafe(self._down)
            self.stop.wait(2)

    async def listen(self):
        await asyncio.to_thread(self._listen_thread,asyncio.get_running_loop())


def session_keys(token):
    with transaction() as db:
        u=one(db,"""SELECT u.id,u.role FROM sessions s JOIN users u ON u.id=s.user_id
                    WHERE s.digest=? AND s.expires>? AND u.blocked=0""",(token_hash(token),now()))
        if not u:return None
        role=u["role"];uid=u["id"]
        keys={(role,"user",uid)}
        if role=="admin":keys.add((role,"all",None))
        if role=="rider":
            r=one(db,"SELECT swad_city(profile::jsonb->>'city') city FROM rider_profiles WHERE user_id=? AND online=1 AND kyc='verified'",(uid,))
            if r and r["city"]:keys.add((role,"city",r["city"]))
        return role,keys

@router.websocket("/events/ws")
async def events(websocket:WebSocket):
    # Cross-origin WebSocket requests do not pass HTTP CORS middleware.
    origin=websocket.headers.get("origin")
    if origin and origin not in websocket.app.state.allowed_origins:
        await websocket.close(code=1008);return
    hub=websocket.app.state.realtime
    if not hub.admit():
        await websocket.close(code=1013);return
    await websocket.accept()
    q=asyncio.Queue(maxsize=8)
    keys=set();receiver=None;next_event=None;user_key=None
    try:
        # Auth via first frame, never a query-string token; short timeout for idle unauthenticated clients.
        raw=await asyncio.wait_for(websocket.receive_text(),timeout=5)
        if len(raw)>512:await websocket.close(code=1008);return
        auth=json.loads(raw)
        if not isinstance(auth,dict) or auth.get("type")!="auth" or not isinstance(auth.get("token"),str) or not 1<=len(auth["token"])<=128:
            await websocket.close(code=1008);return
        token=auth["token"]
        identity=await run_in_threadpool(session_keys,token)
        if not identity or identity[0]!=auth.get("role"):
            await websocket.close(code=1008);return
        role,keys=identity
        candidate=next(k for k in keys if k[1]=="user")
        if not hub.admit_user(candidate):
            keys=set();await websocket.close(code=1013);return
        user_key=candidate;hub.subscribe(keys,q)
        await websocket.send_json({"type":"ready" if hub.connected else "fallback"})
        loop=asyncio.get_running_loop();deadline=loop.time()+25
        receiver=asyncio.create_task(websocket.receive())
        next_event=asyncio.create_task(q.get())
        while True:
            done,_=await asyncio.wait([receiver,next_event],timeout=max(0,deadline-loop.time()),return_when=asyncio.FIRST_COMPLETED)
            if receiver in done:
                # No post-auth commands or client-controlled subscriptions.
                if receiver.result()["type"]!="websocket.disconnect":await websocket.close(code=1008)
                return
            if loop.time()>=deadline:
                identity=await run_in_threadpool(session_keys,token)
                if not identity or identity[0]!=role:
                    await websocket.close(code=1008);return
                hub.unsubscribe(keys,q);keys=identity[1];hub.subscribe(keys,q)
                deadline=loop.time()+25
                await websocket.send_json({"type":"heartbeat"})
            if next_event in done:
                await asyncio.wait_for(websocket.send_json({"type":next_event.result()}),timeout=5)
                next_event=asyncio.create_task(q.get())
    except (WebSocketDisconnect, asyncio.TimeoutError, ValueError, TypeError, HTTPException):
        with suppress(RuntimeError,WebSocketDisconnect):await websocket.close(code=1008)
    finally:
        hub.unsubscribe(keys,q)
        hub.release_user(user_key);hub.open_count-=1
        for task in (receiver,next_event):
            if task:
                task.cancel()
                with suppress(asyncio.CancelledError,WebSocketDisconnect):await task
