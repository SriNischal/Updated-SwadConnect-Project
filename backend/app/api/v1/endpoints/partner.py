"""Restaurant partner endpoints (apps/partner). Scope every query to the signed-in user's restaurant_id."""

from fastapi import APIRouter, UploadFile

from app.api.v1.endpoints import todo
from app.schemas.common import PrepTimeIn, ReasonIn, StatusIn, TicketIn

router = APIRouter()


# Store status -------------------------------------------------------------
@router.get("/store")
def get_store():
    """approved, accepting, reopen note, auto_accept, commission."""
    todo()


@router.patch("/store")
def update_store(body: dict):
    todo()


# Orders -------------------------------------------------------------------
@router.get("/orders")
def list_orders(tab: str | None = None, customer: str | None = None, since: str | None = None):
    todo()


@router.post("/orders/{order_id}/accept")
def accept_order(order_id: int, body: PrepTimeIn):
    todo()


@router.post("/orders/{order_id}/reject")
def reject_order(order_id: int, body: ReasonIn):
    """Refund the customer."""
    todo()


@router.post("/orders/{order_id}/status")
def set_order_status(order_id: int, body: StatusIn):
    """Kitchen can only move accepted -> ready. Picked/delivered come from the rider."""
    todo()


# Menu ---------------------------------------------------------------------
@router.get("/menu/sections")
def list_sections():
    todo()


@router.post("/menu/sections")
def add_section(body: dict):
    todo()


@router.delete("/menu/sections/{name}")
def remove_section(name: str):
    todo()


@router.get("/menu/dishes")
def list_dishes():
    todo()


@router.post("/menu/dishes")
def create_dish(body: dict):
    todo()


@router.put("/menu/dishes/{dish_id}")
def update_dish(dish_id: int, body: dict):
    todo()


@router.delete("/menu/dishes/{dish_id}")
def delete_dish(dish_id: int):
    todo()


@router.patch("/menu/dishes/{dish_id}/stock")
def set_stock(dish_id: int, body: dict):
    todo()


@router.post("/menu/dishes/{dish_id}/image")
def upload_dish_image(dish_id: int, file: UploadFile):
    todo()


@router.post("/menu/import")
def import_menu(file: UploadFile):
    """CSV columns: name, price, prep, section, veg."""
    todo()


# Reviews, insights, payouts -----------------------------------------------
@router.get("/reviews")
def list_reviews():
    todo()


@router.post("/reviews/{order_id}/reply")
def reply_review(order_id: int, body: dict):
    todo()


@router.get("/insights")
def insights(days: int = 7):
    """Sales by day, funnel, top dishes, busiest hour."""
    todo()


@router.get("/payouts")
def payouts():
    """Per-order commission and GST, next payout date."""
    todo()


# Offers and ads -----------------------------------------------------------
@router.get("/offers")
def list_offers():
    todo()


@router.post("/offers")
def create_offer(body: dict):
    todo()


@router.put("/offers/{offer_id}")
def update_offer(offer_id: int, body: dict):
    todo()


@router.delete("/offers/{offer_id}")
def delete_offer(offer_id: int):
    todo()


@router.get("/ads")
def list_ads():
    todo()


@router.post("/ads")
def create_ad(body: dict):
    todo()


@router.put("/ads/{ad_id}")
def update_ad(ad_id: int, body: dict):
    todo()


@router.delete("/ads/{ad_id}")
def delete_ad(ad_id: int):
    todo()


# Staff, support, profile --------------------------------------------------
@router.get("/staff")
def list_staff():
    todo()


@router.post("/staff")
def add_staff(body: dict):
    todo()


@router.delete("/staff/{staff_id}")
def remove_staff(staff_id: int):
    todo()


@router.post("/tickets")
def create_ticket(body: TicketIn):
    todo()


@router.get("/profile")
def get_profile():
    todo()


@router.put("/profile")
def save_profile(body: dict):
    todo()


@router.put("/day-off")
def set_day_off(body: dict):
    todo()
