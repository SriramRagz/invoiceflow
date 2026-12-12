"""User schemas: API response shape and profile updates."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class UserResponse(BaseModel):
    """Public representation of a user (matches the API CONTRACT ``User``)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str | None
    avatar_url: str | None
    oauth_provider: str | None
    created_at: datetime


class ProfileUpdate(BaseModel):
    """Payload for ``PUT /auth/me``."""

    full_name: str | None = Field(default=None, max_length=100)
