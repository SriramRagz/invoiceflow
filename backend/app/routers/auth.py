"""Authentication endpoints: register, login, refresh, logout, me, Google OAuth."""

import logging
import secrets
from typing import Annotated
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.responses import RedirectResponse
from fastapi.security import OAuth2PasswordRequestForm

from app.auth import google
from app.config import settings
from app.dependencies import CurrentUser, DbSession
from app.exceptions import AppException, ServiceUnavailableError
from app.rate_limit import limiter
from app.schemas.auth import (
    ProvidersResponse,
    RefreshRequest,
    RegisterRequest,
    TokenPair,
)
from app.schemas.user import ProfileUpdate, UserResponse
from app.services import auth_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

OAUTH_STATE_COOKIE = "oauth_state"
OAUTH_STATE_COOKIE_PATH = "/api/v1/auth/google"
OAUTH_STATE_MAX_AGE_SECONDS = 600


def _frontend_login_error(error: str) -> RedirectResponse:
    """Redirect to the frontend login page with an error code, clearing the state cookie."""
    response = RedirectResponse(
        f"{settings.FRONTEND_URL}/login?error={error}",
        status_code=status.HTTP_302_FOUND,
    )
    response.delete_cookie(OAUTH_STATE_COOKIE, path=OAUTH_STATE_COOKIE_PATH)
    return response


@router.post(
    "/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED
)
@limiter.limit("5/minute")
def register(request: Request, data: RegisterRequest, db: DbSession) -> UserResponse:
    """Create an email/password account."""
    user = auth_service.register_user(db, data)
    return UserResponse.model_validate(user)


@router.post("/login", response_model=TokenPair)
@limiter.limit("10/minute")
def login(
    request: Request,
    form: Annotated[OAuth2PasswordRequestForm, Depends()],
    db: DbSession,
) -> TokenPair:
    """Exchange email (``username``) and password for a token pair."""
    return auth_service.login(db, form.username, form.password)


@router.post("/refresh", response_model=TokenPair)
def refresh(data: RefreshRequest, db: DbSession) -> TokenPair:
    """Rotate a refresh token and return a new token pair."""
    return auth_service.refresh_tokens(db, data.refresh_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(data: RefreshRequest, db: DbSession) -> Response:
    """Revoke a refresh token (idempotent)."""
    auth_service.logout(db, data.refresh_token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me", response_model=UserResponse)
def get_me(current_user: CurrentUser) -> UserResponse:
    """Return the authenticated user."""
    return UserResponse.model_validate(current_user)


@router.put("/me", response_model=UserResponse)
def update_me(
    data: ProfileUpdate, current_user: CurrentUser, db: DbSession
) -> UserResponse:
    """Update the authenticated user's profile."""
    user = auth_service.update_profile(db, current_user, data)
    return UserResponse.model_validate(user)


@router.get("/providers", response_model=ProvidersResponse)
def providers() -> ProvidersResponse:
    """Report which optional sign-in providers are configured."""
    return ProvidersResponse(google=settings.google_configured)


@router.get("/google", status_code=status.HTTP_307_TEMPORARY_REDIRECT)
def google_login() -> RedirectResponse:
    """Start Google sign-in: set a CSRF state cookie and redirect to Google."""
    if not settings.google_configured:
        raise ServiceUnavailableError("Google sign-in is not configured")
    state = google.generate_state()
    response = RedirectResponse(
        google.build_authorization_url(state),
        status_code=status.HTTP_307_TEMPORARY_REDIRECT,
    )
    response.set_cookie(
        OAUTH_STATE_COOKIE,
        state,
        max_age=OAUTH_STATE_MAX_AGE_SECONDS,
        path=OAUTH_STATE_COOKIE_PATH,
        httponly=True,
        samesite="lax",
        secure=settings.BACKEND_URL.startswith("https://"),
    )
    return response


@router.get("/google/callback")
async def google_callback(
    request: Request,
    db: DbSession,
    code: str | None = None,
    state: str | None = None,
) -> RedirectResponse:
    """Finish Google sign-in: verify state, exchange code, upsert user, hand tokens to the SPA."""
    cookie_state = request.cookies.get(OAUTH_STATE_COOKIE)
    if (
        not state
        or not cookie_state
        or not secrets.compare_digest(state.encode(), cookie_state.encode())
    ):
        logger.warning("Google OAuth callback with missing or mismatched state")
        return _frontend_login_error("oauth_state")
    if not code or not settings.google_configured:
        logger.warning(
            "Google OAuth callback without code (user denied or misconfigured)"
        )
        return _frontend_login_error("oauth_failed")

    try:
        info = await google.exchange_code_for_userinfo(code)
        user = auth_service.get_or_create_google_user(db, info)
        tokens = auth_service.issue_tokens(db, user)
    except google.GoogleOAuthError as exc:
        logger.error("Google OAuth failed: %s", exc)
        return _frontend_login_error("oauth_failed")
    except AppException as exc:
        logger.warning("Google OAuth rejected: %s", exc.message)
        return _frontend_login_error("oauth_failed")

    fragment = urlencode(
        {"access_token": tokens.access_token, "refresh_token": tokens.refresh_token}
    )
    response = RedirectResponse(
        f"{settings.FRONTEND_URL}/auth/callback#{fragment}",
        status_code=status.HTTP_302_FOUND,
    )
    response.delete_cookie(OAUTH_STATE_COOKIE, path=OAUTH_STATE_COOKIE_PATH)
    return response
