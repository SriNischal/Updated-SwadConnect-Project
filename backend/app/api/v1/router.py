from fastapi import APIRouter

from app.api.v1.endpoints import admin, auth, customer, partner, rider

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(admin.router, prefix="/admin", tags=["admin"])
api_router.include_router(partner.router, prefix="/partner", tags=["partner"])
api_router.include_router(rider.router, prefix="/rider", tags=["rider"])
api_router.include_router(customer.router, prefix="/customer", tags=["customer"])
