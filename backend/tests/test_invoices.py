"""Invoices API: GST totals, numbering, status machine, filters, PDF, email."""

from datetime import date
from typing import Any

import aiosmtplib
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.config import settings
from app.models import BusinessProfile, Client, InvoiceStatus, User
from tests.conftest import InvoicePayloadFactory, make_client, make_invoice

BASE = "/api/v1/invoices"

MIXED_ITEMS = [
    {"description": "A", "quantity": "3", "rate": "333.33", "gst_rate": "18"},
    {"description": "B", "quantity": "1", "rate": "10.10", "gst_rate": "5"},
    {"description": "C", "quantity": "2.5", "rate": "99.99", "gst_rate": "0"},
    {"description": "D", "quantity": "1", "rate": "1234.56", "gst_rate": "28"},
]


def _create(
    client: TestClient, headers: dict[str, str], payload: dict[str, Any]
) -> dict[str, Any]:
    res = client.post(BASE, json=payload, headers=headers)
    assert res.status_code == 201, res.text
    return res.json()


@pytest.fixture
def smtp_ok(monkeypatch: pytest.MonkeyPatch) -> list[Any]:
    """Configure SMTP and capture sent messages instead of sending them."""
    sent: list[Any] = []

    async def fake_send(message: Any, **kwargs: Any) -> None:
        sent.append(message)

    monkeypatch.setattr(settings, "SMTP_HOST", "smtp.test")
    monkeypatch.setattr(aiosmtplib, "send", fake_send)
    return sent


# --- creation and GST -------------------------------------------------------


def test_intra_state_totals(
    client: TestClient,
    auth_headers: dict[str, str],
    business_profile: BusinessProfile,
    client_same_state: Client,
    invoice_payload: InvoicePayloadFactory,
) -> None:
    body = invoice_payload(client_same_state.id, items=MIXED_ITEMS)
    body["total"] = "1.00"  # must be ignored
    inv = _create(client, auth_headers, body)
    assert inv["tax_type"] == "intra_state"
    assert inv["subtotal"] == "2494.63"
    assert inv["cgst_amount"] == "263.10"
    assert inv["sgst_amount"] == "263.09"
    assert inv["igst_amount"] == "0.00"
    assert inv["total"] == "3020.82"
    assert [i["amount"] for i in inv["items"]] == [
        "999.99",
        "10.10",
        "249.98",
        "1234.56",
    ]


def test_inter_state_totals(
    client: TestClient,
    auth_headers: dict[str, str],
    business_profile: BusinessProfile,
    client_other_state: Client,
    invoice_payload: InvoicePayloadFactory,
) -> None:
    inv = _create(
        client, auth_headers, invoice_payload(client_other_state.id, items=MIXED_ITEMS)
    )
    assert inv["tax_type"] == "inter_state"
    assert inv["igst_amount"] == "526.19"
    assert inv["cgst_amount"] == inv["sgst_amount"] == "0.00"
    assert inv["total"] == "3020.82"


def test_numbering_per_financial_year(
    client: TestClient,
    auth_headers: dict[str, str],
    business_profile: BusinessProfile,
    client_same_state: Client,
    invoice_payload: InvoicePayloadFactory,
) -> None:
    cid = client_same_state.id
    numbers = [
        _create(client, auth_headers, invoice_payload(cid, issue_date=d, due_date=d))[
            "invoice_number"
        ]
        for d in ["2026-12-12", "2026-12-13", "2027-04-01", "2027-03-31"]
    ]
    assert numbers == [
        "INV/26-27/0001",
        "INV/26-27/0002",
        "INV/27-28/0001",
        "INV/26-27/0003",
    ]


