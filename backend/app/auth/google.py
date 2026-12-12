"""Google OAuth 2.0 helpers: authorization URL, code exchange and userinfo lookup."""

import logging
import secrets
from dataclasses import dataclass
from urllib.parse import urlencode

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"
GOOGLE_SCOPE = "openid email profile"
HTTP_TIMEOUT_SECONDS = 10.0


class GoogleOAuthError(Exception):
    """Raised when any step of the Google OAuth flow fails."""


@dataclass(frozen=True)
class GoogleUserInfo:
    """The subset of Google's userinfo response that InvoiceFlow uses."""

    google_id: str
    email: str
    email_verified: bool
    full_name: str | None
    avatar_url: str | None


def get_redirect_uri() -> str:
    """Return the OAuth callback URL registered with Google."""
    return f"{settings.BACKEND_URL}/api/v1/auth/google/callback"


def generate_state() -> str:
    """Generate a random, URL-safe OAuth ``state`` value for CSRF protection."""
    return secrets.token_urlsafe(32)


def build_authorization_url(state: str) -> str:
    """
    Build the Google consent-screen URL.

    Args:
        state: Random CSRF state that Google echoes back to the callback

    Returns:
        Full authorization URL to redirect the browser to
    """
    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": get_redirect_uri(),
        "response_type": "code",
        "scope": GOOGLE_SCOPE,
        "state": state,
        "access_type": "online",
        "prompt": "select_account",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


async def exchange_code_for_userinfo(code: str) -> GoogleUserInfo:
    """
    Exchange an authorization code for tokens, then fetch the user's profile.

    Args:
        code: Authorization code from Google's redirect

    Returns:
        Parsed Google user info

    Raises:
        GoogleOAuthError: On any HTTP, network or payload error
    """
    try:
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS) as client:
            token_resp = await client.post(
                GOOGLE_TOKEN_URL,
                data={
                    "code": code,
                    "client_id": settings.GOOGLE_CLIENT_ID,
                    "client_secret": settings.GOOGLE_CLIENT_SECRET,
                    "redirect_uri": get_redirect_uri(),
                    "grant_type": "authorization_code",
                },
                headers={"Accept": "application/json"},
            )
            if token_resp.status_code != 200:
                raise GoogleOAuthError(
                    f"Token exchange failed with status {token_resp.status_code}"
                )
            access_token = token_resp.json().get("access_token")
            if not isinstance(access_token, str) or not access_token:
                raise GoogleOAuthError("Token response did not include an access_token")

            info_resp = await client.get(
                GOOGLE_USERINFO_URL,
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if info_resp.status_code != 200:
                raise GoogleOAuthError(
                    f"Userinfo request failed with status {info_resp.status_code}"
                )
            data = info_resp.json()
    except httpx.HTTPError as exc:
        raise GoogleOAuthError(
            f"HTTP error talking to Google: {type(exc).__name__}"
        ) from exc
    except ValueError as exc:
        raise GoogleOAuthError("Google returned a non-JSON response") from exc

    if not isinstance(data, dict):
        raise GoogleOAuthError("Unexpected userinfo payload")
    sub = data.get("sub")
    email = data.get("email")
    if not isinstance(sub, str) or not sub or not isinstance(email, str) or not email:
        raise GoogleOAuthError("Userinfo missing sub or email")
    name = data.get("name")
    picture = data.get("picture")
    return GoogleUserInfo(
        google_id=sub,
        email=email.strip().lower(),
        email_verified=data.get("email_verified") is True,
        full_name=name[:100] if isinstance(name, str) and name else None,
        avatar_url=picture
        if isinstance(picture, str) and len(picture) <= 500
        else None,
    )
