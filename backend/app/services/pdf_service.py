"""Invoice PDF rendering with reportlab (platypus).

The default reportlab fonts lack the rupee glyph, so amounts are printed as "Rs.".
"""

import io
import logging
from decimal import Decimal
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Flowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.models import BusinessProfile, Client, Invoice
from app.models.invoice import TaxType
from app.utils.money import q
from app.utils.validators import GST_STATE_CODES

logger = logging.getLogger(__name__)

_ONES = (
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
)
_TENS = (
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
)

ACCENT = colors.HexColor("#4F46E5")
LIGHT = colors.HexColor("#EEF2FF")
GRID = colors.HexColor("#CBD5E1")


# --------------------------------------------------------------------------- words


def _below_hundred(n: int) -> str:
    """Words for 0..99 (empty string for 0)."""
    if n < 20:
        return _ONES[n]
    tens, ones = divmod(n, 10)
    return f"{_TENS[tens]} {_ONES[ones]}".strip()


def _below_thousand(n: int) -> str:
    """Words for 0..999 (empty string for 0)."""
    hundreds, rest = divmod(n, 100)
    parts: list[str] = []
    if hundreds:
        parts.append(f"{_ONES[hundreds]} Hundred")
    if rest:
        parts.append(_below_hundred(rest))
    return " ".join(parts)


def number_to_words_indian(n: int) -> str:
    """
    Spell a non-negative integer using the Indian system (thousand, lakh, crore).

    Args:
        n: Integer >= 0

    Returns:
        Words, e.g. 12345678 -> "One Crore Twenty Three Lakh Forty Five Thousand
        Six Hundred Seventy Eight"; 0 -> "Zero"
    """
    if n < 0:
        raise ValueError("n must be non-negative")
    if n == 0:
        return "Zero"
    crore, rest = divmod(n, 10_000_000)
    lakh, rest = divmod(rest, 100_000)
    thousand, rest = divmod(rest, 1_000)
    parts: list[str] = []
    if crore:
        parts.append(f"{number_to_words_indian(crore)} Crore")
    if lakh:
        parts.append(f"{_below_hundred(lakh)} Lakh")
    if thousand:
        parts.append(f"{_below_hundred(thousand)} Thousand")
    if rest:
        parts.append(_below_thousand(rest))
    return " ".join(parts)


def amount_in_words(amount: Decimal) -> str:
    """
    Spell a rupee amount for an invoice.

    Args:
        amount: Non-negative amount (rounded to paise)

    Returns:
        e.g. "Rupees One Thousand One Hundred Eighty and Fifty Paise Only"
    """
    amount = q(amount)
    rupees = int(amount)
    paise = int((amount - rupees) * 100)
    words = f"Rupees {number_to_words_indian(rupees)}"
    if paise:
        words += f" and {number_to_words_indian(paise)} Paise"
    return f"{words} Only"


# --------------------------------------------------------------------------- formatting


def format_inr(value: Decimal) -> str:
    """
    Format an amount with Indian digit grouping, e.g. 1234567.5 -> "Rs. 12,34,567.50".

    Args:
        value: Amount

    Returns:
        Formatted string
    """
    value = q(value)
    sign = "-" if value < 0 else ""
    integer, _, frac = f"{abs(value):.2f}".partition(".")
    if len(integer) > 3:
        head, tail = integer[:-3], integer[-3:]
        groups: list[str] = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        integer = ",".join([*groups, tail])
    return f"{sign}Rs. {integer}.{frac}"


def _fmt_number(value: Decimal) -> str:
    """Format a quantity/percentage, dropping a trailing ".00"."""
    text = f"{value:.2f}"
    return text.removesuffix(".00")


def _p(text: str | None) -> str:
    """Escape user text for a reportlab Paragraph (keeps line breaks)."""
    return escape(text or "").replace("\n", "<br/>")


def _state_label(state: str | None, code: str) -> str:
    """Render "State (code)", falling back to the official name for the code."""
    name = state or GST_STATE_CODES.get(code, "")
    return f"{name} ({code})" if name else code


