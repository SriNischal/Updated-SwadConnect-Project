"""Admin console endpoints (apps/admin). Protect every route with Depends(require_role("admin")) once auth works."""

from fastapi import APIRouter

from app.api.v1.endpoints import todo
from app.schemas.common import MessageIn, ReasonIn

router = APIRouter()


# Dashboard ----------------------------------------------------------------
@router.get("/dashboard")
def dashboard():
    """Orders today, live orders, GMV, commission, riders online, cancellation rate, needs-attention counts."""
    todo()


# Orders -------------------------------------------------------------------
@router.get("/orders")
def list_orders(status: str | None = None, q: str | None = None):
    todo()


@router.get("/orders/{order_id}")
def get_order(order_id: int):
    """Order detail with timeline (order_events)."""
    todo()


@router.post("/orders/{order_id}/cancel")
def cancel_order(order_id: int, body: ReasonIn):
    """Cancel, refund online payments, write audit log."""
    todo()


@router.post("/orders/{order_id}/assign")
def assign_rider(order_id: int, rider_id: int):
    todo()


# Restaurants --------------------------------------------------------------
@router.get("/restaurants")
def list_restaurants(status: str | None = None):
    todo()


@router.patch("/restaurants/{restaurant_id}")
def update_restaurant(restaurant_id: int, body: dict):
    """status (approve / suspend / reinstate) or commission (0–40%)."""
    todo()


# Riders -------------------------------------------------------------------
@router.get("/riders")
def list_riders(kyc: str | None = None):
    todo()


@router.patch("/riders/{rider_id}")
def update_rider(rider_id: int, body: dict):
    """kyc: verified | suspended."""
    todo()


@router.post("/riders/{rider_id}/collect-cash")
def collect_cash(rider_id: int):
    todo()


# Customers ----------------------------------------------------------------
@router.get("/customers")
def list_customers():
    todo()


@router.patch("/customers/{customer_id}")
def update_customer(customer_id: int, body: dict):
    """blocked: true | false."""
    todo()


# Payouts ------------------------------------------------------------------
@router.get("/payouts")
def list_payouts(week: str | None = None):
    todo()


@router.post("/payouts/{payee_key}/mark-paid")
def mark_paid(payee_key: str):
    todo()


# Support ------------------------------------------------------------------
@router.get("/tickets")
def list_tickets(status: str | None = None):
    todo()


@router.post("/tickets/{ticket_id}/reply")
def reply_ticket(ticket_id: int, body: MessageIn):
    todo()


@router.post("/tickets/{ticket_id}/resolve")
def resolve_ticket(ticket_id: int):
    todo()


# Settings, team, audit ----------------------------------------------------
@router.get("/settings")
def get_settings():
    todo()


@router.put("/settings")
def save_settings(body: dict):
    """Commission, GST, delivery fee, min order, radius, rider rate card, slabs, zones."""
    todo()


@router.get("/team")
def list_admins():
    todo()


@router.post("/team")
def add_admin(body: dict):
    todo()


@router.delete("/team/{admin_id}")
def remove_admin(admin_id: int):
    todo()


@router.get("/audit-log")
def audit_log(limit: int = 50):
    todo()
