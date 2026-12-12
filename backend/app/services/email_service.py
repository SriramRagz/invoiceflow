"""Outgoing email over SMTP (aiosmtplib). Credentials come from settings only."""

import logging
from email.message import EmailMessage
from email.utils import formatdate, make_msgid

import aiosmtplib

from app.config import settings
from app.exceptions import EmailDeliveryError, ServiceUnavailableError

logger = logging.getLogger(__name__)

SMTP_TIMEOUT_SECONDS = 30
IMPLICIT_TLS_PORT = 465


def _header_safe(value: str) -> str:
    """Collapse CR/LF so user-supplied text can't inject extra headers."""
    return " ".join(value.splitlines()).strip()


def build_message(
    to: str,
    subject: str,
    body: str,
    pdf_bytes: bytes,
    filename: str,
    reply_to: str | None = None,
) -> EmailMessage:
    """
    Build a plain-text email with a PDF attachment.

    Args:
        to: Recipient address
        subject: Subject line
        body: Plain-text body
        pdf_bytes: PDF attachment content
        filename: Attachment filename
        reply_to: Optional Reply-To address

    Returns:
        The composed EmailMessage
    """
    message = EmailMessage()
    message["From"] = settings.SMTP_FROM_EMAIL
    message["To"] = _header_safe(to)
    message["Subject"] = _header_safe(subject)
    message["Date"] = formatdate(localtime=False)
    message["Message-ID"] = make_msgid()
    if reply_to:
        message["Reply-To"] = _header_safe(reply_to)
    message.set_content(body)
    message.add_attachment(
        pdf_bytes,
        maintype="application",
        subtype="pdf",
        filename=_header_safe(filename),
    )
    return message


async def send_invoice_email(
    to: str,
    subject: str,
    body: str,
    pdf_bytes: bytes,
    filename: str,
    reply_to: str | None = None,
) -> None:
    """
    Send an invoice email with the PDF attached.

    Port 465 uses implicit TLS; any other port uses STARTTLS when SMTP_USE_TLS is true.

    Args:
        to: Recipient address
        subject: Subject line
        body: Plain-text body
        pdf_bytes: PDF attachment content
        filename: Attachment filename
        reply_to: Optional Reply-To address (e.g. the business email)

    Raises:
        ServiceUnavailableError: SMTP is not configured (503)
        EmailDeliveryError: The SMTP server rejected the message or could not be reached (502)
    """
    if not settings.smtp_configured:
        raise ServiceUnavailableError(
            "Email is not configured. Set SMTP settings to send invoices."
        )
    message = build_message(to, subject, body, pdf_bytes, filename, reply_to)
    implicit_tls = settings.SMTP_USE_TLS and settings.SMTP_PORT == IMPLICIT_TLS_PORT
    try:
        await aiosmtplib.send(
            message,
            hostname=settings.SMTP_HOST,
            port=settings.SMTP_PORT,
            username=settings.SMTP_USERNAME or None,
            password=settings.SMTP_PASSWORD or None,
            use_tls=implicit_tls,
            start_tls=settings.SMTP_USE_TLS and not implicit_tls,
            timeout=SMTP_TIMEOUT_SECONDS,
        )
    except (aiosmtplib.SMTPException, OSError, TimeoutError) as exc:
        # Log the failure type and server message only; never credentials.
        logger.error(
            "SMTP delivery to %s via %s:%s failed: %s: %s",
            to,
            settings.SMTP_HOST,
            settings.SMTP_PORT,
            type(exc).__name__,
            exc,
        )
        raise EmailDeliveryError(
            "Failed to send the invoice email. Please try again later."
        ) from exc
    logger.info("Sent email '%s' to %s", message["Subject"], to)