def test_create_errors(
    client: TestClient,
    db: Session,
    user: User,
    other_user: User,
    auth_headers: dict[str, str],
    client_same_state: Client,
    invoice_payload: InvoicePayloadFactory,
) -> None:
    # No business profile yet
    res = client.post(
        BASE, json=invoice_payload(client_same_state.id), headers=auth_headers
    )
    assert res.status_code == 400
    assert res.json()["error"]["message"] == "Set up business profile first"

    from tests.conftest import make_profile

    make_profile(db, user)
    foreign = make_client(db, other_user)
    deleted = make_client(db, user, is_deleted=True)
    for cid in (foreign.id, deleted.id, 999999):
        assert (
            client.post(
                BASE, json=invoice_payload(cid), headers=auth_headers
            ).status_code
            == 404
        )

    cid = client_same_state.id
    for bad in [
        invoice_payload(cid, issue_date="2026-06-10", due_date="2026-06-01"),
        invoice_payload(cid, items=[]),
        invoice_payload(
            cid,
            items=[
                {"description": "x", "quantity": "1", "rate": "1", "gst_rate": "15"}
            ],
        ),
        invoice_payload(
            cid,
            items=[
                {"description": "x", "quantity": "0", "rate": "1", "gst_rate": "18"}
            ],
        ),
    ]:
        assert client.post(BASE, json=bad, headers=auth_headers).status_code == 422


# --- status machine ---------------------------------------------------------


def test_draft_edit_delete_and_locked_after_send(
    client: TestClient,
    auth_headers: dict[str, str],
    business_profile: BusinessProfile,
    client_same_state: Client,
    client_other_state: Client,
    invoice_payload: InvoicePayloadFactory,
    smtp_ok: list[Any],
) -> None:
    inv = _create(client, auth_headers, invoice_payload(client_same_state.id))
    iid = inv["id"]

    # Edit in draft: switch to the other-state client → recomputed as IGST
    res = client.put(
        f"{BASE}/{iid}",
        json=invoice_payload(client_other_state.id),
        headers=auth_headers,
    )
    assert res.status_code == 200
    assert res.json()["tax_type"] == "inter_state"
    assert res.json()["igst_amount"] == "180.00"

    sent = client.post(f"{BASE}/{iid}/send", headers=auth_headers)
    assert sent.status_code == 200, sent.text
    assert sent.json()["status"] == "sent"
    assert sent.json()["sent_at"] is not None
    assert len(smtp_ok) == 1

    assert (
        client.put(
            f"{BASE}/{iid}",
            json=invoice_payload(client_same_state.id),
            headers=auth_headers,
        ).status_code
        == 409
    )
    assert client.delete(f"{BASE}/{iid}", headers=auth_headers).status_code == 409
    assert client.post(f"{BASE}/{iid}/send", headers=auth_headers).status_code == 409

    paid = client.post(
        f"{BASE}/{iid}/mark-paid",
        json={"payment_reference": "UPI-123"},
        headers=auth_headers,
    )
    assert paid.status_code == 200
    assert paid.json()["status"] == "paid"
    assert paid.json()["payment_reference"] == "UPI-123"
    for action in ("send", "mark-paid", "cancel"):
        assert (
            client.post(f"{BASE}/{iid}/{action}", headers=auth_headers).status_code
            == 409
        )


def test_cancel_and_delete_draft(
    client: TestClient,
    auth_headers: dict[str, str],
    business_profile: BusinessProfile,
    client_same_state: Client,
    invoice_payload: InvoicePayloadFactory,
) -> None:
    a = _create(client, auth_headers, invoice_payload(client_same_state.id))
    b = _create(client, auth_headers, invoice_payload(client_same_state.id))
    assert (
        client.post(f"{BASE}/{a['id']}/mark-paid", headers=auth_headers).status_code
        == 409
    )
    res = client.post(f"{BASE}/{a['id']}/cancel", headers=auth_headers)
    assert res.status_code == 200 and res.json()["status"] == "cancelled"
    assert (
        client.post(f"{BASE}/{a['id']}/cancel", headers=auth_headers).status_code == 409
    )

    assert client.delete(f"{BASE}/{b['id']}", headers=auth_headers).status_code == 204
    assert client.get(f"{BASE}/{b['id']}", headers=auth_headers).status_code == 404


# --- listing ----------------------------------------------------------------


