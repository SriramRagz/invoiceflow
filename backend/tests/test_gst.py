"""Unit tests for the pure GST functions in app.services.gst."""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal

import pytest

from app.models.invoice import TaxType
from app.services import gst
from app.utils.money import q

D = Decimal


@dataclass(frozen=True)
class Line:
    """Minimal LineInput implementation."""

    quantity: Decimal
    rate: Decimal
    gst_rate: Decimal


def line(qty: str, rate: str, gst_rate: str) -> Line:
    return Line(D(qty), D(rate), D(gst_rate))


# --------------------------------------------------------------------- financial year


@pytest.mark.parametrize(
    ("d", "expected"),
    [
        (date(2027, 3, 31), "2026-27"),
        (date(2027, 4, 1), "2027-28"),
        (date(2026, 4, 1), "2026-27"),
        (date(2026, 3, 31), "2025-26"),
        (date(2027, 1, 1), "2026-27"),
        (date(2026, 12, 31), "2026-27"),
        (date(2099, 4, 1), "2099-00"),
        (date(2009, 6, 1), "2009-10"),
    ],
)
def test_financial_year_boundaries(d: date, expected: str) -> None:
    assert gst.financial_year(d) == expected


# --------------------------------------------------------------------- rates


@pytest.mark.parametrize("rate", ["0", "5", "12", "18", "28", "18.00", "5.0"])
def test_allowed_gst_rates(rate: str) -> None:
    assert gst.validate_gst_rate(D(rate)) == D(rate)


@pytest.mark.parametrize("rate", ["3", "17.99", "-18", "100", "28.01"])
def test_disallowed_gst_rates(rate: str) -> None:
    with pytest.raises(ValueError, match="gst_rate must be one of"):
        gst.validate_gst_rate(D(rate))


def test_compute_line_rejects_bad_rate() -> None:
    with pytest.raises(ValueError):
        gst.compute_line(D("1"), D("100"), D("10"))


def test_compute_totals_rejects_bad_rate() -> None:
    with pytest.raises(ValueError):
        gst.compute_totals([line("1", "100", "7")], "29", "29")


# --------------------------------------------------------------------- lines


def test_compute_line_basic() -> None:
    assert gst.compute_line(D("2"), D("500"), D("18")) == (D("1000.00"), D("180.00"))


def test_compute_line_rounds_amount_half_up() -> None:
    # 1.5 * 0.33 = 0.495 -> 0.50 (half-up), tax 0.50 * 5% = 0.025 -> 0.03
    assert gst.compute_line(D("1.5"), D("0.33"), D("5")) == (D("0.50"), D("0.03"))


def test_compute_line_zero_rate() -> None:
    assert gst.compute_line(D("3"), D("99.99"), D("0")) == (D("299.97"), D("0.00"))


def test_tax_type_for() -> None:
    assert gst.tax_type_for("29", "29") is TaxType.INTRA_STATE
    assert gst.tax_type_for("29 ", " 29") is TaxType.INTRA_STATE
    assert gst.tax_type_for("29", "27") is TaxType.INTER_STATE


# --------------------------------------------------------------------- totals


def test_intra_state_split_even() -> None:
    totals = gst.compute_totals([line("1", "1000", "18")], "29", "29")
    assert totals.tax_type is TaxType.INTRA_STATE
    assert totals.subtotal == D("1000.00")
    assert totals.cgst == D("90.00")
    assert totals.sgst == D("90.00")
    assert totals.igst == D("0.00")
    assert totals.total == D("1180.00")


def test_intra_state_split_odd_paise() -> None:
    # amount 10.20 @5% -> tax 0.51 -> cgst 0.26, sgst 0.25
    totals = gst.compute_totals([line("1", "10.20", "5")], "29", "29")
    ln = totals.lines[0]
    assert ln.tax == D("0.51")
    assert ln.cgst == D("0.26")
    assert ln.sgst == D("0.25")
    assert ln.cgst + ln.sgst == ln.tax
    assert totals.cgst == D("0.26")
    assert totals.sgst == D("0.25")
    assert totals.total == D("10.71")


def test_inter_state_igst() -> None:
    totals = gst.compute_totals([line("1", "1000", "18")], "29", "27")
    assert totals.tax_type is TaxType.INTER_STATE
    assert totals.cgst == D("0.00")
    assert totals.sgst == D("0.00")
    assert totals.igst == D("180.00")
    assert totals.total == D("1180.00")
    assert totals.lines[0].igst == D("180.00")


