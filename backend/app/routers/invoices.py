"""Invoice endpoints: CRUD, send, mark-paid, cancel, PDF.

Thin layer: validate input, call ``invoice_service``, return response schemas.
"""

from datetime import date
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, Query, Response, status

from app.dependencies import CurrentUser, DbSession
from app.schemas.common import Paginated, PaginationParams
from app.schemas.invoice import (
    InvoiceCreate,
    InvoiceDetailResponse,
    InvoiceResponse,
    InvoiceStatusFilter,
    InvoiceUpdate,
    MarkPaidRequest,
)
from app.services import invoice_service

router = APIRouter(prefix="/invoices", tags=["invoices"])


@router.get("", response_model=Paginated[InvoiceResponse])
def list_invoices(
    current_user: CurrentUser,
    db: DbSession,
    pagination: Annotated[PaginationParams, Depends()],
    status_filter: Annotated[
        InvoiceStatusFilter | None,
        Query(alias="status", description="draft|sent|paid|cancelled|overdue"),
    ] = None,
    client_id: Annotated[int | None, Query(gt=0)] = None,
    date_from: Annotated[
        date | None, Query(alias="from", description="issue_date >= from")
    ] = None,
    date_to: Annotated[
        date | None, Query(alias="to", description="issue_date <= to")
    ] = None,
) -> Paginated[InvoiceResponse]:
    """List the current user's invoices, newest first, with optional filters."""
    today = invoice_service.today_ist()
    invoices, total = invoice_service.list_invoices(
        db,
        current_user.id,
        status=status_filter,
        client_id=client_id,
        date_from=date_from,
        date_to=date_to,
        offset=pagination.offset,
        limit=pagination.limit,
        today=today,
    )
    return Paginated[InvoiceResponse](
        items=[InvoiceResponse.model_validate(inv) for inv in invoices],
        total=total,
        page=pagination.page,
        page_size=pagination.page_size,
    )


@router.post(
    "", response_model=InvoiceDetailResponse, status_code=status.HTTP_201_CREATED
)
def create_invoice(
    data: InvoiceCreate, current_user: CurrentUser, db: DbSession
) -> InvoiceDetailResponse:
    """Create a draft invoice; numbering and all totals are computed by the server."""
    invoice = invoice_service.create_invoice(db, current_user.id, data)
    return InvoiceDetailResponse.model_validate(invoice)


@router.get("/{invoice_id}", response_model=InvoiceDetailResponse)
def get_invoice(
    invoice_id: int, current_user: CurrentUser, db: DbSession
) -> InvoiceDetailResponse:
    """Fetch one invoice with its items."""
    invoice = invoice_service.get_invoice(db, current_user.id, invoice_id)
    return InvoiceDetailResponse.model_validate(invoice)


@router.put("/{invoice_id}", response_model=InvoiceDetailResponse)
def update_invoice(
    invoice_id: int, data: InvoiceUpdate, current_user: CurrentUser, db: DbSession
) -> InvoiceDetailResponse:
    """Replace a draft invoice's fields and items (409 if not a draft)."""
    invoice = invoice_service.update_invoice(db, current_user.id, invoice_id, data)
    return InvoiceDetailResponse.model_validate(invoice)


@router.delete("/{invoice_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_invoice(
    invoice_id: int, current_user: CurrentUser, db: DbSession
) -> Response:
    """Delete a draft invoice (409 if not a draft)."""
    invoice_service.delete_invoice(db, current_user.id, invoice_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{invoice_id}/send", response_model=InvoiceDetailResponse)
async def send_invoice(
    invoice_id: int, current_user: CurrentUser, db: DbSession
) -> InvoiceDetailResponse:
    """Email the invoice PDF to the client, then mark it sent (draft only)."""
    invoice = await invoice_service.send_invoice(db, current_user.id, invoice_id)
    return InvoiceDetailResponse.model_validate(invoice)


@router.post("/{invoice_id}/mark-paid", response_model=InvoiceDetailResponse)
def mark_paid(
    invoice_id: int,
    current_user: CurrentUser,
    db: DbSession,
    data: MarkPaidRequest | None = None,
) -> InvoiceDetailResponse:
    """Mark a sent invoice as paid (body optional)."""
    invoice = invoice_service.mark_paid(
        db, current_user.id, invoice_id, data or MarkPaidRequest()
    )
    return InvoiceDetailResponse.model_validate(invoice)


@router.post("/{invoice_id}/cancel", response_model=InvoiceDetailResponse)
def cancel_invoice(
    invoice_id: int, current_user: CurrentUser, db: DbSession
) -> InvoiceDetailResponse:
    """Cancel a draft or sent invoice."""
    invoice = invoice_service.cancel_invoice(db, current_user.id, invoice_id)
    return InvoiceDetailResponse.model_validate(invoice)


@router.get(
    "/{invoice_id}/pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}}},
)
def download_pdf(invoice_id: int, current_user: CurrentUser, db: DbSession) -> Response:
    """Download the invoice as a PDF (any status)."""
    pdf = invoice_service.render_pdf(db, current_user.id, invoice_id)
    ascii_name = pdf.filename.encode("ascii", "ignore").decode().replace('"', "")
    disposition = (
        f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(pdf.filename)}"
    )
    return Response(
        content=pdf.content,
        media_type="application/pdf",
        headers={"Content-Disposition": disposition},
    )
