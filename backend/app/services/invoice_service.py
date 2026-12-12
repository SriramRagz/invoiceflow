"""Invoice business logic: CRUD, numbering, status transitions, send, PDF.

Every function takes ``user_id`` and scopes every query by it; another user's invoice
is reported as "not found" (404) so existence is never leaked.
"""

import logging
from dataclasses import dataclass
from datetime import UTC, date, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import Select, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.exceptions import BadRequestError, ConflictError, NotFoundError
from app.models import BusinessProfile, Client, Invoice, InvoiceItem
from app.models.invoice import InvoiceStatus
from app.schemas.invoice import InvoiceCreate, InvoiceStatusFilter, MarkPaidRequest
from app.services import email_service, gst, pdf_service

logger = logging.getLogger(__name__)

IST = ZoneInfo("Asia/Kolkata")
MAX_MONEY = Decimal("9999999999.99")  # Numeric(12, 2)
NUMBERING_ATTEMPTS = 3

# The single source of truth for the invoice lifecycle: from-status -> allowed to-statuses.
ALLOWED_TRANSITIONS: dict[InvoiceStatus, frozenset[InvoiceStatus]] = {
    InvoiceStatus.DRAFT: frozenset({InvoiceStatus.SENT, InvoiceStatus.CANCELLED}),
    InvoiceStatus.SENT: frozenset({InvoiceStatus.PAID, InvoiceStatus.CANCELLED}),
    InvoiceStatus.PAID: frozenset(),
    InvoiceStatus.CANCELLED: frozenset(),
}

_TRANSITION_VERBS: dict[InvoiceStatus, str] = {
    InvoiceStatus.SENT: "send",
    InvoiceStatus.PAID: "mark as paid",
    InvoiceStatus.CANCELLED: "cancel",
}


@dataclass(frozen=True)
class InvoicePdf:
    """A rendered invoice PDF and its download filename."""

    content: bytes
    filename: str


# --------------------------------------------------------------------------- helpers


def today_ist() -> date:
    """
    Return today's date in India Standard Time (used for overdue checks).

    Returns:
        The current calendar date in Asia/Kolkata
    """
    return datetime.now(IST).date()


def is_overdue(invoice: Invoice, today: date) -> bool:
    """
    Decide whether an invoice is overdue.

    Args:
        invoice: The invoice
        today: Reference date

    Returns:
        True when the invoice is ``sent`` and its due date is before ``today``
    """
    return invoice.status == InvoiceStatus.SENT and invoice.due_date < today


def ensure_transition(invoice: Invoice, target: InvoiceStatus) -> None:
    """
    Check a status change against ``ALLOWED_TRANSITIONS``.

    Args:
        invoice: Invoice whose status would change
        target: Desired new status

    Raises:
        ConflictError: If the transition is not allowed
    """
    if target not in ALLOWED_TRANSITIONS[invoice.status]:
        verb = _TRANSITION_VERBS.get(target, f"move to {target.value}")
        raise ConflictError(f"Cannot {verb} an invoice that is {invoice.status.value}")


def _ensure_draft(invoice: Invoice, action: str) -> None:
    """Raise 409 unless the invoice is a draft (edit/delete are draft-only)."""
    if invoice.status != InvoiceStatus.DRAFT:
        raise ConflictError(
            f"Only draft invoices can be {action}; this invoice is {invoice.status.value}"
        )


def _get_profile(
    db: Session, user_id: int, *, for_update: bool = False
) -> BusinessProfile | None:
    """Fetch the user's business profile, optionally locking the row."""
    stmt = select(BusinessProfile).where(BusinessProfile.user_id == user_id)
    if for_update:
        stmt = stmt.with_for_update()
    return db.scalars(stmt).first()


def _require_profile(
    db: Session, user_id: int, *, for_update: bool = False
) -> BusinessProfile:
    """Fetch the business profile or raise 400 asking the user to create one."""
    profile = _get_profile(db, user_id, for_update=for_update)
    if profile is None:
        raise BadRequestError("Set up business profile first")
    return profile


def _get_active_client(db: Session, user_id: int, client_id: int) -> Client:
    """Fetch a non-deleted client owned by the user or raise 404."""
    client = db.scalars(
        select(Client).where(
            Client.id == client_id,
            Client.user_id == user_id,
            Client.is_deleted.is_(False),
        )
    ).first()
    if client is None:
        raise NotFoundError("Client not found")
    return client


def _next_sequence(db: Session, user_id: int, fy: str) -> int:
    """Return max(sequence) + 1 for the user's financial year (caller holds the lock)."""
    current = db.scalar(
        select(func.max(Invoice.sequence)).where(
            Invoice.user_id == user_id, Invoice.financial_year == fy
        )
    )
    return (current or 0) + 1


