"""Customer endpoints (apps/customer). Scope everything to the signed-in customer."""

from fastapi import APIRouter

from app.api.v1.endpoints import todo
from app.schemas.common import TicketIn

router = APIRouter()


# Discovery ----------------------------------------------------------------
@router.get("/home")
def home(city: str):
    """Hero stats (kitchens live, avg rating, avg ETA), cravings, promos, order-again and high-protein rails."""
    todo()


@router.get("/restaurants")
def list_restaurants(
    city: str,
    diet: str | None = None,
    pure_veg: bool = False,
    min_rating: float | None = None,
    max_eta: int | None = None,
    offers: bool = False,
    high_protein: bool = False,
    craving: str | None = None,
    sort: str = "recommended",
):
    """Only approved, open kitchens that deliver to the customer's address."""
    todo()


@router.get("/restaurants/{restaurant_id}")
def get_restaurant(restaurant_id: str):
    """Kitchen details, offers, menu sections and in-stock dishes with protein/kcal, reviews summary."""
    todo()


@router.get("/search")
def search(q: str, city: str):
    """Dishes and kitchens. Later: typo tolerance and synonyms (e.g. 'biriyani')."""
    todo()


# Cart and orders ----------------------------------------------------------
@router.post("/cart/quote")
def quote(body: dict):
    """Server-side bill: items, delivery (free above threshold / Swad One), platform, packaging, GST, coupon, tip, donation."""
    todo()


@router.get("/coupons")
def list_coupons(restaurant_id: str | None = None):
    todo()


@router.post("/orders")
def place_order(body: dict):
    """Re-price the cart, create the order, start payment (UPI intent / card / wallet / pay on delivery),
    generate the 4-digit handover code and store only its hash for the rider check."""
    todo()


@router.get("/orders")
def list_orders():
    todo()


@router.get("/orders/{order_id}")
def get_order(order_id: int):
    """Status timeline, rider details and live location. Add SSE or WebSocket for live tracking."""
    todo()


@router.post("/orders/{order_id}/cancel")
def cancel_order(order_id: int):
    """Free within 60 seconds of placing, or any time before a scheduled slot's prep starts."""
    todo()


@router.post("/orders/{order_id}/rating")
def rate_order(order_id: int, body: dict):
    """Food and delivery stars plus optional text; feeds the partner Reviews page."""
    todo()


# Account ------------------------------------------------------------------
@router.get("/addresses")
def list_addresses():
    todo()


@router.post("/addresses")
def add_address(body: dict):
    todo()


@router.delete("/addresses/{address_id}")
def remove_address(address_id: str):
    todo()


@router.post("/favourites/{restaurant_id}")
def toggle_favourite(restaurant_id: str):
    todo()


@router.get("/wallet")
def wallet():
    """Swad Money balance and transactions (refunds, referral credit)."""
    todo()


@router.post("/membership")
def join_membership():
    todo()


@router.get("/notifications")
def notifications():
    todo()


@router.post("/tickets")
def create_ticket(body: TicketIn):
    todo()
