"""Business logic for the Clients module. Every query is scoped to ``user_id``."""

import logging
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.exceptions import ConflictError, NotFoundError
from app.models import Client
from app.models.invoice import Invoice, InvoiceStatus
from app.schemas.client import (
    ClientCreate,
    ClientDetailResponse,
    ClientResponse,
    ClientUpdate,
)
from app.utils.money import q

logger = logging.getLogger(__name__)

_LIKE_ESCAPE = "\\"


def _escape_like(term: str) -> str:
    """
    Escape LIKE wildcards so user input is matched literally.

    Args:
        term: Raw search term

    Returns:
        Term with ``\\``, ``%`` and ``_`` escaped using ``\\`` as the escape char
    """
    return (
        term.replace(_LIKE_ESCAPE, _LIKE_ESCAPE * 2)
        .replace("%", f"{_LIKE_ESCAPE}%")
        .replace("_", f"{_LIKE_ESCAPE}_")
    )


def _active_clients_query(user_id: int) -> Select[Client]:
    """Base SELECT for the user's non-deleted clients."""
    return select(Client).where(Client.user_id == user_id, Client.is_deleted.is_(False))


def get_active_client(db: Session, user_id: int, client_id: int) -> Client:
    """
    Fetch a non-deleted client owned by the user.

    Args:
        db: Database session
        user_id: ID of the current user
        client_id: ID of the client

    Returns:
        The Client

    Raises:
        NotFoundError: If the client does not exist, is soft-deleted, or belongs to another user
    """
    client = db.scalars(
        _active_clients_query(user_id).where(Client.id == client_id)
    ).first()
    if client is None:
        raise NotFoundError("Client not found")
    return client


def list_clients(
    db: Session,
    user_id: int,
    search: str | None,
    offset: int,
    limit: int,
) -> tuple[list[Client], int]:
    """
    List the user's non-deleted clients, optionally filtered, ordered by name.

    Args:
        db: Database session
        user_id: ID of the current user
        search: Optional case-insensitive term matched against name, company, email
        offset: Row offset
        limit: Max rows to return

    Returns:
        Tuple of (clients on this page, total matching count)
    """
    stmt = _active_clients_query(user_id)
    term = (search or "").strip()
    if term:
        pattern = f"%{_escape_like(term)}%"
        stmt = stmt.where(
            or_(
                Client.name.ilike(pattern, escape=_LIKE_ESCAPE),
                Client.company.ilike(pattern, escape=_LIKE_ESCAPE),
                Client.email.ilike(pattern, escape=_LIKE_ESCAPE),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = list(
        db.scalars(
            stmt.order_by(func.lower(Client.name), Client.name, Client.id)
            .offset(offset)
            .limit(limit)
        )
    )
    return items, total


def create_client(db: Session, user_id: int, data: ClientCreate) -> Client:
    """
    Create a client for the user.

    Args:
        db: Database session
        user_id: ID of the current user
        data: Validated client payload

    Returns:
        The created Client
    """
    client = Client(user_id=user_id, **data.model_dump())
    db.add(client)
    db.commit()
    db.refresh(client)
    logger.info("Created client id=%s for user id=%s", client.id, user_id)
    return client


def get_client_detail(
    db: Session, user_id: int, client_id: int
) -> ClientDetailResponse:
    """
    Fetch a client with its invoice aggregates.

    ``invoice_count`` counts non-cancelled invoices; ``outstanding_total`` sums the
    ``total`` of invoices in ``sent`` status.

    Args:
        db: Database session
        user_id: ID of the current user
        client_id: ID of the client

    Returns:
        ClientDetailResponse

    Raises:
        NotFoundError: If the client is missing, deleted, or another user's
    """
    client = get_active_client(db, user_id, client_id)
    scoped = (Invoice.user_id == user_id, Invoice.client_id == client.id)
    invoice_count = (
        db.scalar(
            select(func.count(Invoice.id)).where(
                *scoped, Invoice.status != InvoiceStatus.CANCELLED
            )
        )
        or 0
    )
    outstanding = db.scalar(
        select(func.coalesce(func.sum(Invoice.total), 0)).where(
            *scoped, Invoice.status == InvoiceStatus.SENT
        )
    )
    outstanding_total = q(Decimal(outstanding if outstanding is not None else 0))
    return ClientDetailResponse(
        **ClientResponse.model_validate(client).model_dump(),
        invoice_count=invoice_count,
        outstanding_total=outstanding_total,
    )


def update_client(
    db: Session, user_id: int, client_id: int, data: ClientUpdate
) -> Client:
    """
    Replace all editable fields of a client.

    Args:
        db: Database session
        user_id: ID of the current user
        client_id: ID of the client
        data: Validated client payload

    Returns:
        The updated Client

    Raises:
        NotFoundError: If the client is missing, deleted, or another user's
    """
    client = get_active_client(db, user_id, client_id)
    for field, value in data.model_dump().items():
        setattr(client, field, value)
    db.commit()
    db.refresh(client)
    logger.info("Updated client id=%s for user id=%s", client.id, user_id)
    return client


def delete_client(db: Session, user_id: int, client_id: int) -> None:
    """
    Soft-delete a client.

    Args:
        db: Database session
        user_id: ID of the current user
        client_id: ID of the client

    Raises:
        NotFoundError: If the client is missing, deleted, or another user's
        ConflictError: If the client has any invoice in ``sent`` status
    """
    client = get_active_client(db, user_id, client_id)
    has_unpaid = db.scalar(
        select(
            select(Invoice.id)
            .where(
                Invoice.user_id == user_id,
                Invoice.client_id == client.id,
                Invoice.status == InvoiceStatus.SENT,
            )
            .exists()
        )
    )
    if has_unpaid:
        raise ConflictError("Client has unpaid invoices")
    client.is_deleted = True
    client.deleted_at = datetime.now(UTC)
    db.commit()
    logger.info("Soft-deleted client id=%s for user id=%s", client.id, user_id)
