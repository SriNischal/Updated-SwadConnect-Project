import enum
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class KycStatus(str, enum.Enum):
    pending = "pending"
    verified = "verified"
    suspended = "suspended"


class RiderProfile(TimestampMixin, Base):
    __tablename__ = "rider_profiles"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    vehicle: Mapped[str] = mapped_column(String(40), default="Bike")
    plate: Mapped[str | None] = mapped_column(String(20))
    city: Mapped[str] = mapped_column(String(80))
    shift: Mapped[str] = mapped_column(String(10), default="full")  # full | part
    kyc: Mapped[KycStatus] = mapped_column(Enum(KycStatus), default=KycStatus.pending)
    is_online: Mapped[bool] = mapped_column(Boolean, default=False)
    online_since: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cash_in_hand: Mapped[int] = mapped_column(Integer, default=0)
    # Bank details: store encrypted or with a payments provider, never plain text in production.
    bank_account_ref: Mapped[str | None] = mapped_column(String(120))
    ifsc: Mapped[str | None] = mapped_column(String(11))
    emergency_name: Mapped[str | None] = mapped_column(String(120))
    emergency_phone: Mapped[str | None] = mapped_column(String(20))


class RiderDocument(TimestampMixin, Base):
    __tablename__ = "rider_documents"

    id: Mapped[int] = mapped_column(primary_key=True)
    rider_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    kind: Mapped[str] = mapped_column(String(20))  # aadhaar | licence | rc | bank | photo
    file_url: Mapped[str] = mapped_column(String(500))
    status: Mapped[str] = mapped_column(String(20), default="under_review")  # under_review | verified | rejected
