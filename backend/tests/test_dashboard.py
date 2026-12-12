"""Dashboard: summary aggregates (with a fixed 'today') and recent invoices."""

from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Client, InvoiceStatus, User
from app.services import dashboard_service
from tests.conftest import make_client, make_invoice

IST = ZoneInfo("Asia/Kolkata")
TODAY = date(2026, 12, 12)


def test_summary_numbers(
    db: Session, user: User, other_user: User, client_same_state: Client
) -> None:
    c = client_same_state
    make_invoice(
        db, user, c, total="100.00", status=InvoiceStatus.DRAFT, issue_date=TODAY
    )
    make_invoice(
        db,
        user,
        c,
        total="200.00",
        status=InvoiceStatus.SENT,
        issue_date=TODAY,
        due_date=date(2026, 12, 30),
    )
    make_invoice(
        db,
        user,
        c,
        total="300.50",
        status=InvoiceStatus.SENT,
        issue_date=date(2026, 12, 1),
        due_date=date(2026, 12, 5),
    )  # overdue
    make_invoice(
        db,
        user,
        c,
        total="400.25",
        status=InvoiceStatus.PAID,
        issue_date=TODAY,
        paid_at=datetime(2026, 12, 10, 12, 0, tzinfo=IST),
    )
    make_invoice(
        db,
        user,
        c,
        total="500.00",
        status=InvoiceStatus.PAID,
        issue_date=date(2026, 11, 3),
        paid_at=datetime(2026, 11, 20, tzinfo=IST),
    )
    make_invoice(
        db, user, c, total="600.00", status=InvoiceStatus.CANCELLED, issue_date=TODAY
    )
    # 00:30 IST on 1 Dec is still 30 Nov in UTC; must count as December.
    make_invoice(
        db,
        user,
        c,
        total="10.00",
        status=InvoiceStatus.PAID,
        issue_date=date(2026, 11, 28),
        paid_at=datetime(2026, 12, 1, 0, 30, tzinfo=IST),
    )
    make_invoice(
        db,
        other_user,
        make_client(db, other_user),
        total="999.99",
        status=InvoiceStatus.SENT,
        issue_date=TODAY,
        sequence=1,
    )

    s = dashboard_service.get_summary(db, user.id, today=TODAY)
    assert str(s.total_billed) == "1410.75"
    assert str(s.total_paid) == "910.25"
    assert str(s.total_outstanding) == "500.50"
    assert s.overdue_count == 1
    assert str(s.overdue_amount) == "300.50"
    counts = s.invoice_counts_by_status
    assert (
        counts.draft,
        counts.sent,
        counts.paid,
        counts.cancelled,
        counts.overdue,
    ) == (1, 2, 3, 1, 1)
    assert str(s.this_month_billed) == "900.75"  # 200 + 300.50 + 400.25
    assert str(s.this_month_paid) == "410.25"  # 400.25 + 10.00


def test_summary_endpoint_empty_user(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    res = client.get("/api/v1/dashboard/summary", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    for key in (
        "total_billed",
        "total_paid",
        "total_outstanding",
        "overdue_amount",
        "this_month_billed",
        "this_month_paid",
    ):
        assert data[key] == "0.00"
    assert data["invoice_counts_by_status"] == {
        "draft": 0,
        "sent": 0,
        "paid": 0,
        "cancelled": 0,
        "overdue": 0,
    }
    assert client.get("/api/v1/dashboard/summary").status_code == 401


def test_recent_invoices(
    client: TestClient,
    db: Session,
    user: User,
    auth_headers: dict[str, str],
    client_same_state: Client,
) -> None:
    created = [
        make_invoice(db, user, client_same_state, total=f"{i}.00") for i in range(1, 8)
    ]
    res = client.get("/api/v1/dashboard/recent-invoices", headers=auth_headers)
    assert res.status_code == 200
    ids = [i["id"] for i in res.json()]
    assert ids == [inv.id for inv in reversed(created)][:5]
    assert res.json()[0]["client"]["name"] == "Bangalore Client"

    assert (
        len(
            client.get(
                "/api/v1/dashboard/recent-invoices?limit=2", headers=auth_headers
            ).json()
        )
        == 2
    )
    for bad in (0, 21):
        assert (
            client.get(
                f"/api/v1/dashboard/recent-invoices?limit={bad}", headers=auth_headers
            ).status_code
            == 422
        )
