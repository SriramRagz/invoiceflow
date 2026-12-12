"""Pydantic schemas for the business profile (``/settings``) module."""

from decimal import Decimal
from typing import Annotated, Any, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    field_validator,
    model_validator,
)

from app.utils.money import q
from app.utils.validators import (
    GST_STATE_CODES,
    validate_gstin,
    validate_pincode,
    validate_state_code,
)

ALLOWED_GST_RATES: frozenset[Decimal] = frozenset(
    Decimal(r) for r in ("0", "5", "12", "18", "28")
)

# Decimal rendered as a 2-place string in JSON (e.g. "18.00"), per the API contract.
DecimalStr = Annotated[
    Decimal,
    PlainSerializer(lambda v: str(q(v)), return_type=str, when_used="json"),
]

_OPTIONAL_TEXT_FIELDS = (
    "gstin",
    "email",
    "phone",
    "address_line2",
    "state",
    "bank_details",
)


class BusinessProfileUpdate(BaseModel):
    """Request body for ``PUT /settings`` (full upsert of the profile)."""

    model_config = ConfigDict(str_strip_whitespace=True)

    business_name: str = Field(min_length=1, max_length=200)
    gstin: str | None = None
    email: EmailStr | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=20)
    # address_line1 and city are NOT NULL in the database, so they are required here.
    address_line1: str = Field(min_length=1, max_length=255)
    address_line2: str | None = Field(default=None, max_length=255)
    city: str = Field(min_length=1, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    state_code: str
    pincode: str
    invoice_prefix: str = Field(default="INV", min_length=1, max_length=5)
    default_gst_rate: Decimal = Decimal("18.00")
    bank_details: str | None = Field(default=None, max_length=2000)

    @field_validator(*_OPTIONAL_TEXT_FIELDS, mode="before")
    @classmethod
    def _empty_to_none(cls, v: Any) -> Any:
        """Treat empty / whitespace-only strings as ``None`` for optional fields."""
        if isinstance(v, str) and not v.strip():
            return None
        return v

    @field_validator("gstin")
    @classmethod
    def _check_gstin(cls, v: str | None) -> str | None:
        """Validate GSTIN format (upper-cased)."""
        return validate_gstin(v) if v is not None else None

    @field_validator("state_code")
    @classmethod
    def _check_state_code(cls, v: str) -> str:
        """Validate the 2-digit GST state code."""
        return validate_state_code(v)

    @field_validator("pincode")
    @classmethod
    def _check_pincode(cls, v: str) -> str:
        """Validate the 6-digit Indian pincode."""
        return validate_pincode(v)

    @field_validator("invoice_prefix", mode="before")
    @classmethod
    def _upper_prefix(cls, v: Any) -> Any:
        """Upper-case the invoice prefix before length/pattern checks."""
        return v.strip().upper() if isinstance(v, str) else v

    @field_validator("invoice_prefix")
    @classmethod
    def _check_prefix(cls, v: str) -> str:
        """Ensure the invoice prefix is alphanumeric (A-Z, 0-9)."""
        if not v.isascii() or not v.isalnum():
            raise ValueError(
                "invoice_prefix must contain only letters A-Z and digits 0-9"
            )
        return v

    @field_validator("default_gst_rate")
    @classmethod
    def _check_gst_rate(cls, v: Decimal) -> Decimal:
        """Ensure the default GST rate is one of 0, 5, 12, 18, 28."""
        if not v.is_finite() or v not in ALLOWED_GST_RATES:
            raise ValueError("default_gst_rate must be one of 0, 5, 12, 18, 28")
        return q(v)

    @model_validator(mode="after")
    def _check_state_consistency(self) -> Self:
        """Derive/verify ``state`` from ``state_code`` and match GSTIN prefix."""
        expected_state = GST_STATE_CODES[self.state_code]
        if self.state is None:
            self.state = expected_state
        elif self.state.casefold() != expected_state.casefold():
            raise ValueError(
                f"state '{self.state}' does not match state_code {self.state_code} "
                f"('{expected_state}')"
            )
        else:
            self.state = expected_state
        if self.gstin is not None and self.gstin[:2] != self.state_code:
            raise ValueError(
                f"GSTIN state prefix '{self.gstin[:2]}' does not match "
                f"state_code '{self.state_code}'"
            )
        return self


class BusinessProfileResponse(BaseModel):
    """Business profile as returned by the API (matches the API contract)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    business_name: str
    gstin: str | None
    email: str | None
    phone: str | None
    address_line1: str | None
    address_line2: str | None
    city: str | None
    state: str
    state_code: str
    pincode: str | None
    invoice_prefix: str
    default_gst_rate: DecimalStr
    bank_details: str | None
