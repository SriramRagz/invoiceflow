"""Authentication request/response schemas."""

from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    """Payload for ``POST /auth/register``."""

    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=8, max_length=128)
    full_name: str | None = Field(default=None, max_length=100)


class TokenPair(BaseModel):
    """Access + refresh token pair (matches the API CONTRACT ``TokenPair``)."""

    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"


class RefreshRequest(BaseModel):
    """Payload for ``POST /auth/refresh`` and ``POST /auth/logout``."""

    refresh_token: str = Field(min_length=1, max_length=512)


class ProvidersResponse(BaseModel):
    """Which optional sign-in providers are configured."""

    google: bool