def test_list_filters_and_overdue(
    client: TestClient,
    db: Session,
    user: User,
    auth_headers: dict[str, str],
    client_same_state: Client,
    client_other_state: Client,
) -> None:
    make_invoice(
        db,
        user,
        client_same_state,
        status=InvoiceStatus.SENT,
        issue_date=date(2020, 1, 1),
        due_date=date(2020, 1, 15),
    )  # overdue
    make_invoice(
        db,
        user,
        client_same_state,
        status=InvoiceStatus.SENT,
        issue_date=date(2026, 6, 1),
        due_date=date(2099, 1, 1),
    )
    make_invoice(db, user, client_other_state, status=InvoiceStatus.DRAFT)
    make_invoice(
        db,
        user,
        client_other_state,
        status=InvoiceStatus.PAID,
        issue_date=date(2020, 1, 1),
        due_date=date(2020, 1, 2),
    )

    def total(query: str) -> int:
        res = client.get(f"{BASE}{query}", headers=auth_headers)
        assert res.status_code == 200, res.text
        return int(res.json()["total"])

    assert total("") == 4
    assert total("?status=sent") == 2
    assert total("?status=overdue") == 1
    assert total("?status=draft") == 1
    assert total(f"?client_id={client_other_state.id}") == 2
    assert total("?from=2026-01-01&to=2026-12-31") == 2
    assert client.get(f"{BASE}?status=bogus", headers=auth_headers).status_code == 422

    overdue = client.get(f"{BASE}?status=overdue", headers=auth_headers).json()[
        "items"
    ][0]
    assert overdue["is_overdue"] is True
    assert overdue["client"]["name"] == "Bangalore Client"
    paid = client.get(f"{BASE}?status=paid", headers=auth_headers).json()["items"][0]
    assert paid["is_overdue"] is False

    page = client.get(f"{BASE}?page=2&page_size=3", headers=auth_headers).json()
    assert len(page["items"]) == 1


# --- PDF and email ----------------------------------------------------------


def test_pdf_download(
    client: TestClient,
    auth_headers: dict[str, str],
    business_profile: BusinessProfile,
    client_same_state: Client,
    client_other_state: Client,
    invoice_payload: InvoicePayloadFactory,
) -> None:
    big = [
        {
            "description": "Retainer <b>& co</b>",
            "quantity": "1",
            "rate": "12345678.90",
            "gst_rate": "18",
        }
    ]
    for c in (client_same_state, client_other_state):
        inv = _create(
            client, auth_headers, invoice_payload(c.id, items=big, notes="Pay via UPI")
        )
        res = client.get(f"{BASE}/{inv['id']}/pdf", headers=auth_headers)
        assert res.status_code == 200
        assert res.headers["content-type"] == "application/pdf"
        assert (
            f'filename="{inv["invoice_number"]}.pdf"'
            in res.headers["content-disposition"]
        )
        assert res.content.startswith(b"%PDF")


