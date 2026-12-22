import enum
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class OrderStatus(str, enum.Enum):
    placed = "placed"
    accepted = "accepted"
    ready = "ready"
    picked = "picked"
    delivered = "delivered"
    rejected = "rejected"
    cancelled = "cancelled"


class RiderLeg(str, enum.Enum):
    """Rider-side progress, shown in the rider app."""

    requested = "req"
    to_restaurant = "toRest"
    at_restaurant = "atRest"
    picked = "picked"
    at_customer = "atCust"
    done = "done"


class Order(TimestampMixin, Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    restaurant_id: Mapped[int] = mapped_column(ForeignKey("restaurants.id"), index=True)
    rider_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[OrderStatus] = mapped_column(Enum(OrderStatus), default=OrderStatus.placed, index=True)
    rider_leg: Mapped[RiderLeg | None] = mapped_column(Enum(RiderLeg))
    subtotal: Mapped[int] = mapped_column(Integer)
    delivery_fee: Mapped[int] = mapped_column(Integer)
    total: Mapped[int] = mapped_column(Integer)
    payment_method: Mapped[str] = mapped_column(String(10))  # online | cod
    customer_note: Mapped[str | None] = mapped_column(String(255))
    drop_area: Mapped[str] = mapped_column(String(120))
    pickup_km: Mapped[float | None] = mapped_column(Numeric(5, 1))
    drop_km: Mapped[float | None] = mapped_column(Numeric(5, 1))
    prep_minutes: Mapped[int | None] = mapped_column(Integer)
    rejection_reason: Mapped[str | None] = mapped_column(String(120))
    # Hash of the 4 digit handover code. Never send the code to the rider app.
    handover_code_hash: Mapped[str | None] = mapped_column(String(128))
    commission_pct: Mapped[float] = mapped_column(Numeric(5, 2))
    rider_pay: Mapped[int | None] = mapped_column(Integer)
    rider_tip: Mapped[int] = mapped_column(Integer, default=0)


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), index=True)
    dish_id: Mapped[int] = mapped_column(ForeignKey("dishes.id"))
    name: Mapped[str] = mapped_column(String(160))  # snapshot at order time
    unit_price: Mapped[int] = mapped_column(Integer)
    quantity: Mapped[int] = mapped_column(Integer, default=1)


class OrderEvent(Base):
    """Timeline shown in the admin order view."""

    __tablename__ = "order_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), index=True)
    status: Mapped[str] = mapped_column(String(20))
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
