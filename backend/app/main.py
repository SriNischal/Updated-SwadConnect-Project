from contextlib import asynccontextmanager
import os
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

@asynccontextmanager
async def lifespan(app):
    initialize()
    try:yield
    finally:shutdown()

def create_app():
    app=FastAPI(title="SwadConnect Connected API",version="1.0.0",openapi_url="/api/v1/openapi.json",docs_url="/docs",lifespan=lifespan)
    origins=os.environ.get("SWAD_CORS_ORIGINS",",".join(f"http://{host}:{p}" for host in ("localhost","127.0.0.1") for p in range(5181,5185))).split(",")
    app.add_middleware(CORSMiddleware,allow_origins=origins,allow_credentials=False,allow_methods=["GET","POST","OPTIONS"],allow_headers=["Authorization","Content-Type"])
    @app.middleware("http")
    async def no_cache(request:Request,call_next):
        response=await call_next(request)
        if request.url.path.startswith("/api"):
            response.headers["Cache-Control"]="no-store"
            response.headers["X-Content-Type-Options"]="nosniff"
        return response
    @app.get("/health",tags=["Health"])
    def health():
        with transaction() as db: one(db,"SELECT 1")
        return {"status":"ok","database":"postgresql","environment":"local-connected"}
    app.include_router(router,prefix="/api/v1")
    for extension in (auth_extensions,payments,tracking,notifications,workflows):
        app.include_router(extension,prefix="/api/v1")
    food=Path(__file__).resolve().parents[2]/"apps"/"customer"/"public"/"food"
    if not food.exists():food=Path("/app/food")
    if food.exists():app.mount("/api/v1/food",StaticFiles(directory=food),name="sample-food")
    return app

app=create_app()
