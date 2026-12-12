"""Dashboard endpoints: summary and recent invoices."""

from typing import Annotated

from fastapi import APIRouter, Query

from app.dependencies import CurrentUser, DbSession
from app.schemas.dashboard import DashboardSummary
from app.schemas.invoice import InvoiceResponse
from app.services import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary", response_model=DashboardSummary)
def get_summary(current_user: CurrentUser, db: DbSession) -> DashboardSummary:
    """Return money totals and status counts for the current user's invoices."""
    return dashboard_service.get_summary(db, current_user.id)


@router.get("/recent-invoices", response_model=list[InvoiceResponse])
def get_recent_invoices(
    current_user: CurrentUser,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=20, description="Max invoices")] = 5,
) -> list[InvoiceResponse]:
    """Return the current user's most recently created invoices, newest first."""
    invoices = dashboard_service.get_recent_invoices(db, current_user.id, limit)
    return [InvoiceResponse.model_validate(invoice) for invoice in invoices]
