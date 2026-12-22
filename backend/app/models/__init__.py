"""Draft data model derived from the three frontends. Adjust freely before the first migration.

Import every model here so Alembic autogenerate sees it.
"""

from app.models.finance import CashDeposit, Payout
from app.models.order import Order, OrderEvent, OrderItem
from app.models.platform import AuditLog, PlatformSetting, ServiceZone
from app.models.restaurant import AdCampaign, Dish, MenuSection, Offer, Restaurant, Review
from app.models.rider import RiderDocument, RiderProfile
from app.models.support import Ticket
from app.models.user import User

__all__ = [
    "AdCampaign",
    "AuditLog",
    "CashDeposit",
    "Dish",
    "MenuSection",
    "Offer",
    "Order",
    "OrderEvent",
    "OrderItem",
    "Payout",
    "PlatformSetting",
    "Restaurant",
    "Review",
    "RiderDocument",
    "RiderProfile",
    "ServiceZone",
    "Ticket",
    "User",
]
