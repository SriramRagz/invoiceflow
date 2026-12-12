"""Dashboard response schemas (API CONTRACT: ``DashboardSummary``)."""

from decimal import Decimal

from pydantic import BaseModel


class InvoiceCountsByStatus(BaseModel):
    """Invoice counts per status, plus the derived ``overdue`` bucket.

    ``overdue`` is a subset of ``sent`` (sent invoices whose due date has passed).
    """

    draft: int = 0
    sent: int = 0
    paid: int = 0
    cancelled: int = 0
    overdue: int = 0


class DashboardSummary(BaseModel):
    """Headline money figures and counts for the current user.

    Money fields are Decimals with 2 places, serialised as strings (e.g. ``"0.00"``).
    Draft and cancelled invoices are excluded from all money totals.
    """

    total_billed: Decimal
    total_paid: Decimal
    total_outstanding: Decimal
    overdue_count: int
    overdue_amount: Decimal
    invoice_counts_by_status: InvoiceCountsByStatus
    this_month_billed: Decimal
    this_month_paid: Decimal
