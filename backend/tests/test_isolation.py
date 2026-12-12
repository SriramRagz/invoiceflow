"""Multi-tenancy: another user can never see or change this user's data (always 404)."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Client, InvoiceStatus, User
from tests.conftest import make_invoice, make_profile

CLIENT_ENDPOINTS = [
    ("GET", "/api/v1/clients/{cid}", None),
    ("PUT", "/api/v1/clients/{cid}", {"name": "Hijack", "state_code": "29"}),
    ("DELETE", "/api/v1/clients/{cid}", None),
]
INVOICE_ENDPOINTS = [
    ("GET", "/api/v1/invoices/{iid}", None),
    ("PUT", "/api/v1/invoices/{iid}", "invoice_body"),
    ("DELETE", "/api/v1/invoices/{iid}", None),
    ("POST", "/api/v1/invoices/{iid}/send", None),
    ("POST", "/api/v1/invoices/{iid}/mark-paid", None),
    ("POST", "/api/v1/invoices/{iid}/cancel", None),
    ("GET", "/api/v1/invoices/{iid}/pdf", None),
]


@pytest.mark.parametrize(
    ("method", "path", "body"), CLIENT_ENDPOINTS + INVOICE_ENDPOINTS
)
def test_other_user_gets_404(
    client: TestClient,
    db: Session,
    user: User,
    other_user: User,
    other_auth_headers: dict[str, str],
    client_same_state: Client,
    method: str,
    path: str,
    body: object,
) -> None:
    make_profile(db, user)
    make_profile(db, other_user)  # so a 400 "no profile" can't mask a missing check
    invoice = make_invoice(db, user, client_same_state, status=InvoiceStatus.DRAFT)
    if body == "invoice_body":
        body = {
            "client_id": client_same_state.id,
            "issue_date": "2026-06-01",
            "due_date": "2026-06-02",
            "items": [
                {"description": "x", "quantity": "1", "rate": "1", "gst_rate": "18"}
            ],
        }
    url = path.format(cid=client_same_state.id, iid=invoice.id)
    res = client.request(method, url, json=body, headers=other_auth_headers)
    assert res.status_code == 404, (method, url, res.status_code, res.text)

    # And the owner's data is unchanged.
    db.refresh(invoice)
    db.refresh(client_same_state)
    assert invoice.status == InvoiceStatus.DRAFT
    assert client_same_state.is_deleted is False
    assert client_same_state.name == "Bangalore Client"


def test_lists_and_settings_never_leak(
    client: TestClient,
    db: Session,
    user: User,
    other_auth_headers: dict[str, str],
    client_same_state: Client,
) -> None:
    make_profile(db, user)
    make_invoice(db, user, client_same_state, status=InvoiceStatus.SENT)
    assert (
        client.get("/api/v1/clients", headers=other_auth_headers).json()["total"] == 0
    )
    assert (
        client.get("/api/v1/invoices", headers=other_auth_headers).json()["total"] == 0
    )
    assert (
        client.get(
            "/api/v1/dashboard/recent-invoices", headers=other_auth_headers
        ).json()
        == []
    )
    assert (
        client.get("/api/v1/dashboard/summary", headers=other_auth_headers).json()[
            "total_billed"
        ]
        == "0.00"
    )
    assert client.get("/api/v1/settings", headers=other_auth_headers).status_code == 404


def test_cannot_invoice_another_users_client(
    client: TestClient,
    db: Session,
    other_user: User,
    other_auth_headers: dict[str, str],
    client_same_state: Client,
) -> None:
    make_profile(db, other_user)
    body = {
        "client_id": client_same_state.id,
        "issue_date": "2026-06-01",
        "due_date": "2026-06-02",
        "items": [{"description": "x", "quantity": "1", "rate": "1", "gst_rate": "18"}],
    }
    assert (
        client.post(
            "/api/v1/invoices", json=body, headers=other_auth_headers
        ).status_code
        == 404
    )
