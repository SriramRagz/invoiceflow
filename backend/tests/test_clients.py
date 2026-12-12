"""Clients API: CRUD, search, pagination, soft delete, detail aggregates, validation."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Client, InvoiceStatus, User
from tests.conftest import make_client, make_invoice

BASE = "/api/v1/clients"


def _create(client: TestClient, headers: dict[str, str], **body: object) -> dict:
    payload = {"name": "Ravi Kumar", "state_code": "29", **body}
    res = client.post(BASE, json=payload, headers=headers)
    assert res.status_code == 201, res.text
    return res.json()


def test_requires_auth(client: TestClient) -> None:
    assert client.get(BASE).status_code == 401


def test_create_normalizes_fields(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    data = _create(
        client,
        auth_headers,
        gstin="29abcde1234f1z5",
        email="",
        company="  ",
        pincode="560001",
    )
    assert data["gstin"] == "29ABCDE1234F1Z5"
    assert data["state"] == "Karnataka"
    assert data["email"] is None
    assert data["company"] is None


def test_create_validation_errors(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    bad_bodies = [
        {
            "name": "A",
            "state_code": "27",
            "gstin": "29ABCDE1234F1Z5",
        },  # GSTIN/state mismatch
        {"name": "A", "state_code": "99"},
        {"name": "A"},
        {"name": "", "state_code": "29"},
        {"name": "A", "state_code": "29", "pincode": "012345"},
        {"name": "A", "state_code": "29", "email": "not-an-email"},
    ]
    for body in bad_bodies:
        res = client.post(BASE, json=body, headers=auth_headers)
        assert res.status_code == 422, body
        assert res.json()["error"]["code"] == "VALIDATION_ERROR"


def test_list_search_and_pagination(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    for name in ["Charlie", "alpha", "Bravo 100% Ltd", "Delta_Co"]:
        _create(client, auth_headers, name=name)

    res = client.get(BASE, headers=auth_headers).json()
    assert res["total"] == 4
    assert [c["name"] for c in res["items"]] == [
        "alpha",
        "Bravo 100% Ltd",
        "Charlie",
        "Delta_Co",
    ]

    page2 = client.get(f"{BASE}?page=2&page_size=3", headers=auth_headers).json()
    assert page2["page"] == 2 and page2["page_size"] == 3
    assert [c["name"] for c in page2["items"]] == ["Delta_Co"]

    assert client.get(f"{BASE}?search=ALPHA", headers=auth_headers).json()["total"] == 1
    # % and _ are matched literally, not as wildcards.
    assert client.get(f"{BASE}?search=%25", headers=auth_headers).json()["total"] == 1
    assert client.get(f"{BASE}?search=_", headers=auth_headers).json()["total"] == 1


def test_get_update_and_detail(
    client: TestClient, db: Session, user: User, auth_headers: dict[str, str]
) -> None:
    created = _create(client, auth_headers, email="ravi@example.com")
    cid = created["id"]

    detail = client.get(f"{BASE}/{cid}", headers=auth_headers).json()
    assert detail["invoice_count"] == 0
    assert detail["outstanding_total"] == "0.00"

    res = client.put(
        f"{BASE}/{cid}",
        json={"name": "Ravi K", "state_code": "27", "email": "r@example.com"},
        headers=auth_headers,
    )
    assert res.status_code == 200
    assert res.json()["state"] == "Maharashtra"
    assert res.json()["name"] == "Ravi K"

    model = db.get(Client, cid)
    assert model is not None
    make_invoice(db, user, model, total="100.50", status=InvoiceStatus.SENT)
    make_invoice(db, user, model, total="200.25", status=InvoiceStatus.SENT)
    make_invoice(db, user, model, total="50.00", status=InvoiceStatus.DRAFT)
    make_invoice(db, user, model, total="70.00", status=InvoiceStatus.CANCELLED)
    make_invoice(db, user, model, total="80.00", status=InvoiceStatus.PAID)

    detail = client.get(f"{BASE}/{cid}", headers=auth_headers).json()
    assert detail["invoice_count"] == 4  # cancelled excluded
    assert detail["outstanding_total"] == "300.75"  # sent only


def test_delete_soft_and_conflict(
    client: TestClient, db: Session, user: User, auth_headers: dict[str, str]
) -> None:
    owing = make_client(db, user, name="Owes Money")
    make_invoice(db, user, owing, status=InvoiceStatus.SENT)
    res = client.delete(f"{BASE}/{owing.id}", headers=auth_headers)
    assert res.status_code == 409
    assert res.json()["error"]["message"] == "Client has unpaid invoices"

    cid = _create(client, auth_headers, name="Gone Soon")["id"]
    assert client.delete(f"{BASE}/{cid}", headers=auth_headers).status_code == 204
    assert client.get(f"{BASE}/{cid}", headers=auth_headers).status_code == 404
    assert (
        client.put(
            f"{BASE}/{cid}",
            json={"name": "x", "state_code": "29"},
            headers=auth_headers,
        ).status_code
        == 404
    )
    names = [c["name"] for c in client.get(BASE, headers=auth_headers).json()["items"]]
    assert "Gone Soon" not in names


def test_missing_client_404(client: TestClient, auth_headers: dict[str, str]) -> None:
    res = client.get(f"{BASE}/999999", headers=auth_headers)
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "NOT_FOUND"