# CGST Rule 46(b): serial number of at most 16 characters (letters, digits, "-", "/").
MAX_INVOICE_NUMBER_LENGTH = 16


def format_invoice_number(prefix: str, financial_year: str, sequence: int) -> str:
    """
    Build an invoice number like "INV/26-27/0001" (14 characters).

    Args:
        prefix: Business invoice prefix (1-5 letters/digits)
        financial_year: e.g. "2026-27"
        sequence: Running number within the financial year

    Returns:
        The invoice number

    Raises:
        BadRequestError: If the result would exceed 16 characters (GST limit)
    """
    start, end = financial_year.split("-")
    number = f"{prefix}/{start[-2:]}-{end}/{sequence:04d}"
    if len(number) > MAX_INVOICE_NUMBER_LENGTH:
        raise BadRequestError(
            "Invoice number would exceed the 16-character GST limit; use a shorter prefix"
        )
    return number


def _assign_number(
    db: Session, invoice: Invoice, user_id: int, profile: BusinessProfile
) -> None:
    """Allocate financial year, sequence and invoice number for ``invoice.issue_date``."""
    fy = gst.financial_year(invoice.issue_date)
    seq = _next_sequence(db, user_id, fy)
    invoice.financial_year = fy
    invoice.sequence = seq
    invoice.invoice_number = format_invoice_number(profile.invoice_prefix, fy, seq)


def _apply_payload(
    invoice: Invoice, data: InvoiceCreate, profile: BusinessProfile, client: Client
) -> None:
    """Set fields, replace items and recompute all totals from the payload."""
    ordered = sorted(enumerate(data.items), key=lambda p: (p[1].position, p[0]))
    items = [item for _, item in ordered]
    if not profile.gstin:
        # Unregistered supplier: issues a Bill of Supply (CGST Rule 49) and cannot charge GST.
        items = [item.model_copy(update={"gst_rate": Decimal(0)}) for item in items]
    elif client.gstin and any(not item.hsn_sac for item in items):
        # HSN/SAC is mandatory on B2B tax invoices (Notification 78/2020-CT).
        raise BadRequestError(
            "HSN/SAC code is required on every item when billing a GST-registered client"
        )
    totals = gst.compute_totals(items, profile.state_code, client.state_code)
    if totals.total > MAX_MONEY:
        raise BadRequestError("Invoice total exceeds the maximum supported amount")

    invoice.client_id = client.id
    invoice.supplier_gstin = profile.gstin
    invoice.issue_date = data.issue_date
    invoice.due_date = data.due_date
    invoice.notes = data.notes
    invoice.tax_type = totals.tax_type
    invoice.subtotal = totals.subtotal
    invoice.cgst_amount = totals.cgst
    invoice.sgst_amount = totals.sgst
    invoice.igst_amount = totals.igst
    invoice.total = totals.total
    invoice.items = [
        InvoiceItem(
            description=item.description,
            hsn_sac=item.hsn_sac,
            quantity=item.quantity,
            rate=item.rate,
            gst_rate=item.gst_rate,
            amount=line.amount,
            position=item.position,
        )
        for item, line in zip(items, totals.lines, strict=True)
    ]


def _detail_query(user_id: int, invoice_id: int) -> Select[Invoice]:
    """Select one owned invoice with client and items eager-loaded."""
    return (
        select(Invoice)
        .options(selectinload(Invoice.client), selectinload(Invoice.items))
        .where(Invoice.id == invoice_id, Invoice.user_id == user_id)
    )


def _get_owned(
    db: Session, user_id: int, invoice_id: int, *, for_update: bool = False
) -> Invoice:
    """Fetch an owned invoice (optionally row-locked) or raise 404."""
    stmt = _detail_query(user_id, invoice_id)
    if for_update:
        stmt = stmt.with_for_update(of=Invoice)
    invoice = db.scalars(stmt).first()
    if invoice is None:
        raise NotFoundError("Invoice not found")
    return invoice


# --------------------------------------------------------------------------- queries


