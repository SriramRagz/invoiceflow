"""Shared FastAPI dependencies: database session and the authenticated user."""

from typing import Annotated

from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.auth.jwt import decode_access_token
from app.database import get_db
from app.exceptions import UnauthorizedError
from app.models import User

__all__ = ["CurrentUser", "DbSession", "get_current_user", "get_db", "oauth2_scheme"]

# auto_error=False so a missing token yields our own UnauthorizedError body.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login", auto_error=False)


def get_current_user(
    token: Annotated[str | None, Depends(oauth2_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    """
    Resolve the authenticated, active user from the Bearer access token.

    Args:
        token: Bearer token from the Authorization header (None if absent)
        db: Database session

    Returns:
        The active User

    Raises:
        UnauthorizedError: If the token is missing/invalid/expired or the user is missing/inactive
    """
    if not token:
        raise UnauthorizedError("Not authenticated")
    user_id = decode_access_token(token)
    if user_id is None:
        raise UnauthorizedError("Invalid or expired token")
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise UnauthorizedError("User not found or inactive")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
DbSession = Annotated[Session, Depends(get_db)]
