from contextlib import asynccontextmanager
import os
import asyncio
import logging
import time
import uuid
from starlette.concurrency import run_in_threadpool
from app.connected.rate_limit import check_ip
from contextlib import suppress
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.connected.api import router
from app.connected.auth_extensions import router as auth_extensions
from app.connected.payments import router as payments
from app.connected.tracking import router as tracking
from app.connected.notifications import router as notifications
from app.connected.workflows import router as workflows
from app.connected.db import initialize, shutdown, transaction, one
from app.connected.pagination import router as pagination
from app.connected.views import router as views
from app.connected.photos import router as photos
from app.connected.realtime import Hub, router as realtime
from app.connected.phase3 import router as phase3
from app.connected.customer_ops import router as customer_ops
from app.connected.partner_ops import router as partner_ops
from app.connected.rider_ops import router as rider_ops
from app.connected.admin_ops import router as admin_ops
from app.connected import cache
from app.connected.scale_config import postgis_enabled

@asynccontextmanager
async def lifespan(app):
    initialize()
    hub=Hub();app.state.realtime=hub
    task=asyncio.create_task(hub.listen())
    try:
        try:await asyncio.wait_for(hub.started.wait(),timeout=3)
        except asyncio.TimeoutError:pass  # polling fallback remains available
        yield
    finally:
        hub.stop.set()
        with suppress(asyncio.CancelledError):await task
        shutdown()

def create_app():
    app=FastAPI(title="SwadConnect Connected API",version="1.0.0",openapi_url="/api/v1/openapi.json",docs_url="/docs",lifespan=lifespan)
    origins=os.environ.get("SWAD_CORS_ORIGINS",",".join(f"http://{host}:{p}" for host in ("localhost","127.0.0.1") for p in range(5181,5185))).split(",")
    origins=[o.strip() for o in origins if o.strip()]
    app.state.allowed_origins=set(origins)
    app.add_middleware(CORSMiddleware,allow_origins=origins,allow_credentials=False,allow_methods=["GET","POST","OPTIONS"],allow_headers=["Authorization","Content-Type"])
    @app.middleware("http")
    async def no_cache(request:Request,call_next):
        start=time.perf_counter();rid=uuid.uuid4().hex
        api=request.url.path.startswith("/api/v1/")
        excluded=request.url.path.startswith(("/api/v1/food/","/api/v1/catalogue-images/")) or request.url.path=="/api/v1/payments/webhook"
        if api and not excluded and request.method in ("GET","POST") and not await run_in_threadpool(check_ip,request):
            response=JSONResponse({"detail":"Too many requests. Please retry shortly."},429,headers={"Retry-After":"60"})
        else:
            response=await call_next(request)
        response.headers["X-Request-ID"]=rid
        if api and not excluded:
            route=getattr(request.scope.get("route"),"path","unmatched")
            logging.getLogger("swad.api").info("request_id=%s method=%s route=%s status=%s duration_ms=%.1f",rid,request.method,route,response.status_code,(time.perf_counter()-start)*1000)
        if request.url.path.startswith("/api"):
            if request.url.path.startswith("/api/v1/food/") and response.status_code in (200,304):
                response.headers["Cache-Control"]="public, max-age=86400"
            elif not (request.url.path.startswith("/api/v1/catalogue-images/") and response.status_code==200):
                response.headers["Cache-Control"]="no-store"
            response.headers["X-Content-Type-Options"]="nosniff"
        return response
    @app.get("/health",tags=["Health"])
    def health():
        with transaction() as db: one(db,"SELECT 1")
        return {"status":"ok","database":"postgresql","environment":"local-connected","redis":cache.status(),"postgis":"enabled" if postgis_enabled() else "disabled","realtime":"listening" if app.state.realtime.connected else "fallback"}
    app.include_router(photos,prefix="/api/v1")
    app.include_router(pagination,prefix="/api/v1")
    app.include_router(views,prefix="/api/v1")
    app.include_router(phase3,prefix="/api/v1")
    app.include_router(customer_ops,prefix="/api/v1")
    app.include_router(partner_ops,prefix="/api/v1")
    app.include_router(rider_ops,prefix="/api/v1")
    app.include_router(admin_ops,prefix="/api/v1")
    app.include_router(realtime,prefix="/api/v1")
    app.include_router(router,prefix="/api/v1")
    for extension in (auth_extensions,payments,tracking,notifications,workflows):
        app.include_router(extension,prefix="/api/v1")
    food=Path(__file__).resolve().parents[2]/"apps"/"customer"/"public"/"food"
    if not food.exists():food=Path("/app/food")
    if food.exists():app.mount("/api/v1/food",StaticFiles(directory=food),name="sample-food")
    return app

app=create_app()
