from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class Ticket(TimestampMixin, Base):
    __tablename__ = "tickets"

    id: Mapped[int] = mapped_column(primary_key=True)
    raised_by: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    raised_as: Mapped[str] = mapped_column(String(12))  # Restaurant | Rider | Customer
    topic: Mapped[str] = mapped_column(String(40))
    message: Mapped[str] = mapped_column(Text)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id"))
    status: Mapped[str] = mapped_column(String(10), default="open")  # open | resolved
    reply: Mapped[str | None] = mapped_column(Text)
