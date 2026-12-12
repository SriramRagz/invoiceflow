"""Password hashing (bcrypt) and token helpers (PyJWT access tokens, opaque refresh tokens)."""

import hashlib
import logging
import secrets
from datetime import UTC, datetime, timedelta

import bcrypt
import jwt

from app.config import settings

logger = logging.getLogger(__name__)

# bcrypt only uses the first 72 bytes of a password; newer versions raise on longer input.
_BCRYPT_MAX_BYTES = 72


def _password_bytes(password: str) -> bytes:
    """Encode a password for bcrypt, truncated to bcrypt's 72-byte limit."""
    return password.encode("utf-8")[:_BCRYPT_MAX_BYTES]


def hash_password(password: str) -> str:
    """
    Hash a plain-text password with bcrypt.

    Args:
        password: Plain-text password

    Returns:
        bcrypt hash as a UTF-8 string
    """
    return bcrypt.hashpw(_password_bytes(password), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str | None) -> bool:
    """
    Check a plain-text password against a bcrypt hash.

    Args:
        password: Plain-text password supplied by the user
        hashed: Stored bcrypt hash (None for OAuth-only accounts)

    Returns:
        True if the password matches, False otherwise
    """
    if not hashed:
        return False
    try:
        return bcrypt.checkpw(_password_bytes(password), hashed.encode("utf-8"))
    except ValueError:
        logger.warning("Malformed password hash encountered during verification")
        return False


def create_access_token(user_id: int) -> str:
    """
    Create a short-lived signed JWT access token.

    Args:
        user_id: ID of the authenticated user (stored in ``sub``)

    Returns:
        Encoded JWT string
    """
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "type": "access",
        "iat": now,
        "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def hash_token(token: str) -> str:
    """
    Hash an opaque token (e.g. a refresh token) for storage.

    Args:
        token: Raw token string

    Returns:
        SHA-256 hex digest
    """
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_refresh_token() -> tuple[str, str, datetime]:
    """
    Create a random opaque refresh token.

    Returns:
        Tuple of (raw token to give the client, sha256 hex hash to store, UTC expiry)
    """
    token = secrets.token_urlsafe(48)
    expires_at = datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    return token, hash_token(token), expires_at


def decode_access_token(token: str) -> int | None:
    """
    Decode and validate an access token.

    Args:
        token: Encoded JWT

    Returns:
        The user ID if the token is valid, unexpired and of type "access"; otherwise None
    """
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM]
        )
    except jwt.PyJWTError:
        return None
    if payload.get("type") != "access":
        return None
    sub = payload.get("sub")
    if not isinstance(sub, str):
        return None
    try:
        return int(sub)
    except (TypeError, ValueError):
        return None
