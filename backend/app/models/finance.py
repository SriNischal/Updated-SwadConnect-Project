from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class Payout(TimestampMixin, Base):
    """Weekly settlement to a restaurant or a rider."""

    __tablename__ = "payouts"

    id: Mapped[int] = mapped_column(primary_key=True)
    payee_type: Mapped[str] = mapped_column(String(12))  # restaurant | rider
    payee_id: Mapped[int] = mapped_column(Integer, index=True)
    period_start: Mapped[date] = mapped_column(Date)
    period_end: Mapped[date] = mapped_column(Date)
    gross: Mapped[int] = mapped_column(Integer)
    commission: Mapped[int] = mapped_column(Integer, default=0)
    gst: Mapped[int] = mapped_column(Integer, default=0)
    net: Mapped[int] = mapped_column(Integer)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reference: Mapped[str | None] = mapped_column(String(80))


class CashDeposit(TimestampMixin, Base):
    """Cash-on-delivery money a rider hands back."""

    __tablename__ = "cash_deposits"

    id: Mapped[int] = mapped_column(primary_key=True)
    rider_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    amount: Mapped[int] = mapped_column(Integer)
    collected_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