def _address_lines(
    line1: str | None,
    line2: str | None,
    city: str | None,
    pincode: str | None,
) -> list[str]:
    """Collect non-empty address lines."""
    lines = [x for x in (line1, line2) if x]
    city_line = " - ".join(x for x in (city, pincode) if x)
    if city_line:
        lines.append(city_line)
    return lines


# --------------------------------------------------------------------------- render


def _business_block(
    profile: BusinessProfile, styles: dict[str, ParagraphStyle], gstin: str | None
) -> Paragraph:
    """Seller details paragraph (GSTIN as snapshotted on the invoice)."""
    lines = [f"<b>{_p(profile.business_name)}</b>"]
    lines += [
        _p(x)
        for x in _address_lines(
            profile.address_line1, profile.address_line2, profile.city, profile.pincode
        )
    ]
    lines.append(f"State: {_p(_state_label(profile.state, profile.state_code))}")
    if gstin:
        lines.append(f"GSTIN: {_p(gstin)}")
    contact = " | ".join(x for x in (profile.email, profile.phone) if x)
    if contact:
        lines.append(_p(contact))
    return Paragraph("<br/>".join(lines), styles["body"])


def _client_block(client: Client, styles: dict[str, ParagraphStyle]) -> Paragraph:
    """Buyer ("Bill to") paragraph."""
    lines = ["<b>Bill to</b>", f"<b>{_p(client.name)}</b>"]
    if client.company:
        lines.append(_p(client.company))
    lines += [
        _p(x)
        for x in _address_lines(
            client.address_line1, client.address_line2, client.city, client.pincode
        )
    ]
    lines.append(f"State: {_p(_state_label(client.state, client.state_code))}")
    if client.gstin:
        lines.append(f"GSTIN: {_p(client.gstin)}")
    return Paragraph("<br/>".join(lines), styles["body"])


def _items_table(invoice: Invoice, styles: dict[str, ParagraphStyle]) -> Table:
    """Line items table."""
    header = ["#", "Description", "HSN/SAC", "Qty", "Rate", "GST %", "Amount"]
    rows: list[list[str | Paragraph]] = [header]
    for idx, item in enumerate(invoice.items, start=1):
        rows.append(
            [
                str(idx),
                Paragraph(_p(item.description), styles["cell"]),
                item.hsn_sac or "-",
                _fmt_number(item.quantity),
                format_inr(item.rate),
                f"{_fmt_number(item.gst_rate)}%",
                format_inr(item.amount),
            ]
        )
    table = Table(
        rows,
        colWidths=[8 * mm, 66 * mm, 18 * mm, 14 * mm, 26 * mm, 14 * mm, 28 * mm],
        repeatRows=1,
    )
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), ACCENT),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("ALIGN", (3, 0), (-1, -1), "RIGHT"),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("GRID", (0, 0), (-1, -1), 0.4, GRID),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT]),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    return table


def _tax_rate_labels(invoice: Invoice) -> str:
    """Distinct GST rates on the invoice, e.g. "5%, 18%"."""
    rates = sorted({item.gst_rate for item in invoice.items if item.gst_rate})
    return ", ".join(f"{_fmt_number(r)}%" for r in rates)