def test_inter_state_odd_paise_goes_entirely_to_igst() -> None:
    totals = gst.compute_totals([line("1", "10.20", "5")], "29", "27")
    assert totals.igst == D("0.51")
    assert totals.cgst == totals.sgst == D("0.00")


def test_mixed_rates_intra() -> None:
    items = [
        line("2", "500", "18"),  # 1000.00, tax 180.00
        line("1", "250", "5"),  # 250.00, tax 12.50
        line("3", "100", "0"),  # 300.00, tax 0
        line("1", "99.99", "28"),  # 99.99, tax 27.9972 -> 28.00
        line("1", "10", "12"),  # 10.00, tax 1.20
    ]
    totals = gst.compute_totals(items, "29", "29")
    assert totals.subtotal == D("1659.99")
    tax = D("180.00") + D("12.50") + D("0") + D("28.00") + D("1.20")
    assert totals.cgst + totals.sgst == tax
    # 12.50 splits 6.25/6.25; 28.00 -> 14/14; 1.20 -> 0.60/0.60
    assert totals.cgst == D("110.85")
    assert totals.sgst == D("110.85")
    assert totals.igst == D("0.00")
    assert totals.total == totals.subtotal + tax == D("1881.69")
    assert [ln.amount for ln in totals.lines] == [
        D("1000.00"),
        D("250.00"),
        D("300.00"),
        D("99.99"),
        D("10.00"),
    ]


def test_mixed_rates_inter() -> None:
    items = [line("2", "500", "18"), line("1", "250", "5"), line("1", "99.99", "28")]
    totals = gst.compute_totals(items, "29", "27")
    assert totals.igst == D("220.50")
    assert totals.subtotal == D("1349.99")
    assert totals.total == D("1570.49")


def test_rounding_three_times_333_33() -> None:
    totals = gst.compute_totals([line("3", "333.33", "18")], "29", "27")
    assert totals.subtotal == D("999.99")
    assert totals.igst == D("180.00")  # 179.9982 -> 180.00
    assert totals.total == D("1179.99")


def test_rounding_three_times_333_33_intra() -> None:
    totals = gst.compute_totals([line("3", "333.33", "18")], "29", "29")
    assert totals.subtotal == D("999.99")
    assert totals.cgst == D("90.00")
    assert totals.sgst == D("90.00")


def test_multiple_odd_lines_cgst_gets_extra_paisa_each_line() -> None:
    items = [line("1", "10.20", "5"), line("1", "10.20", "5"), line("1", "10.20", "5")]
    totals = gst.compute_totals(items, "29", "29")
    assert totals.cgst == D("0.78")
    assert totals.sgst == D("0.75")
    assert totals.cgst + totals.sgst == D("1.53")


def test_empty_items() -> None:
    totals = gst.compute_totals([], "29", "29")
    assert totals.subtotal == totals.total == D("0.00")
    assert totals.lines == []


@pytest.mark.parametrize("client_state", ["29", "27"])
@pytest.mark.parametrize(
    "items",
    [
        [("1", "10.20", "5")],
        [("3", "333.33", "18"), ("0.5", "1.01", "28"), ("7", "13.37", "12")],
        [("1.25", "0.07", "5"), ("2.5", "19.99", "18"), ("1", "0.01", "28")],
        [("10", "0", "18")],
    ],
)
def test_totals_invariants(
    client_state: str, items: list[tuple[str, str, str]]
) -> None:
    lines = [line(*i) for i in items]
    totals = gst.compute_totals(lines, "29", client_state)
    line_tax_sum = sum((ln.tax for ln in totals.lines), D("0"))
    assert totals.cgst + totals.sgst + totals.igst == line_tax_sum
    assert totals.subtotal == sum((ln.amount for ln in totals.lines), D("0"))
    assert totals.total == totals.subtotal + totals.cgst + totals.sgst + totals.igst
    for ln in totals.lines:
        assert ln.cgst + ln.sgst + ln.igst == ln.tax
        assert q(ln.amount) == ln.amount and q(ln.tax) == ln.tax
    if client_state == "29":
        assert totals.igst == D("0.00")
        assert totals.cgst - totals.sgst >= 0
    else:
        assert totals.cgst == totals.sgst == D("0.00")


def test_money_q_half_up() -> None:
    assert q(D("0.005")) == D("0.01")
    assert q(D("0.004")) == D("0.00")
    assert q(D("2.675")) == D("2.68")
    assert q(D("-0.005")) == D("-0.01")
