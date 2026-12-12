"""Invoice and InvoiceItem models, plus status / tax-type enums."""

from __future__ import annotations

import enum
from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin

if TYPE_CHECKING:
    from app.models.client import Client
    from app.models.user import User

MONEY = Numeric(12, 2)
ZERO = Decimal("0.00")


class InvoiceStatus(str, enum.Enum):
    """Lifecycle status of an invoice. Overdue is derived, never stored."""

    DRAFT = "draft"
    SENT = "sent"
    PAID = "paid"
    CANCELLED = "cancelled"


class TaxType(str, enum.Enum):
    """GST split: intra-state (CGST + SGST) or inter-state (IGST)."""

    INTRA_STATE = "intra_state"
    INTER_STATE = "inter_state"


def _enum_values(enum_cls: type[enum.Enum]) -> list[str]:
    """Persist enum *values* (lowercase strings) rather than member names."""
    return [member.value for member in enum_cls]


class Invoice(TimestampMixin, Base):
    """A GST invoice issued by a user to one of their clients."""

    __tablename__ = "invoices"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "invoice_number", name="uq_invoices_user_id_invoice_number"
        ),
        UniqueConstraint(
            "user_id",
            "financial_year",
            "sequence",
            name="uq_invoices_user_id_fy_sequence",
        ),
        Index("ix_invoices_user_id_status_due_date", "user_id", "status", "due_date"),
        Index("ix_invoices_user_id_client_id", "user_id", "client_id"),
        CheckConstraint("due_date >= issue_date", name="due_date_after_issue_date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    client_id: Mapped[int] = mapped_column(
        ForeignKey("clients.id", ondelete="RESTRICT"), nullable=False
    )
    invoice_number: Mapped[str] = mapped_column(String(50), nullable=False)
    financial_year: Mapped[str] = mapped_column(String(7), nullable=False)
    # Supplier GSTIN at the time the invoice was saved (None = unregistered supplier).
    # Snapshotted so later profile edits don't change an issued document's type.
    supplier_gstin: Mapped[str | None] = mapped_column(String(15), nullable=True)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    issue_date: Mapped[date] = mapped_column(Date, nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[InvoiceStatus] = mapped_column(
        SAEnum(InvoiceStatus, name="invoice_status", values_callable=_enum_values),
        default=InvoiceStatus.DRAFT,
        server_default=InvoiceStatus.DRAFT.value,
        nullable=False,
    )
    tax_type: Mapped[TaxType] = mapped_column(
        SAEnum(TaxType, name="tax_type", values_callable=_enum_values), nullable=False
    )
    subtotal: Mapped[Decimal] = mapped_column(
        MONEY, default=ZERO, server_default="0", nullable=False
    )
    cgst_amount: Mapped[Decimal] = mapped_column(
        MONEY, default=ZERO, server_default="0", nullable=False
    )
    sgst_amount: Mapped[Decimal] = mapped_column(
        MONEY, default=ZERO, server_default="0", nullable=False
    )
    igst_amount: Mapped[Decimal] = mapped_column(
        MONEY, default=ZERO, server_default="0", nullable=False
    )
    total: Mapped[Decimal] = mapped_column(
        MONEY, default=ZERO, server_default="0", nullable=False
    )
    currency: Mapped[str] = mapped_column(
        String(3), default="INR", server_default="INR", nullable=False
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    paid_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    payment_reference: Mapped[str | None] = mapped_column(String(255), nullable=True)

    user: Mapped[User] = relationship(back_populates="invoices")
    client: Mapped[Client] = relationship(back_populates="invoices")
    items: Mapped[list[InvoiceItem]] = relationship(
        back_populates="invoice",
        order_by="InvoiceItem.position",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    def __repr__(self) -> str:
        return f"<Invoice id={self.id} number={self.invoice_number!r} status={self.status}>"

    @property
    def document_type(self) -> str:
        """ "tax_invoice" for a GST-registered supplier (CGST Rule 46), else "bill_of_supply" (Rule 49)."""
        return "tax_invoice" if self.supplier_gstin else "bill_of_supply"


class InvoiceItem(TimestampMixin, Base):
    """A single line item on an invoice."""

    __tablename__ = "invoice_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    invoice_id: Mapped[int] = mapped_column(
        ForeignKey("invoices.id", ondelete="CASCADE"), index=True, nullable=False
    )
    description: Mapped[str] = mapped_column(String(500), nullable=False)
    hsn_sac: Mapped[str | None] = mapped_column(String(8), nullable=True)
    quantity: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    rate: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    gst_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    position: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )

    invoice: Mapped[Invoice] = relationship(back_populates="items")

    def __repr__(self) -> str:
        return f"<InvoiceItem id={self.id} invoice_id={self.invoice_id} position={self.position}>"