def _totals_table(invoice: Invoice) -> Table:
    """Subtotal / tax / total block."""
    rates = _tax_rate_labels(invoice)
    rows: list[list[str]] = [["Subtotal", format_inr(invoice.subtotal)]]
    if invoice.document_type == "bill_of_supply":
        pass  # No GST on a bill of supply.
    elif invoice.tax_type == TaxType.INTRA_STATE:
        half = ", ".join(
            f"{(r / 2).normalize():f}%"
            for r in sorted({i.gst_rate for i in invoice.items if i.gst_rate})
        )
        suffix = f" @ {half}" if half else ""
        rows.append([f"CGST{suffix}", format_inr(invoice.cgst_amount)])
        rows.append([f"SGST{suffix}", format_inr(invoice.sgst_amount)])
    else:
        suffix = f" @ {rates}" if rates else ""
        rows.append([f"IGST{suffix}", format_inr(invoice.igst_amount)])
    rows.append(["Total", format_inr(invoice.total)])
    table = Table(rows, colWidths=[50 * mm, 34 * mm], hAlign="RIGHT")
    table.setStyle(
        TableStyle(
            [
                ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("LINEABOVE", (0, -1), (-1, -1), 0.8, ACCENT),
                ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, -1), (-1, -1), 10.5),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    return table


def _styles() -> dict[str, ParagraphStyle]:
    """Paragraph styles used in the document."""
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle(
            "title", parent=base["Title"], fontSize=18, textColor=ACCENT, spaceAfter=6
        ),
        "body": ParagraphStyle("body", parent=base["Normal"], fontSize=9, leading=12),
        "cell": ParagraphStyle(
            "cell", parent=base["Normal"], fontSize=8.5, leading=10.5
        ),
        "right": ParagraphStyle(
            "right", parent=base["Normal"], fontSize=9, leading=12, alignment=TA_RIGHT
        ),
        "heading": ParagraphStyle(
            "heading",
            parent=base["Heading4"],
            fontSize=9.5,
            spaceBefore=6,
            spaceAfter=2,
        ),
        "footer": ParagraphStyle(
            "footer", parent=base["Normal"], fontSize=8, textColor=colors.grey
        ),
    }


def render_invoice_pdf(invoice: Invoice, profile: BusinessProfile) -> bytes:
    """
    Render a GST tax invoice (or a bill of supply for unregistered suppliers) as PDF bytes.

    Args:
        invoice: Invoice with ``client`` and ``items`` loaded
        profile: The seller's business profile

    Returns:
        PDF document bytes
    """
    styles = _styles()
    client = invoice.client
    is_tax_invoice = invoice.document_type == "tax_invoice"
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=14 * mm,
        rightMargin=14 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
        title=f"Invoice {invoice.invoice_number}",
        author=profile.business_name,
    )

    meta = Paragraph(
        "<br/>".join(
            [
                f"<b>Invoice No:</b> {_p(invoice.invoice_number)}",
                f"<b>Invoice Date:</b> {invoice.issue_date.strftime('%d %b %Y')}",
                f"<b>Due Date:</b> {invoice.due_date.strftime('%d %b %Y')}",
            ]
        ),
        styles["right"],
    )
    header = Table(
        [[_business_block(profile, styles, invoice.supplier_gstin), meta]],
        colWidths=[110 * mm, 72 * mm],
    )
    header.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))

    story: list[Flowable] = [
        Paragraph(
            "TAX INVOICE" if is_tax_invoice else "BILL OF SUPPLY", styles["title"]
        ),
        header,
        Spacer(1, 6 * mm),
        _client_block(client, styles),
        Spacer(1, 2 * mm),
        Paragraph(
            f"<b>Place of supply:</b> {_p(_state_label(client.state, client.state_code))}",
            styles["body"],
        ),
        Spacer(1, 4 * mm),
        _items_table(invoice, styles),
        Spacer(1, 4 * mm),
        _totals_table(invoice),
        Spacer(1, 3 * mm),
        Paragraph(
            f"<b>Amount in words:</b> {_p(amount_in_words(invoice.total))}",
            styles["body"],
        ),
        Paragraph(
            "Tax payable on reverse charge: No"
            if is_tax_invoice
            else "Supplier not registered under GST; no GST charged.",
            styles["body"],
        ),
    ]
    if invoice.notes:
        story += [
            Paragraph("Notes", styles["heading"]),
            Paragraph(_p(invoice.notes), styles["body"]),
        ]
    if profile.bank_details:
        story += [
            Paragraph("Bank details", styles["heading"]),
            Paragraph(_p(profile.bank_details), styles["body"]),
        ]
    story += [
        Spacer(1, 10 * mm),
        Paragraph(
            f"For <b>{_p(profile.business_name)}</b><br/><br/><br/>Authorised Signatory",
            styles["right"],
        ),
        Spacer(1, 6 * mm),
        Paragraph("This is a computer-generated document.", styles["footer"]),
    ]

    doc.build(story)
    pdf = buffer.getvalue()
    logger.debug(
        "Rendered PDF for invoice %s (%d bytes)", invoice.invoice_number, len(pdf)
    )
    return pdf
