"""Request bodies shared by several endpoints. Add response models per domain as you implement them."""

from pydantic import BaseModel, Field


class OtpRequest(BaseModel):
    phone: str = Field(min_length=10, max_length=15)
    role: str = "partner"


class OtpVerify(BaseModel):
    phone: str
    code: str = Field(min_length=4, max_length=6)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class ReasonIn(BaseModel):
    reason: str


class StatusIn(BaseModel):
    status: str


class MessageIn(BaseModel):
    message: str


class TicketIn(BaseModel):
    subject: str
    message: str


class PrepTimeIn(BaseModel):
    prep_minutes: int = Field(ge=1, le=120)


class HandoverIn(BaseModel):
    code: str = Field(min_length=4, max_length=4)
