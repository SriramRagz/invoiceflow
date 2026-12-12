"""GST calculations: pure functions, no database access.

All money is ``Decimal`` and is rounded half-up to 2 places per line and per tax
component (see ``app.utils.money.q``). Totals are always derived on the server.
"""

from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from typing import Protocol

from app.models.invoice import TaxType
from app.utils.money import q

ALLOWED_GST_RATES: frozenset[Decimal] = frozenset(
    Decimal(r) for r in ("0", "5", "12", "18", "28")
)
ZERO = Decimal("0.00")
HUNDRED = Decimal(100)


class LineInput(Protocol):
    """Anything with the three numeric fields of an invoice line."""

    @property
    def quantity(self) -> Decimal:
        """Quantity of units."""
        ...

    @property
    def rate(self) -> Decimal:
        """Price per unit (pre-tax)."""
        ...

    @property
    def gst_rate(self) -> Decimal:
        """GST percentage, one of ``ALLOWED_GST_RATES``."""
        ...


@dataclass(frozen=True)
class LineTotals:
    """Computed amounts for one invoice line."""

    amount: Decimal
    tax: Decimal
    cgst: Decimal
    sgst: Decimal
    igst: Decimal


@dataclass(frozen=True)
class Totals:
    """Computed invoice totals plus per-line breakdown (same order as the input)."""

    tax_type: TaxType
    subtotal: Decimal
    cgst: Decimal
    sgst: Decimal
    igst: Decimal
    total: Decimal
    lines: list[LineTotals] = field(default_factory=list)


def financial_year(d: date) -> str:
    """
    Return the Indian financial year (1 April to 31 March) containing ``d``.

    Args:
        d: Any date

    Returns:
        FY label like "2026-27" (Jan-Mar belong to the FY that started the previous April)
    """
    start = d.year if d.month >= 4 else d.year - 1
    return f"{start}-{(start + 1) % 100:02d}"


def validate_gst_rate(gst_rate: Decimal) -> Decimal:
    """
    Check that a GST rate is one of the allowed slabs.

    Args:
        gst_rate: GST percentage

    Returns:
        The rate unchanged

    Raises:
        ValueError: If the rate is not 0, 5, 12, 18 or 28
    """
    if gst_rate not in ALLOWED_GST_RATES:
        raise ValueError("gst_rate must be one of 0, 5, 12, 18, 28")
    return gst_rate


def compute_line(
    quantity: Decimal, rate: Decimal, gst_rate: Decimal
) -> tuple[Decimal, Decimal]:
    """
    Compute the pre-tax amount and the GST for a single line.

    Args:
        quantity: Number of units
        rate: Price per unit
        gst_rate: GST percentage (0, 5, 12, 18 or 28)

    Returns:
        (amount, tax), where amount = q(quantity * rate) and tax = q(amount * gst_rate / 100)

    Raises:
        ValueError: If the GST rate is not allowed
    """
    validate_gst_rate(gst_rate)
    amount = q(quantity * rate)
    tax = q(amount * gst_rate / HUNDRED)
    return amount, tax


def tax_type_for(business_state_code: str, client_state_code: str) -> TaxType:
    """
    Decide the GST split from the supplier and place-of-supply state codes.

    Args:
        business_state_code: Seller's GST state code
        client_state_code: Buyer's GST state code (place of supply)

    Returns:
        INTRA_STATE if the codes match, else INTER_STATE
    """
    if business_state_code.strip() == client_state_code.strip():
        return TaxType.INTRA_STATE
    return TaxType.INTER_STATE


def compute_totals(
    items: Sequence[LineInput], business_state_code: str, client_state_code: str
) -> Totals:
    """
    Compute subtotal, CGST/SGST/IGST and total for a list of lines.

    Intra-state: per line cgst = q(tax / 2) and sgst = tax - cgst, so the halves always
    sum to the line tax. Inter-state: igst = tax.

    Args:
        items: Lines with quantity, rate and gst_rate
        business_state_code: Seller's GST state code
        client_state_code: Buyer's GST state code

    Returns:
        Totals with per-line breakdown

    Raises:
        ValueError: If any GST rate is not allowed
    """
    tax_type = tax_type_for(business_state_code, client_state_code)
    subtotal = cgst_total = sgst_total = igst_total = ZERO
    lines: list[LineTotals] = []
    for item in items:
        amount, tax = compute_line(item.quantity, item.rate, item.gst_rate)
        if tax_type is TaxType.INTRA_STATE:
            cgst = q(tax / 2)
            sgst = tax - cgst
            igst = ZERO
        else:
            cgst = sgst = ZERO
            igst = tax
        lines.append(
            LineTotals(amount=amount, tax=tax, cgst=cgst, sgst=sgst, igst=igst)
        )
        subtotal += amount
        cgst_total += cgst
        sgst_total += sgst
        igst_total += igst
    total = subtotal + cgst_total + sgst_total + igst_total
    return Totals(
        tax_type=tax_type,
        subtotal=q(subtotal),
        cgst=q(cgst_total),
        sgst=q(sgst_total),
        igst=q(igst_total),
        total=q(total),
        lines=lines,
    )
