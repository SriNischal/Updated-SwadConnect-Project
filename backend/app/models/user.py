import enum

from sqlalchemy import Boolean, Enum, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class Role(str, enum.Enum):
    admin = "admin"
    partner = "partner"  # restaurant owner or staff
    rider = "rider"
    customer = "customer"


class User(TimestampMixin, Base):
    """One table for every person who signs in. Role decides which app they can use."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str | None] = mapped_column(String(20), unique=True, index=True)
    email: Mapped[str | None] = mapped_column(String(255), unique=True)
    role: Mapped[Role] = mapped_column(Enum(Role), index=True)
    # Admin sub-role (Operations, Support, Finance) or partner staff role (Manager, Kitchen, Cashier)
    sub_role: Mapped[str | None] = mapped_column(String(40))
    restaurant_id: Mapped[int | None] = mapped_column(index=True)  # set for partner users
    is_blocked: Mapped[bool] = mapped_column(Boolean, default=False)
