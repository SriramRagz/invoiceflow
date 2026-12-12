"""Client CRUD endpoints with soft delete. All data is scoped to the current user."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status

from app.dependencies import CurrentUser, DbSession
from app.schemas.client import (
    ClientCreate,
    ClientDetailResponse,
    ClientResponse,
    ClientUpdate,
)
from app.schemas.common import Paginated, PaginationParams
from app.services import client_service

router = APIRouter(prefix="/clients", tags=["clients"])


@router.get("", response_model=Paginated[ClientResponse])
def list_clients(
    current_user: CurrentUser,
    db: DbSession,
    pagination: Annotated[PaginationParams, Depends()],
    search: Annotated[
        str | None,
        Query(max_length=200, description="Match name, company or email"),
    ] = None,
) -> Paginated[ClientResponse]:
    """List the current user's non-deleted clients, ordered by name."""
    items, total = client_service.list_clients(
        db, current_user.id, search, pagination.offset, pagination.limit
    )
    return Paginated[ClientResponse](
        items=[ClientResponse.model_validate(c) for c in items],
        total=total,
        page=pagination.page,
        page_size=pagination.page_size,
    )


@router.post("", response_model=ClientResponse, status_code=status.HTTP_201_CREATED)
def create_client(
    data: ClientCreate, current_user: CurrentUser, db: DbSession
) -> ClientResponse:
    """Create a client for the current user."""
    client = client_service.create_client(db, current_user.id, data)
    return ClientResponse.model_validate(client)


@router.get("/{client_id}", response_model=ClientDetailResponse)
def get_client(
    client_id: int, current_user: CurrentUser, db: DbSession
) -> ClientDetailResponse:
    """Get a client with invoice_count and outstanding_total."""
    return client_service.get_client_detail(db, current_user.id, client_id)


@router.put("/{client_id}", response_model=ClientResponse)
def update_client(
    client_id: int, data: ClientUpdate, current_user: CurrentUser, db: DbSession
) -> ClientResponse:
    """Replace all editable fields of a client."""
    client = client_service.update_client(db, current_user.id, client_id, data)
    return ClientResponse.model_validate(client)


@router.delete("/{client_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_client(client_id: int, current_user: CurrentUser, db: DbSession) -> Response:
    """Soft-delete a client; 409 if it has unpaid (sent) invoices."""
    client_service.delete_client(db, current_user.id, client_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
