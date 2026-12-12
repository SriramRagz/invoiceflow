"""Shared pytest fixtures: test database, transactional sessions, API client, users and data.

Each test runs inside an outer connection-level transaction that is rolled back at the
end; the Session joins it with ``join_transaction_mode="create_savepoint"`` so service
code can freely call ``commit()`` / ``rollback()`` without leaking state between tests.
"""

import os
from collections.abc import Callable, Generator
from datetime import date
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session

from app.auth.jwt import create_access_token, hash_password
from app.config import settings
from app.database import Base, get_db, resolve_database_url
from app.main import app
from app.models import BusinessProfile, Client, Invoice, InvoiceItem, User
from app.models.invoice import InvoiceStatus, TaxType
from app.rate_limit import limiter
from app.services import gst

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql+psycopg2://postgres:postgres@localhost:5432/invoiceflow_test",
)

PASSWORD = "password123"
# Hashing once keeps the suite fast (bcrypt is deliberately slow).
_PASSWORD_HASH = hash_password(PASSWORD)


@pytest.fixture(scope="session")
def engine() -> Generator[Engine, None, None]:
    """Create the schema once per test session on the dedicated test database."""
    url = resolve_database_url(TEST_DATABASE_URL)
    if url.database != "invoiceflow_test" and not os.environ.get("ALLOW_ANY_TEST_DB"):
        raise RuntimeError(f"Refusing to run tests against database {url.database!r}")
    eng = create_engine(url)
    Base.metadata.drop_all(bind=eng)
    Base.metadata.create_all(bind=eng)
    yield eng
    Base.metadata.drop_all(bind=eng)
    eng.dispose()


@pytest.fixture
def db(engine: Engine) -> Generator[Session, None, None]:
    """A Session bound to a connection whose outer transaction is always rolled back."""
    connection = engine.connect()
    transaction = connection.begin()
    session = Session(
        bind=connection,
        join_transaction_mode="create_savepoint",
        autoflush=False,
        expire_on_commit=True,
    )
    try:
        yield session
    finally:
        session.close()
        if transaction.is_active:
            transaction.rollback()
        connection.close()


@pytest.fixture(autouse=True)
def _disable_rate_limit() -> Generator[None, None, None]:
    """Rate limiting is off for normal tests (one dedicated test re-enables it)."""
    limiter.reset()
    limiter.enabled = False
    yield
    limiter.enabled = False
    limiter.reset()


@pytest.fixture(autouse=True)
def _external_services_unconfigured(monkeypatch: pytest.MonkeyPatch) -> None:
    """Start every test with SMTP and Google unconfigured, regardless of local .env."""
    monkeypatch.setattr(settings, "SMTP_HOST", "")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "")
    monkeypatch.setattr(settings, "FRONTEND_URL", "http://localhost:3000")
    monkeypatch.setattr(settings, "BACKEND_URL", "http://localhost:8000")


@pytest.fixture
def client(db: Session) -> Generator[TestClient, None, None]:
    """FastAPI TestClient using the transactional test session."""

    def _override_get_db() -> Generator[Session, None, None]:
        yield db

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


# --------------------------------------------------------------------------- users


def make_user(db: Session, email: str, password: str = PASSWORD, **kwargs: Any) -> User:
    """Insert a user with a bcrypt-hashed password."""
    hashed = _PASSWORD_HASH if password == PASSWORD else hash_password(password)
    user = User(email=email, hashed_password=hashed, **kwargs)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def headers_for(user: User) -> dict[str, str]:
    """Bearer auth headers for a user."""
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


@pytest.fixture
def user(db: Session) -> User:
    """The primary test user."""
    return make_user(db, "owner@example.com", full_name="Owner User")


@pytest.fixture
def auth_headers(user: User) -> dict[str, str]:
    """Auth headers for ``user``."""
    return headers_for(user)


@pytest.fixture
def other_user(db: Session) -> User:
    """A second, unrelated user (for isolation tests)."""
    return make_user(db, "intruder@example.com", full_name="Other User")


@pytest.fixture
def other_auth_headers(other_user: User) -> dict[str, str]:
    """Auth headers for ``other_user``."""
    return headers_for(other_user)