def list_invoices(
    db: Session,
    user_id: int,
    *,
    status: InvoiceStatusFilter | None = None,
    client_id: int | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    offset: int = 0,
    limit: int = 20,
    today: date | None = None,
) -> tuple[list[Invoice], int]:
    """
    List the user's invoices, newest first, with the client eager-loaded.

    Args:
        db: Database session
        user_id: Owner of the invoices
        status: draft/sent/paid/cancelled, or "overdue" (sent and due before today)
        client_id: Only invoices for this client
        date_from: Inclusive lower bound on issue_date
        date_to: Inclusive upper bound on issue_date
        offset: Rows to skip
        limit: Page size
        today: Reference date for "overdue" (defaults to today in IST)

    Returns:
        (invoices on this page, total matching count)
    """
    conditions = [Invoice.user_id == user_id]
    if status == "overdue":
        conditions.append(Invoice.status == InvoiceStatus.SENT)
        conditions.append(Invoice.due_date < (today or today_ist()))
    elif status is not None:
        conditions.append(Invoice.status == InvoiceStatus(status))
    if client_id is not None:
        conditions.append(Invoice.client_id == client_id)
    if date_from is not None:
        conditions.append(Invoice.issue_date >= date_from)
    if date_to is not None:
        conditions.append(Invoice.issue_date <= date_to)

    total = db.scalar(select(func.count(Invoice.id)).where(*conditions)) or 0
    stmt = (
        select(Invoice)
        .options(joinedload(Invoice.client))
        .where(*conditions)
        .order_by(Invoice.created_at.desc(), Invoice.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return list(db.scalars(stmt).all()), total


def get_invoice(db: Session, user_id: int, invoice_id: int) -> Invoice:
    """
    Fetch one of the user's invoices with client and items.

    Args:
        db: Database session
        user_id: Owner
        invoice_id: Invoice ID

    Returns:
        The Invoice

    Raises:
        NotFoundError: If missing or owned by another user
    """
    return _get_owned(db, user_id, invoice_id)


# --------------------------------------------------------------------------- commands


def create_invoice(db: Session, user_id: int, data: InvoiceCreate) -> Invoice:
    """
    Create a draft invoice with items, computed GST and the next invoice number.

    The user's BusinessProfile row is locked (``SELECT ... FOR UPDATE``) for the whole
    transaction, which serialises numbering per user; a unique-constraint race is still
    retried up to ``NUMBERING_ATTEMPTS`` times.

    Args:
        db: Database session
        user_id: Owner of the invoice
        data: Invoice creation data (any totals are ignored: none are accepted)

    Returns:
        The created Invoice with client and items loaded

    Raises:
        BadRequestError: No business profile, or total too large
        NotFoundError: Client missing, deleted or owned by another user
        ConflictError: Numbering kept colliding
    """
    for attempt in range(1, NUMBERING_ATTEMPTS + 1):
        try:
            profile = _require_profile(db, user_id, for_update=True)
            client = _get_active_client(db, user_id, data.client_id)
            invoice = Invoice(user_id=user_id, status=InvoiceStatus.DRAFT)
            _apply_payload(invoice, data, profile, client)
            _assign_number(db, invoice, user_id, profile)
            db.add(invoice)
            db.commit()
        except IntegrityError:
            db.rollback()
            logger.warning(
                "Invoice number collision for user %s (attempt %s)", user_id, attempt
            )
            continue
        except Exception:
            db.rollback()
            raise
        logger.info("Created invoice %s for user %s", invoice.invoice_number, user_id)
        return get_invoice(db, user_id, invoice.id)
    raise ConflictError("Could not allocate an invoice number; please try again")


def update_invoice(
    db: Session, user_id: int, invoice_id: int, data: InvoiceCreate
) -> Invoice:
    """
    Replace a draft invoice's fields and items and recompute totals.

    The current client and business-profile state codes are re-read, so the GST split
    reflects any changes since creation. If the new issue date falls in a different
    financial year, the invoice is renumbered in that year.

    Args:
        db: Database session
        user_id: Owner
        invoice_id: Invoice ID
        data: Full replacement payload

    Returns:
        The updated Invoice

    Raises:
        NotFoundError: Invoice or client not found
        ConflictError: Invoice is not a draft
        BadRequestError: No business profile, or total too large
    """
    try:
        profile = _require_profile(db, user_id, for_update=True)
        invoice = _get_owned(db, user_id, invoice_id, for_update=True)
        _ensure_draft(invoice, "edited")
        client = _get_active_client(db, user_id, data.client_id)
        _apply_payload(invoice, data, profile, client)
        if gst.financial_year(invoice.issue_date) != invoice.financial_year:
            _assign_number(db, invoice, user_id, profile)
        db.commit()
    except Exception:
        db.rollback()
        raise
    logger.info("Updated invoice %s for user %s", invoice.invoice_number, user_id)
    db.expire_all()
    return get_invoice(db, user_id, invoice_id)


def delete_invoice(db: Session, user_id: int, invoice_id: int) -> None:
    """
    Permanently delete a draft invoice and its items.

    Args:
        db: Database session
        user_id: Owner
        invoice_id: Invoice ID

    Raises:
        NotFoundError: Invoice not found
        ConflictError: Invoice is not a draft
    """
    invoice = _get_owned(db, user_id, invoice_id, for_update=True)
    try:
        _ensure_draft(invoice, "deleted")
        db.delete(invoice)
        db.commit()
    except Exception:
        db.rollback()
        raise
    logger.info("Deleted draft invoice %s for user %s", invoice_id, user_id)


def mark_paid(
    db: Session, user_id: int, invoice_id: int, data: MarkPaidRequest
) -> Invoice:
    """
    Mark a sent invoice as paid.

    Args:
        db: Database session
        user_id: Owner
        invoice_id: Invoice ID
        data: Optional paid_at (default now, UTC; naive values are taken as UTC) and reference

    Returns:
        The updated Invoice

    Raises:
        NotFoundError: Invoice not found
        ConflictError: Invoice is not sent
    """
    invoice = _get_owned(db, user_id, invoice_id, for_update=True)
    try:
        ensure_transition(invoice, InvoiceStatus.PAID)
        paid_at = data.paid_at or datetime.now(UTC)
        if paid_at.tzinfo is None:
            paid_at = paid_at.replace(tzinfo=UTC)
        invoice.status = InvoiceStatus.PAID
        invoice.paid_at = paid_at
        invoice.payment_reference = data.payment_reference
        db.commit()
    except Exception:
        db.rollback()
        raise
    logger.info("Invoice %s marked paid for user %s", invoice.invoice_number, user_id)
    return get_invoice(db, user_id, invoice_id)


def cancel_invoice(db: Session, user_id: int, invoice_id: int) -> Invoice:
    """
    Cancel a draft or sent invoice.

    Args:
        db: Database session
        user_id: Owner
        invoice_id: Invoice ID

    Returns:
        The updated Invoice

    Raises:
        NotFoundError: Invoice not found
        ConflictError: Invoice is paid or already cancelled
    """
    invoice = _get_owned(db, user_id, invoice_id, for_update=True)
    try:
        ensure_transition(invoice, InvoiceStatus.CANCELLED)
        invoice.status = InvoiceStatus.CANCELLED
        db.commit()
    except Exception:
        db.rollback()
        raise
    logger.info("Invoice %s cancelled for user %s", invoice.invoice_number, user_id)
    return get_invoice(db, user_id, invoice_id)


def render_pdf(db: Session, user_id: int, invoice_id: int) -> InvoicePdf:
    """
    Render one of the user's invoices (any status) as a PDF.

    Args:
        db: Database session
        user_id: Owner
        invoice_id: Invoice ID

    Returns:
        PDF bytes and the filename ``{invoice_number}.pdf``

    Raises:
        NotFoundError: Invoice not found
        BadRequestError: No business profile
    """
    invoice = get_invoice(db, user_id, invoice_id)
    profile = _require_profile(db, user_id)
    content = pdf_service.render_invoice_pdf(invoice, profile)
    return InvoicePdf(content=content, filename=f"{invoice.invoice_number}.pdf")


def _email_body(invoice: Invoice, profile: BusinessProfile) -> str:
    """Build the short plain-text email body for a sent invoice."""
    return (
        f"Dear {invoice.client.name},\n\n"
        f"Please find attached invoice {invoice.invoice_number} "
        f"for {invoice.currency} {invoice.total:,.2f}, "
        f"due on {invoice.due_date.strftime('%d %b %Y')}.\n\n"
        f"Thank you for your business.\n\n"
        f"Regards,\n{profile.business_name}\n"
    )


async def send_invoice(db: Session, user_id: int, invoice_id: int) -> Invoice:
    """
    Email a draft invoice as a PDF attachment, then mark it sent.

    The invoice row stays locked for the duration so it can't be sent twice
    concurrently. The status changes only after the email is accepted by SMTP; on
    failure the invoice remains a draft and the error propagates.

    Args:
        db: Database session
        user_id: Owner
        invoice_id: Invoice ID

    Returns:
        The updated (sent) Invoice

    Raises:
        NotFoundError: Invoice not found
        ConflictError: Invoice is not a draft
        BadRequestError: Client has no email, or no business profile
        ServiceUnavailableError: SMTP not configured (503)
        EmailDeliveryError: SMTP delivery failed (502)
    """
    try:
        invoice = _get_owned(db, user_id, invoice_id, for_update=True)
        ensure_transition(invoice, InvoiceStatus.SENT)
        if not invoice.client.email:
            raise BadRequestError(
                "Client has no email address; add one before sending the invoice"
            )
        profile = _require_profile(db, user_id)
        pdf_bytes = pdf_service.render_invoice_pdf(invoice, profile)
        await email_service.send_invoice_email(
            to=invoice.client.email,
            subject=f"Invoice {invoice.invoice_number} from {profile.business_name}",
            body=_email_body(invoice, profile),
            pdf_bytes=pdf_bytes,
            filename=f"{invoice.invoice_number}.pdf",
            reply_to=profile.email,
        )
        invoice.status = InvoiceStatus.SENT
        invoice.sent_at = datetime.now(UTC)
        db.commit()
    except Exception:
        db.rollback()
        raise
    logger.info("Invoice %s sent for user %s", invoice.invoice_number, user_id)
    return get_invoice(db, user_id, invoice_id)
