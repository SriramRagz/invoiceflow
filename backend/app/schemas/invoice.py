"""Pydantic schemas for the Invoices module.

Decimal fields are serialised as strings in JSON (e.g. ``"1180.00"``), matching the
API contract. Totals sent by clients are never accepted: the request schemas simply
have no total fields, and the server computes everything.
"""

from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Any, Literal, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    PlainSerializer,
    field_validator,
    model_validator,
)

from app.models.invoice import Invoice, InvoiceStatus, TaxType
from app.services.gst import validate_gst_rate

DecimalStr = Annotated[Decimal, PlainSerializer(str, return_type=str, when_used="json")]
"""A Decimal that always serialises to a JSON string."""

InvoiceStatusFilter = Literal["draft", "sent", "paid", "cancelled", "overdue"]
"""Allowed values of the ``status`` list filter (``overdue`` = sent and past due)."""


def _strip_or_none(v: Any) -> Any:
    """Strip strings; turn empty strings into None."""
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


class InvoiceItemCreate(BaseModel):
    """One line item in a create/update request."""

    description: str = Field(min_length=1, max_length=500)
    hsn_sac: str | None = Field(default=None, pattern=r"^[0-9]{4,8}$")
    quantity: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    rate: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    gst_rate: Decimal
    position: int = Field(default=0, ge=0, le=10_000)

    @field_validator("description", mode="before")
    @classmethod
    def _strip_description(cls, v: Any) -> Any:
        """Strip whitespace before length checks."""
        return v.strip() if isinstance(v, str) else v

    @field_validator("hsn_sac", mode="before")
    @classmethod
    def _clean_hsn(cls, v: Any) -> Any:
        """Strip the HSN/SAC code; empty means none."""
        return _strip_or_none(v)

    @field_validator("gst_rate")
    @classmethod
    def _check_gst_rate(cls, v: Decimal) -> Decimal:
        """GST rate must be one of 0, 5, 12, 18, 28."""
        return validate_gst_rate(v)


class InvoiceCreate(BaseModel):
    """Body of ``POST /invoices`` and ``PUT /invoices/{id}``."""

    client_id: int = Field(gt=0)
    issue_date: date
    due_date: date
    notes: str | None = Field(default=None, max_length=2000)
    items: list[InvoiceItemCreate] = Field(min_length=1, max_length=100)

    @field_validator("notes", mode="before")
    @classmethod
    def _clean_notes(cls, v: Any) -> Any:
        """Strip notes; empty means none."""
        return _strip_or_none(v)

    @model_validator(mode="after")
    def _check_dates(self) -> Self:
        """The due date cannot be before the issue date."""
        if self.due_date < self.issue_date:
            raise ValueError("due_date must be on or after issue_date")
        return self


InvoiceUpdate = InvoiceCreate
"""PUT uses the same body as create (full replacement, including items)."""


class MarkPaidRequest(BaseModel):
    """Body of ``POST /invoices/{id}/mark-paid`` (all optional)."""

    paid_at: datetime | None = None
    payment_reference: str | None = Field(default=None, max_length=100)

    @field_validator("payment_reference", mode="before")
    @classmethod
    def _clean_reference(cls, v: Any) -> Any:
        """Strip the reference; empty means none."""
        return _strip_or_none(v)


class InvoiceClientSummary(BaseModel):
    """The client fields embedded in an invoice response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    company: str | None
    email: str | None


class InvoiceItemResponse(BaseModel):
    """A stored line item."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    description: str
    hsn_sac: str | None
    quantity: DecimalStr
    rate: DecimalStr
    gst_rate: DecimalStr
    amount: DecimalStr
    position: int


class InvoiceResponse(BaseModel):
    """An invoice in list views (API contract ``Invoice``).

    Can be built straight from an ORM ``Invoice`` via ``model_validate``; ``is_overdue``
    is then computed against today's date in IST. Make sure ``client`` is eager-loaded.
    """

    model_config = ConfigDict(from_attributes=True)

    id: int
    invoice_number: str
    client: InvoiceClientSummary
    issue_date: date
    due_date: date
    status: InvoiceStatus
    is_overdue: bool
    document_type: Literal["tax_invoice", "bill_of_supply"]
    tax_type: TaxType
    subtotal: DecimalStr
    cgst_amount: DecimalStr
    sgst_amount: DecimalStr
    igst_amount: DecimalStr
    total: DecimalStr
    currency: str
    notes: str | None
    sent_at: datetime | None
    paid_at: datetime | None
    payment_reference: str | None
    created_at: datetime

    @model_validator(mode="before")
    @classmethod
    def _from_orm_invoice(cls, data: Any) -> Any:
        """Convert an ORM Invoice into a dict, adding the computed ``is_overdue``."""
        if isinstance(data, Invoice):
            # Lazy import avoids a schemas <-> services import cycle.
            from app.services.invoice_service import is_overdue, today_ist

            values = {
                name: getattr(data, name)
                for name in cls.model_fields
                if name != "is_overdue"
            }
            values["is_overdue"] = is_overdue(data, today_ist())
            return values
        return data


class InvoiceDetailResponse(InvoiceResponse):
    """A single invoice with its line items (API contract ``InvoiceDetail``)."""

    items: list[InvoiceItemResponse]