# --------------------------------------------------------------------------- data


def make_profile(
    db: Session, user: User, state_code: str = "29", **kwargs: Any
) -> BusinessProfile:
    """Insert a business profile for a user."""
    values: dict[str, Any] = {
        "business_name": "Acme Studio",
        "email": "billing@acme.example",
        "address_line1": "1 MG Road",
        "city": "Bengaluru",
        "state": "Karnataka" if state_code == "29" else "Maharashtra",
        "state_code": state_code,
        "pincode": "560001",
        "invoice_prefix": "INV",
        "gstin": f"{state_code}ABCDE1234F1Z5",
    }
    values.update(kwargs)
    profile = BusinessProfile(user_id=user.id, **values)
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


def make_client(
    db: Session, user: User, state_code: str = "29", **kwargs: Any
) -> Client:
    """Insert a client for a user."""
    values: dict[str, Any] = {
        "name": "Client Co",
        "email": "client@example.com",
        "state": "Karnataka" if state_code == "29" else "Maharashtra",
        "state_code": state_code,
    }
    values.update(kwargs)
    client = Client(user_id=user.id, **values)
    db.add(client)
    db.commit()
    db.refresh(client)
    return client


def make_invoice(
    db: Session,
    user: User,
    client: Client,
    *,
    total: str = "1180.00",
    status: InvoiceStatus = InvoiceStatus.DRAFT,
    issue_date: date = date(2026, 6, 1),
    due_date: date | None = None,
    sequence: int | None = None,
    **kwargs: Any,
) -> Invoice:
    """Insert an invoice directly (bypassing the service) with a single line item.

    ``total`` is taken as the grand total for an intra-state 18% invoice; subtotal and
    tax are back-computed only roughly since dashboard/client aggregates use ``total``.
    """
    fy = gst.financial_year(issue_date)
    if sequence is None:
        existing = db.query(Invoice).filter(Invoice.user_id == user.id).count()
        sequence = existing + 1
    total_dec = Decimal(total)
    invoice = Invoice(
        user_id=user.id,
        client_id=client.id,
        invoice_number=f"INV-{fy}-{sequence:04d}",
        financial_year=fy,
        sequence=sequence,
        issue_date=issue_date,
        due_date=due_date or issue_date,
        status=status,
        tax_type=TaxType.INTRA_STATE,
        subtotal=total_dec,
        cgst_amount=Decimal("0.00"),
        sgst_amount=Decimal("0.00"),
        igst_amount=Decimal("0.00"),
        total=total_dec,
        **kwargs,
    )
    invoice.items = [
        InvoiceItem(
            description="Work",
            quantity=Decimal(1),
            rate=total_dec,
            gst_rate=Decimal(0),
            amount=total_dec,
            position=0,
        )
    ]
    db.add(invoice)
    db.commit()
    db.refresh(invoice)
    return invoice


@pytest.fixture
def business_profile(db: Session, user: User) -> BusinessProfile:
    """Business profile for ``user`` in Karnataka (29)."""
    return make_profile(db, user, "29")


@pytest.fixture
def client_same_state(db: Session, user: User) -> Client:
    """A Karnataka (29) client of ``user`` with an email."""
    return make_client(db, user, "29", name="Bangalore Client", email="blr@example.com")


@pytest.fixture
def client_other_state(db: Session, user: User) -> Client:
    """A Maharashtra (27) client of ``user`` with an email."""
    return make_client(db, user, "27", name="Mumbai Client", email="mum@example.com")


InvoicePayloadFactory = Callable[..., dict[str, Any]]


@pytest.fixture
def invoice_payload() -> InvoicePayloadFactory:
    """Factory for a valid POST /invoices body."""

    def _make(client_id: int, **overrides: Any) -> dict[str, Any]:
        body: dict[str, Any] = {
            "client_id": client_id,
            "issue_date": "2026-06-01",
            "due_date": "2026-06-15",
            "notes": "Thanks",
            "items": [
                {
                    "description": "Design work",
                    "hsn_sac": "998391",
                    "quantity": "1",
                    "rate": "1000.00",
                    "gst_rate": "18",
                }
            ],
        }
        body.update(overrides)
        return body

    return _make
