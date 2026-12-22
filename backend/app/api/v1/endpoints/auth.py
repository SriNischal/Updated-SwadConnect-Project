from fastapi import APIRouter

from app.api.v1.endpoints import todo
from app.schemas.common import OtpRequest, OtpVerify, Token

router = APIRouter()


@router.post("/otp/request", status_code=202)
def request_otp(body: OtpRequest):
    """Send a one-time code by SMS. Used by all three apps' sign-in screens."""
    todo()


@router.post("/otp/verify", response_model=Token)
def verify_otp(body: OtpVerify):
    """Check the code and return a JWT (core.security.create_access_token)."""
    todo()


@router.get("/me")
def me():
    """Current user, role and, for partners, their restaurant id."""
    todo()
