"""Authentication business logic: accounts, credentials, refresh-token rotation, Google linking."""

import logging
from datetime import UTC, datetime

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.google import GoogleUserInfo
from app.auth.jwt import (
    create_access_token,
    create_refresh_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.exceptions import ConflictError, UnauthorizedError
from app.models import RefreshToken, User
from app.schemas.auth import RegisterRequest, TokenPair
from app.schemas.user import ProfileUpdate

logger = logging.getLogger(__name__)

INVALID_CREDENTIALS = "Invalid email or password"
INVALID_REFRESH = "Invalid or expired refresh token"
GOOGLE_PROVIDER = "google"

# Pre-computed hash used to keep login timing similar for unknown emails.
_DUMMY_HASH = hash_password("timing-equaliser-not-a-real-password")


def normalize_email(email: str) -> str:
    """Return the canonical (trimmed, lowercase) form of an email address."""
    return email.strip().lower()


def get_user_by_email(db: Session, email: str) -> User | None:
    """
    Look up a user by email, case-insensitively.

    Args:
        db: Database session
        email: Email address in any case

    Returns:
        The matching User or None
    """
    stmt = select(User).where(func.lower(User.email) == normalize_email(email))
    return db.scalars(stmt).first()


def register_user(db: Session, data: RegisterRequest) -> User:
    """
    Create a new email/password account.

    Args:
        db: Database session
        data: Validated registration payload

    Returns:
        The newly created User

    Raises:
        ConflictError: If an account with this email already exists
    """
    email = normalize_email(data.email)
    if get_user_by_email(db, email) is not None:
        raise ConflictError("An account with this email already exists")
    full_name = data.full_name.strip() if data.full_name else None
    user = User(
        email=email,
        hashed_password=hash_password(data.password),
        full_name=full_name or None,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("An account with this email already exists") from exc
    db.refresh(user)
    logger.info("Registered user id=%s", user.id)
    return user


def authenticate_user(db: Session, email: str, password: str) -> User:
    """
    Verify email/password credentials.

    Args:
        db: Database session
        email: Email address (any case)
        password: Plain-text password

    Returns:
        The authenticated, active User

    Raises:
        UnauthorizedError: If credentials are wrong or the account is inactive
    """
    user = get_user_by_email(db, email)
    if user is None:
        verify_password(password, _DUMMY_HASH)
        raise UnauthorizedError(INVALID_CREDENTIALS)
    if not verify_password(password, user.hashed_password) or not user.is_active:
        raise UnauthorizedError(INVALID_CREDENTIALS)
    return user


def issue_tokens(db: Session, user: User) -> TokenPair:
    """
    Create an access token and a new (hashed, persisted) refresh token for a user.

    Args:
        db: Database session
        user: The user to issue tokens for

    Returns:
        TokenPair containing the raw tokens for the client
    """
    raw_refresh, refresh_hash, expires_at = create_refresh_token()
    db.add(
        RefreshToken(user_id=user.id, token_hash=refresh_hash, expires_at=expires_at)
    )
    db.commit()
    return TokenPair(
        access_token=create_access_token(user.id), refresh_token=raw_refresh
    )


def login(db: Session, email: str, password: str) -> TokenPair:
    """
    Authenticate with email/password and issue a token pair.

    Args:
        db: Database session
        email: Email address
        password: Plain-text password

    Returns:
        New TokenPair

    Raises:
        UnauthorizedError: If credentials are invalid or the account is inactive
    """
    user = authenticate_user(db, email, password)
    logger.info("User id=%s logged in", user.id)
    return issue_tokens(db, user)


def _revoke_all_user_tokens(db: Session, user_id: int) -> None:
    """Revoke every active refresh token belonging to a user (no commit)."""
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked.is_(False))
        .values(revoked=True)
    )


def refresh_tokens(db: Session, raw_refresh_token: str) -> TokenPair:
    """
    Rotate a refresh token: revoke the presented one and issue a new pair.

    Presenting an already-revoked token is treated as token theft: every refresh
    token of that user is revoked.

    Args:
        db: Database session
        raw_refresh_token: Refresh token as given to the client

    Returns:
        New TokenPair

    Raises:
        UnauthorizedError: If the token is unknown, revoked, expired or the user is inactive
    """
    stmt = (
        select(RefreshToken)
        .where(RefreshToken.token_hash == hash_token(raw_refresh_token))
        .with_for_update()
    )
    token = db.scalars(stmt).first()
    if token is None:
        db.rollback()
        raise UnauthorizedError(INVALID_REFRESH)

    if token.revoked:
        logger.warning(
            "Revoked refresh token reused for user id=%s; revoking all sessions",
            token.user_id,
        )
        _revoke_all_user_tokens(db, token.user_id)
        db.commit()
        raise UnauthorizedError(INVALID_REFRESH)

    token.revoked = True
    user = token.user
    if token.expires_at <= datetime.now(UTC) or not user.is_active:
        db.commit()
        raise UnauthorizedError(INVALID_REFRESH)

    return issue_tokens(db, user)


def logout(db: Session, raw_refresh_token: str) -> None:
    """
    Revoke a refresh token. Idempotent: unknown or already-revoked tokens are ignored.

    Args:
        db: Database session
        raw_refresh_token: Refresh token as given to the client
    """
    stmt = select(RefreshToken).where(
        RefreshToken.token_hash == hash_token(raw_refresh_token)
    )
    token = db.scalars(stmt).first()
    if token is not None and not token.revoked:
        token.revoked = True
        db.commit()
        logger.info("User id=%s logged out", token.user_id)


def update_profile(db: Session, user: User, data: ProfileUpdate) -> User:
    """
    Update the current user's editable profile fields.

    Args:
        db: Database session
        user: The authenticated user
        data: Validated update payload

    Returns:
        The updated User
    """
    full_name = data.full_name.strip() if data.full_name else None
    user.full_name = full_name or None
    db.commit()
    db.refresh(user)
    return user


def get_or_create_google_user(db: Session, info: GoogleUserInfo) -> User:
    """
    Resolve the local user for a Google identity: match by google_id, then link by
    email, otherwise create a new OAuth-only account.

    Args:
        db: Database session
        info: Verified Google user info

    Returns:
        The active local User

    Raises:
        UnauthorizedError: If the email is unverified, the account is inactive, or the
            email is already linked to a different Google account
    """
    if not info.email_verified:
        raise UnauthorizedError("Google account email is not verified")

    user = db.scalars(select(User).where(User.google_id == info.google_id)).first()
    if user is None:
        user = get_user_by_email(db, info.email)
        if user is not None:
            if not user.is_active:
                raise UnauthorizedError("Account is inactive")
            if user.google_id and user.google_id != info.google_id:
                raise UnauthorizedError("Email is linked to a different Google account")
            user.google_id = info.google_id
            user.oauth_provider = GOOGLE_PROVIDER
            if info.avatar_url:
                user.avatar_url = info.avatar_url
            if not user.full_name and info.full_name:
                user.full_name = info.full_name
            user.is_verified = True
            logger.info("Linked Google account to user id=%s", user.id)
        else:
            user = User(
                email=info.email,
                hashed_password=None,
                full_name=info.full_name,
                oauth_provider=GOOGLE_PROVIDER,
                google_id=info.google_id,
                avatar_url=info.avatar_url,
                is_verified=True,
            )
            db.add(user)
    else:
        if not user.is_active:
            raise UnauthorizedError("Account is inactive")
        if info.avatar_url and user.avatar_url != info.avatar_url:
            user.avatar_url = info.avatar_url

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise UnauthorizedError("Could not link Google account") from exc
    db.refresh(user)
    return user
