"""Rider endpoints (apps/rider). Scope every query to the signed-in rider."""

from fastapi import APIRouter, UploadFile

from app.api.v1.endpoints import todo
from app.schemas.common import HandoverIn, StatusIn, TicketIn

router = APIRouter()


@router.post("/status")
def set_status(body: dict):
    """online true/false and shift. Refuse going online until KYC is verified;
    refuse going offline during an active delivery."""
    todo()


@router.get("/requests")
def list_requests():
    """Open delivery requests near the rider, with pay breakdown (services.pricing.rider_pay)."""
    todo()


@router.get("/deliveries")
def history():
    todo()


@router.post("/deliveries/{order_id}/accept")
def accept(order_id: int):
    todo()


@router.post("/deliveries/{order_id}/reject")
def reject(order_id: int):
    """Count rejections per day for the bonus rule."""
    todo()


@router.post("/deliveries/{order_id}/status")
def step(order_id: int, body: StatusIn):
    """toRest -> atRest -> picked -> atCust."""
    todo()


@router.post("/deliveries/{order_id}/deliver")
def deliver(order_id: int, body: HandoverIn):
    """Check the customer's handover code against orders.handover_code_hash."""
    todo()


@router.get("/earnings")
def earnings():
    todo()


@router.get("/incentives")
def incentives():
    todo()


@router.post("/cash/deposit")
def deposit_cash(body: dict):
    todo()


@router.get("/profile")
def get_profile():
    todo()


@router.put("/profile")
def save_profile(body: dict):
    todo()


@router.post("/documents/{kind}")
def upload_document(kind: str, file: UploadFile):
    """kind: aadhaar | licence | rc | bank | photo."""
    todo()


@router.post("/tickets")
def create_ticket(body: TicketIn):
    todo()
