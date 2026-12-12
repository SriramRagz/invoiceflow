"""Dashboard aggregates: money totals, status counts and recent invoices.

All figures are computed with SQL aggregates and always scoped to ``user_id``.
"Today" and month boundaries are evaluated in Asia/Kolkata, where users are.
"""

import logging
from datetime import date, datetime, time
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models import Invoice
from app.models.invoice import InvoiceStatus
from app.schemas.dashboard import DashboardSummary, InvoiceCountsByStatus
from app.utils.money import q

logger = logging.getLogger(__name__)

IST = ZoneInfo("Asia/Kolkata")
ZERO = Decimal("0.00")


def today_ist() -> date:
    """
    Return today's date in India Standard Time.

    Returns:
        The current calendar date in Asia/Kolkata
    """
    return datetime.now(IST).date()


def _month_bounds(today: date) -> tuple[date, date]:
    """
    Compute the [start, next_start) date range of the month containing ``today``.

    Args:
        today: Any date within the month

    Returns:
        Tuple of (first day of the month, first day of the following month)
    """
    start = today.replace(day=1)
    if start.month == 12:
        next_start = start.replace(year=start.year + 1, month=1)
    else:
        next_start = start.replace(month=start.month + 1)
    return start, next_start


def _money(value: Decimal | None) -> Decimal:
    """
    Normalise an aggregate result (possibly NULL) to a 2-place Decimal.

    Args:
        value: Aggregate value from the database

    Returns:
        Decimal rounded to 2 places; ``0.00`` when None
    """
    return q(value if value is not None else ZERO)


def get_summary(
    db: Session, user_id: int, today: date | None = None
) -> DashboardSummary:
    """
    Build the dashboard summary for a user with a single aggregate query.

    Args:
        db: Database session
        user_id: Owner whose invoices are aggregated
        today: Reference date (defaults to ``today_ist()``); injectable for tests

    Returns:
        DashboardSummary with money totals and per-status counts
    """
    today = today or today_ist()
    month_start, next_month_start = _month_bounds(today)
    month_start_dt = datetime.combine(month_start, time.min, tzinfo=IST)
    next_month_start_dt = datetime.combine(next_month_start, time.min, tzinfo=IST)

    status = Invoice.status
    is_sent = status == InvoiceStatus.SENT
    is_paid = status == InvoiceStatus.PAID
    is_billed = status.in_([InvoiceStatus.SENT, InvoiceStatus.PAID])
    is_overdue = is_sent & (Invoice.due_date < today)
    issued_this_month = (Invoice.issue_date >= month_start) & (
        Invoice.issue_date < next_month_start
    )
    paid_this_month = (
        is_paid
        & (Invoice.paid_at >= month_start_dt)
        & (Invoice.paid_at < next_month_start_dt)
    )

    total = Invoice.total
    stmt = select(
        func.sum(total).filter(is_billed).label("total_billed"),
        func.sum(total).filter(is_paid).label("total_paid"),
        func.sum(total).filter(is_sent).label("total_outstanding"),
        func.count().filter(is_overdue).label("overdue_count"),
        func.sum(total).filter(is_overdue).label("overdue_amount"),
        func.count().filter(status == InvoiceStatus.DRAFT).label("draft"),
        func.count().filter(is_sent).label("sent"),
        func.count().filter(is_paid).label("paid"),
        func.count().filter(status == InvoiceStatus.CANCELLED).label("cancelled"),
        func.sum(total).filter(is_billed & issued_this_month).label("month_billed"),
        func.sum(total).filter(paid_this_month).label("month_paid"),
    ).where(Invoice.user_id == user_id)

    row = db.execute(stmt).one()
    logger.debug("Dashboard summary computed for user_id=%s", user_id)

    return DashboardSummary(
        total_billed=_money(row.total_billed),
        total_paid=_money(row.total_paid),
        total_outstanding=_money(row.total_outstanding),
        overdue_count=row.overdue_count,
        overdue_amount=_money(row.overdue_amount),
        invoice_counts_by_status=InvoiceCountsByStatus(
            draft=row.draft,
            sent=row.sent,
            paid=row.paid,
            cancelled=row.cancelled,
            overdue=row.overdue_count,
        ),
        this_month_billed=_money(row.month_billed),
        this_month_paid=_money(row.month_paid),
    )


def get_recent_invoices(db: Session, user_id: int, limit: int = 5) -> list[Invoice]:
    """
    Fetch a user's most recently created invoices, client eager-loaded.

    Args:
        db: Database session
        user_id: Owner of the invoices
        limit: Maximum number of invoices to return

    Returns:
        Invoices ordered newest first by ``created_at`` (ties broken by id)
    """
    stmt = (
        select(Invoice)
        .options(joinedload(Invoice.client))
        .where(Invoice.user_id == user_id)
        .order_by(Invoice.created_at.desc(), Invoice.id.desc())
        .limit(limit)
    )
    return list(db.scalars(stmt).all())