def test_send_failures_keep_draft(
    client: TestClient,
    db: Session,
    user: User,
    auth_headers: dict[str, str],
    business_profile: BusinessProfile,
    client_same_state: Client,
    invoice_payload: InvoicePayloadFactory,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    inv = _create(client, auth_headers, invoice_payload(client_same_state.id))
    url = f"{BASE}/{inv['id']}/send"

    # SMTP not configured → 503
    res = client.post(url, headers=auth_headers)
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "SERVICE_UNAVAILABLE"

    # SMTP error → 502
    async def boom(*args: Any, **kwargs: Any) -> None:
        raise aiosmtplib.SMTPException("relay refused")

    monkeypatch.setattr(settings, "SMTP_HOST", "smtp.test")
    monkeypatch.setattr(aiosmtplib, "send", boom)
    res = client.post(url, headers=auth_headers)
    assert res.status_code == 502
    assert res.json()["error"]["code"] == "EMAIL_FAILED"
    assert (
        client.get(f"{BASE}/{inv['id']}", headers=auth_headers).json()["status"]
        == "draft"
    )

    # Client without email → 400
    no_email = make_client(db, user, name="No Mail", email=None)
    inv2 = _create(client, auth_headers, invoice_payload(no_email.id))
    assert (
        client.post(f"{BASE}/{inv2['id']}/send", headers=auth_headers).status_code
        == 400
    )


def test_send_success_attaches_pdf(
    client: TestClient,
    auth_headers: dict[str, str],
    business_profile: BusinessProfile,
    client_same_state: Client,
    invoice_payload: InvoicePayloadFactory,
    smtp_ok: list[Any],
) -> None:
    inv = _create(client, auth_headers, invoice_payload(client_same_state.id))
    assert (
        client.post(f"{BASE}/{inv['id']}/send", headers=auth_headers).status_code == 200
    )
    message = smtp_ok[0]
    assert message["To"] == "blr@example.com"
    assert inv["invoice_number"] in message["Subject"]
    attachments = [p for p in message.iter_attachments()]
    assert len(attachments) == 1
    assert attachments[0].get_filename() == f"{inv['invoice_number']}.pdf"
    assert attachments[0].get_content().startswith(b"%PDF")


# --- GST compliance (CGST Rules 46 and 49) ----------------------------------


def test_invoice_number_fits_gst_limit() -> None:
    from app.exceptions import BadRequestError
    from app.services.invoice_service import format_invoice_number

    longest = format_invoice_number("ABCDE", "2026-27", 9999)
    assert longest == "ABCDE/26-27/9999"
    assert len(longest) == 16
    with pytest.raises(BadRequestError):
        format_invoice_number("ABCDE", "2026-27", 10000)


def test_registered_supplier_issues_tax_invoice(
    client: TestClient,
    auth_headers: dict[str, str],
    business_profile: BusinessProfile,
    client_same_state: Client,
    invoice_payload: InvoicePayloadFactory,
) -> None:
    inv = _create(client, auth_headers, invoice_payload(client_same_state.id))
    assert inv["document_type"] == "tax_invoice"
    assert inv["cgst_amount"] == "90.00"


def test_unregistered_supplier_issues_bill_of_supply(
    client: TestClient,
    db: Session,
    user: User,
    auth_headers: dict[str, str],
    client_same_state: Client,
    invoice_payload: InvoicePayloadFactory,
) -> None:
    from tests.conftest import make_profile

    make_profile(db, user, gstin=None)
    inv = _create(
        client, auth_headers, invoice_payload(client_same_state.id, items=MIXED_ITEMS)
    )
    assert inv["document_type"] == "bill_of_supply"
    assert inv["cgst_amount"] == inv["sgst_amount"] == inv["igst_amount"] == "0.00"
    assert inv["total"] == inv["subtotal"] == "2494.63"
    assert {i["gst_rate"] for i in inv["items"]} == {"0.00"}
    pdf = client.get(f"{BASE}/{inv['id']}/pdf", headers=auth_headers)
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")


def test_document_type_is_snapshotted(
    client: TestClient,
    db: Session,
    user: User,
    auth_headers: dict[str, str],
    client_same_state: Client,
    invoice_payload: InvoicePayloadFactory,
) -> None:
    from tests.conftest import make_profile

    profile = make_profile(db, user, gstin=None)
    inv = _create(client, auth_headers, invoice_payload(client_same_state.id))
    profile.gstin = "29ABCDE1234F1Z5"  # registers later
    db.commit()
    again = client.get(f"{BASE}/{inv['id']}", headers=auth_headers).json()
    assert again["document_type"] == "bill_of_supply"


def test_b2b_requires_hsn_sac(
    client: TestClient,
    db: Session,
    user: User,
    auth_headers: dict[str, str],
    business_profile: BusinessProfile,
    invoice_payload: InvoicePayloadFactory,
) -> None:
    registered = make_client(db, user, gstin="29AAACR5055K1Z5", name="Registered Co")
    no_code = [
        {"description": "Design", "quantity": "1", "rate": "100", "gst_rate": "18"}
    ]
    res = client.post(
        BASE, json=invoice_payload(registered.id, items=no_code), headers=auth_headers
    )
    assert res.status_code == 400
    assert "HSN/SAC" in res.json()["error"]["message"]
    # With a code it's accepted.
    _create(client, auth_headers, invoice_payload(registered.id))
