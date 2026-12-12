"""Application settings, loaded from environment variables / .env."""

from typing import Self

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Placeholder keys that must never be used outside local development.
_INSECURE_SECRET_KEYS = {
    "dev-only-change-me",
    "your-secret-key-change-in-production",
    "change-me",
    "secret",
}
_MIN_SECRET_KEY_LENGTH = 32


class Settings(BaseSettings):
    """All runtime configuration. Secrets come from the environment, never code."""

    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    APP_NAME: str = "InvoiceFlow"
    # "development" (default) allows the built-in dev SECRET_KEY; anything else
    # (e.g. "production") refuses to start with a weak or placeholder key.
    ENVIRONMENT: str = "development"
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/invoiceflow"

    # Auth
    SECRET_KEY: str = "dev-only-change-me"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Google OAuth (optional; empty means "not configured")
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    BACKEND_URL: str = "http://localhost:8000"

    # Frontend / CORS
    FRONTEND_URL: str = "http://localhost:3000"
    ALLOWED_ORIGINS: str = "http://localhost:3000"

    # Email (optional; empty SMTP_HOST means "not configured")
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "invoices@example.com"
    SMTP_USE_TLS: bool = True

    @property
    def allowed_origins_list(self) -> list[str]:
        """CORS origins parsed from the comma-separated ALLOWED_ORIGINS."""
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]

    @property
    def google_configured(self) -> bool:
        """True when Google OAuth credentials are present."""
        return bool(self.GOOGLE_CLIENT_ID and self.GOOGLE_CLIENT_SECRET)

    @property
    def smtp_configured(self) -> bool:
        """True when an SMTP host is set."""
        return bool(self.SMTP_HOST)

    @model_validator(mode="after")
    def _require_strong_secret_outside_dev(self) -> Self:
        """Fail closed: outside development, a weak SECRET_KEY would let anyone forge tokens."""
        if self.ENVIRONMENT.lower() in {"development", "dev", "test"}:
            return self
        if (
            self.SECRET_KEY in _INSECURE_SECRET_KEYS
            or len(self.SECRET_KEY) < _MIN_SECRET_KEY_LENGTH
        ):
            raise ValueError(
                f"SECRET_KEY is missing, a placeholder, or shorter than "
                f"{_MIN_SECRET_KEY_LENGTH} characters (ENVIRONMENT={self.ENVIRONMENT}). "
                'Generate one with: python -c "import secrets; print(secrets.token_urlsafe(64))"'
            )
        return self


settings = Settings()
