"""Pydantic schemas for the Clients module."""

from datetime import datetime
from decimal import Decimal
from typing import Any, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_validator,
    model_validator,
)

from app.utils.validators import (
    GST_STATE_CODES,
    validate_gstin,
    validate_pincode,
    validate_state_code,
)

_OPTIONAL_TEXT_FIELDS = (
    "company",
    "email",
    "phone",
    "gstin",
    "address_line1",
    "address_line2",
    "city",
    "state",
    "pincode",
)


class ClientBase(BaseModel):
    """Editable client fields shared by create and update payloads."""

    name: str = Field(min_length=1, max_length=200)
    company: str | None = Field(default=None, max_length=200)
    email: EmailStr | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=20)
    gstin: str | None = None
    address_line1: str | None = Field(default=None, max_length=255)
    address_line2: str | None = Field(default=None, max_length=255)
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    state_code: str
    pincode: str | None = None

    @field_validator("name", mode="before")
    @classmethod
    def _strip_name(cls, v: Any) -> Any:
        """Strip surrounding whitespace from the name before length checks."""
        return v.strip() if isinstance(v, str) else v

    @field_validator(*_OPTIONAL_TEXT_FIELDS, mode="before")
    @classmethod
    def _empty_to_none(cls, v: Any) -> Any:
        """Strip optional strings and convert empty strings to None."""
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v

    @field_validator("gstin")
    @classmethod
    def _check_gstin(cls, v: str | None) -> str | None:
        """Validate and normalise the GSTIN when provided."""
        return validate_gstin(v) if v is not None else None

    @field_validator("pincode")
    @classmethod
    def _check_pincode(cls, v: str | None) -> str | None:
        """Validate the pincode when provided."""
        return validate_pincode(v) if v is not None else None

    @field_validator("state_code", mode="before")
    @classmethod
    def _check_state_code(cls, v: Any) -> Any:
        """Validate the 2-digit GST state code."""
        return validate_state_code(v) if isinstance(v, str) else v

    @model_validator(mode="after")
    def _cross_checks(self) -> Self:
        """Ensure the GSTIN prefix matches state_code and derive `state` if omitted."""
        if self.gstin is not None and self.gstin[:2] != self.state_code:
            raise ValueError(
                f"GSTIN state prefix '{self.gstin[:2]}' does not match "
                f"state_code '{self.state_code}'"
            )
        if self.state is None:
            self.state = GST_STATE_CODES[self.state_code]
        return self


class ClientCreate(ClientBase):
    """Payload for POST /clients."""


class ClientUpdate(ClientBase):
    """Payload for PUT /clients/{id} (full replacement of editable fields)."""


class ClientResponse(BaseModel):
    """Client as returned by the API (matches the `Client` contract)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    company: str | None
    email: str | None
    phone: str | None
    gstin: str | None
    address_line1: str | None
    address_line2: str | None
    city: str | None
    state: str
    state_code: str
    pincode: str | None
    created_at: datetime

    @field_validator("state", mode="before")
    @classmethod
    def _fill_state(cls, v: Any) -> Any:
        """Fallback for legacy rows with no stored state name."""
        return "" if v is None else v


class ClientDetailResponse(ClientResponse):
    """Client plus invoice aggregates (matches the `ClientDetail` contract)."""

    invoice_count: int
    outstanding_total: Decimal
