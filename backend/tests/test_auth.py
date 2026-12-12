"""Auth API tests: register, login, me, refresh rotation, logout, providers, Google OAuth."""

from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import google
from app.auth import jwt as jwt_helpers
from app.auth.google import GoogleUserInfo
from app.config import settings
from app.models import RefreshToken, User
from app.rate_limit import limiter
from tests.conftest import PASSWORD, make_user

API = "/api/v1/auth"


def login(client: TestClient, email: str, password: str = PASSWORD) -> httpx.Response:
    return client.post(f"{API}/login", data={"username": email, "password": password})


# --------------------------------------------------------------------------- register


def test_register_success(client: TestClient, db: Session) -> None:
    resp = client.post(
        f"{API}/register",
        json={
            "email": "New@Example.com",
            "password": "password123",
            "full_name": "  Ann  ",
        },
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["email"] == "new@example.com"
    assert body["full_name"] == "Ann"
    assert body["oauth_provider"] is None
    assert "hashed_password" not in body and "password" not in body
    stored = db.scalars(select(User).where(User.email == "new@example.com")).one()
    assert stored.hashed_password and stored.hashed_password != "password123"
    assert stored.hashed_password.startswith("$2")


def test_register_blank_full_name_becomes_null(client: TestClient) -> None:
    resp = client.post(
        f"{API}/register",
        json={
            "email": "blank@example.com",
            "password": "password123",
            "full_name": "   ",
        },
    )
    assert resp.status_code == 201
    assert resp.json()["full_name"] is None


def test_register_duplicate_case_insensitive(client: TestClient, user: User) -> None:
    resp = client.post(
        f"{API}/register",
        json={"email": "OWNER@Example.COM", "password": "password123"},
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "CONFLICT"


def test_register_short_password(client: TestClient) -> None:
    resp = client.post(
        f"{API}/register", json={"email": "a@example.com", "password": "short"}
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "VALIDATION_ERROR"


def test_register_invalid_email(client: TestClient) -> None:
    resp = client.post(
        f"{API}/register", json={"email": "nope", "password": "password123"}
    )
    assert resp.status_code == 422


# --------------------------------------------------------------------------- login


def test_login_success(client: TestClient, user: User) -> None:
    resp = login(client, "Owner@Example.com")
    assert resp.status_code == 200
    body = resp.json()
    assert body["token_type"] == "bearer"
    assert jwt_helpers.decode_access_token(body["access_token"]) == user.id
    assert body["refresh_token"]


def test_login_wrong_password(client: TestClient, user: User) -> None:
    resp = login(client, user.email, "wrong-password")
    assert resp.status_code == 401
    assert resp.json()["error"]["message"] == "Invalid email or password"


def test_login_unknown_email(client: TestClient) -> None:
    resp = login(client, "ghost@example.com")
    assert resp.status_code == 401
    assert resp.json()["error"]["message"] == "Invalid email or password"


def test_login_inactive_user(client: TestClient, db: Session) -> None:
    make_user(db, "inactive@example.com", is_active=False)
    assert login(client, "inactive@example.com").status_code == 401


def test_login_oauth_only_account_has_no_password(
    client: TestClient, db: Session
) -> None:
    db.add(User(email="g@example.com", hashed_password=None, oauth_provider="google"))
    db.commit()
    assert login(client, "g@example.com", "anything-at-all").status_code == 401


def test_login_missing_fields_422(client: TestClient) -> None:
    assert client.post(f"{API}/login", data={}).status_code == 422


# --------------------------------------------------------------------------- me


def test_me_requires_auth(client: TestClient) -> None:
    resp = client.get(f"{API}/me")
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "UNAUTHORIZED"


def test_me_ok(client: TestClient, user: User, auth_headers: dict[str, str]) -> None:
    resp = client.get(f"{API}/me", headers=auth_headers)
    assert resp.status_code == 200
    assert resp.json()["id"] == user.id
    assert resp.json()["email"] == "owner@example.com"


def test_me_with_expired_token(client: TestClient, user: User) -> None:
    import jwt

    token = jwt.encode(
        {
            "sub": str(user.id),
            "type": "access",
            "exp": datetime.now(UTC) - timedelta(minutes=1),
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )
    resp = client.get(f"{API}/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 401


def test_me_with_wrong_token_type(client: TestClient, user: User) -> None:
    import jwt

    token = jwt.encode(
        {
            "sub": str(user.id),
            "type": "refresh",
            "exp": datetime.now(UTC) + timedelta(minutes=5),
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )
    assert (
        client.get(
            f"{API}/me", headers={"Authorization": f"Bearer {token}"}
        ).status_code
        == 401
    )


@pytest.mark.parametrize("sub", [None, "abc", 123])
def test_decode_access_token_bad_sub(sub: object) -> None:
    import jwt

    payload: dict[str, object] = {
        "type": "access",
        "exp": datetime.now(UTC) + timedelta(minutes=5),
    }
    if sub is not None:
        payload["sub"] = sub
    token = jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    assert jwt_helpers.decode_access_token(token) is None


def test_me_for_deleted_user(client: TestClient, db: Session) -> None:
    headers = {"Authorization": f"Bearer {jwt_helpers.create_access_token(999999)}"}
    assert client.get(f"{API}/me", headers=headers).status_code == 401


def test_verify_password_malformed_hash() -> None:
    assert jwt_helpers.verify_password("x", "not-a-bcrypt-hash") is False
    assert jwt_helpers.verify_password("x", None) is False


def test_update_me(client: TestClient, auth_headers: dict[str, str]) -> None:
    resp = client.put(
        f"{API}/me", json={"full_name": "  New Name "}, headers=auth_headers
    )
    assert resp.status_code == 200
    assert resp.json()["full_name"] == "New Name"
    assert (
        client.get(f"{API}/me", headers=auth_headers).json()["full_name"] == "New Name"
    )


def test_update_me_null_full_name(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    resp = client.put(f"{API}/me", json={"full_name": None}, headers=auth_headers)
    assert resp.status_code == 200
    assert resp.json()["full_name"] is None


def test_update_me_too_long(client: TestClient, auth_headers: dict[str, str]) -> None:
    resp = client.put(f"{API}/me", json={"full_name": "x" * 101}, headers=auth_headers)
    assert resp.status_code == 422


def test_update_me_requires_auth(client: TestClient) -> None:
    assert client.put(f"{API}/me", json={"full_name": "x"}).status_code == 401


# --------------------------------------------------------------------------- refresh / logout


def test_refresh_rotates_tokens(client: TestClient, user: User, db: Session) -> None:
    first = login(client, user.email).json()
    resp = client.post(f"{API}/refresh", json={"refresh_token": first["refresh_token"]})
    assert resp.status_code == 200
    second = resp.json()
    assert second["refresh_token"] != first["refresh_token"]
    assert jwt_helpers.decode_access_token(second["access_token"]) == user.id
    old = db.scalars(
        select(RefreshToken).where(
            RefreshToken.token_hash == jwt_helpers.hash_token(first["refresh_token"])
        )
    ).one()
    assert old.revoked is True
    # Stored hashed, never raw.
    assert (
        db.scalars(
            select(RefreshToken).where(
                RefreshToken.token_hash == second["refresh_token"]
            )
        ).first()
        is None
    )


def test_refresh_reuse_revokes_all_sessions(
    client: TestClient, user: User, db: Session
) -> None:
    session_a = login(client, user.email).json()
    session_b = login(client, user.email).json()
    rotated = client.post(
        f"{API}/refresh", json={"refresh_token": session_a["refresh_token"]}
    )
    assert rotated.status_code == 200
    new_a = rotated.json()

    # Replay of the already-rotated token = theft: 401 and every session is revoked.
    replay = client.post(
        f"{API}/refresh", json={"refresh_token": session_a["refresh_token"]}
    )
    assert replay.status_code == 401

    for token in (new_a["refresh_token"], session_b["refresh_token"]):
        assert (
            client.post(f"{API}/refresh", json={"refresh_token": token}).status_code
            == 401
        )
    db.expire_all()
    tokens = db.scalars(
        select(RefreshToken).where(RefreshToken.user_id == user.id)
    ).all()
    assert tokens and all(t.revoked for t in tokens)


def test_refresh_unknown_token(client: TestClient) -> None:
    resp = client.post(f"{API}/refresh", json={"refresh_token": "garbage"})
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "UNAUTHORIZED"


def test_refresh_expired_token(client: TestClient, user: User, db: Session) -> None:
    raw, token_hash, _ = jwt_helpers.create_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=datetime.now(UTC) - timedelta(seconds=1),
        )
    )
    db.commit()
    assert client.post(f"{API}/refresh", json={"refresh_token": raw}).status_code == 401


def test_refresh_inactive_user(client: TestClient, user: User, db: Session) -> None:
    tokens = login(client, user.email).json()
    user.is_active = False
    db.commit()
    assert (
        client.post(
            f"{API}/refresh", json={"refresh_token": tokens["refresh_token"]}
        ).status_code
        == 401
    )


def test_refresh_empty_token_422(client: TestClient) -> None:
    assert client.post(f"{API}/refresh", json={"refresh_token": ""}).status_code == 422


def test_logout_revokes_and_is_idempotent(client: TestClient, user: User) -> None:
    tokens = login(client, user.email).json()
    body = {"refresh_token": tokens["refresh_token"]}
    assert client.post(f"{API}/logout", json=body).status_code == 204
    assert client.post(f"{API}/logout", json=body).status_code == 204
    assert (
        client.post(f"{API}/logout", json={"refresh_token": "unknown"}).status_code
        == 204
    )
    assert client.post(f"{API}/refresh", json=body).status_code == 401


# --------------------------------------------------------------------------- rate limit


def test_register_and_login_rate_limited(client: TestClient, user: User) -> None:
    limiter.reset()
    limiter.enabled = True
    try:
        statuses = [
            client.post(
                f"{API}/register",
                json={"email": f"rl{i}@example.com", "password": "password123"},
            ).status_code
            for i in range(6)
        ]
        assert statuses[:5] == [201] * 5
        assert statuses[5] == 429

        login_statuses = [
            login(client, user.email, "wrong-password").status_code for _ in range(11)
        ]
        assert login_statuses[:10] == [401] * 10
        last = login(client, user.email)
        assert last.status_code == 429
        assert last.json()["error"]["code"] == "RATE_LIMITED"
    finally:
        limiter.enabled = False
        limiter.reset()


# --------------------------------------------------------------------------- providers / Google


@pytest.fixture
def google_configured(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-client-id")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "test-client-secret")


def mock_exchange(
    monkeypatch: pytest.MonkeyPatch, info: GoogleUserInfo | Exception
) -> list[str]:
    calls: list[str] = []

    async def _fake(code: str) -> GoogleUserInfo:
        calls.append(code)
        if isinstance(info, Exception):
            raise info
        return info

    monkeypatch.setattr(google, "exchange_code_for_userinfo", _fake)
    return calls


def google_info(**overrides: object) -> GoogleUserInfo:
    values: dict[str, object] = {
        "google_id": "g-123",
        "email": "guser@example.com",
        "email_verified": True,
        "full_name": "Google User",
        "avatar_url": "https://example.com/a.png",
    }
    values.update(overrides)
    return GoogleUserInfo(**values)  # type: ignore[arg-type]


def start_google(client: TestClient) -> str:
    resp = client.get(f"{API}/google", follow_redirects=False)
    assert resp.status_code == 307
    state = client.cookies.get("oauth_state")
    assert state
    return state


def test_providers(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    assert client.get(f"{API}/providers").json() == {"google": False}
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "id")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "secret")
    assert client.get(f"{API}/providers").json() == {"google": True}


def test_google_login_unconfigured_503(client: TestClient) -> None:
    resp = client.get(f"{API}/google", follow_redirects=False)
    assert resp.status_code == 503
    assert resp.json()["error"]["code"] == "SERVICE_UNAVAILABLE"


def test_google_login_sets_state_cookie(
    client: TestClient, google_configured: None
) -> None:
    resp = client.get(f"{API}/google", follow_redirects=False)
    assert resp.status_code == 307
    location = urlparse(resp.headers["location"])
    assert location.netloc == "accounts.google.com"
    params = parse_qs(location.query)
    assert params["client_id"] == ["test-client-id"]
    assert params["redirect_uri"] == [
        "http://localhost:8000/api/v1/auth/google/callback"
    ]
    set_cookie = resp.headers["set-cookie"]
    assert "oauth_state=" in set_cookie
    assert "HttpOnly" in set_cookie
    assert "Path=/api/v1/auth/google" in set_cookie
    assert params["state"] == [client.cookies.get("oauth_state")]


def test_google_callback_creates_user_and_redirects_with_tokens(
    client: TestClient,
    google_configured: None,
    monkeypatch: pytest.MonkeyPatch,
    db: Session,
) -> None:
    calls = mock_exchange(monkeypatch, google_info())
    state = start_google(client)
    resp = client.get(
        f"{API}/google/callback",
        params={"code": "abc", "state": state},
        follow_redirects=False,
    )
    assert resp.status_code == 302
    location = urlparse(resp.headers["location"])
    assert (
        f"{location.scheme}://{location.netloc}{location.path}"
        == "http://localhost:3000/auth/callback"
    )
    fragment = parse_qs(location.fragment)
    assert calls == ["abc"]
    created = db.scalars(select(User).where(User.email == "guser@example.com")).one()
    assert jwt_helpers.decode_access_token(fragment["access_token"][0]) == created.id
    assert fragment["refresh_token"][0]
    assert created.google_id == "g-123"
    assert created.oauth_provider == "google"
    assert created.hashed_password is None
    # Tokens never leak into the query string (only the fragment).
    assert "access_token" not in location.query


def test_google_callback_state_mismatch(
    client: TestClient, google_configured: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls = mock_exchange(monkeypatch, google_info())
    start_google(client)
    resp = client.get(
        f"{API}/google/callback",
        params={"code": "abc", "state": "forged"},
        follow_redirects=False,
    )
    assert resp.status_code == 302
    assert resp.headers["location"] == "http://localhost:3000/login?error=oauth_state"
    assert calls == []


def test_google_callback_without_cookie(
    client: TestClient, google_configured: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    mock_exchange(monkeypatch, google_info())
    resp = client.get(
        f"{API}/google/callback",
        params={"code": "abc", "state": "x"},
        follow_redirects=False,
    )
    assert resp.headers["location"].endswith("/login?error=oauth_state")


def test_google_callback_without_code(
    client: TestClient, google_configured: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    mock_exchange(monkeypatch, google_info())
    state = start_google(client)
    resp = client.get(
        f"{API}/google/callback", params={"state": state}, follow_redirects=False
    )
    assert resp.headers["location"].endswith("/login?error=oauth_failed")


def test_google_callback_exchange_error(
    client: TestClient, google_configured: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    mock_exchange(monkeypatch, google.GoogleOAuthError("boom"))
    state = start_google(client)
    resp = client.get(
        f"{API}/google/callback",
        params={"code": "abc", "state": state},
        follow_redirects=False,
    )
    assert resp.headers["location"].endswith("/login?error=oauth_failed")


def test_google_callback_unverified_email(
    client: TestClient, google_configured: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    mock_exchange(monkeypatch, google_info(email_verified=False))
    state = start_google(client)
    resp = client.get(
        f"{API}/google/callback",
        params={"code": "abc", "state": state},
        follow_redirects=False,
    )
    assert resp.headers["location"].endswith("/login?error=oauth_failed")


def test_google_links_existing_email_account(
    client: TestClient,
    google_configured: None,
    monkeypatch: pytest.MonkeyPatch,
    db: Session,
    user: User,
) -> None:
    mock_exchange(
        monkeypatch, google_info(email="owner@example.com", google_id="g-owner")
    )
    state = start_google(client)
    resp = client.get(
        f"{API}/google/callback",
        params={"code": "abc", "state": state},
        follow_redirects=False,
    )
    assert resp.status_code == 302
    fragment = parse_qs(urlparse(resp.headers["location"]).fragment)
    assert jwt_helpers.decode_access_token(fragment["access_token"][0]) == user.id
    db.refresh(user)
    assert user.google_id == "g-owner"
    assert user.oauth_provider == "google"
    assert user.full_name == "Owner User"  # existing name kept
    assert user.avatar_url == "https://example.com/a.png"
    assert db.query(User).filter(User.email == "owner@example.com").count() == 1
    # Password login still works after linking.
    assert login(client, "owner@example.com").status_code == 200


def test_google_returning_user_matched_by_google_id(
    client: TestClient,
    google_configured: None,
    monkeypatch: pytest.MonkeyPatch,
    db: Session,
) -> None:
    existing = make_user(db, "old@example.com", google_id="g-999", avatar_url=None)
    mock_exchange(
        monkeypatch, google_info(google_id="g-999", email="changed@example.com")
    )
    state = start_google(client)
    resp = client.get(
        f"{API}/google/callback",
        params={"code": "c", "state": state},
        follow_redirects=False,
    )
    fragment = parse_qs(urlparse(resp.headers["location"]).fragment)
    assert jwt_helpers.decode_access_token(fragment["access_token"][0]) == existing.id
    db.refresh(existing)
    assert existing.avatar_url == "https://example.com/a.png"


def test_google_email_linked_to_other_google_account(
    client: TestClient,
    google_configured: None,
    monkeypatch: pytest.MonkeyPatch,
    db: Session,
) -> None:
    make_user(db, "taken@example.com", google_id="g-first")
    mock_exchange(
        monkeypatch, google_info(email="taken@example.com", google_id="g-second")
    )
    state = start_google(client)
    resp = client.get(
        f"{API}/google/callback",
        params={"code": "c", "state": state},
        follow_redirects=False,
    )
    assert resp.headers["location"].endswith("/login?error=oauth_failed")


@pytest.mark.parametrize("by_google_id", [True, False])
def test_google_inactive_account_rejected(
    client: TestClient,
    google_configured: None,
    monkeypatch: pytest.MonkeyPatch,
    db: Session,
    by_google_id: bool,
) -> None:
    make_user(
        db,
        "inactive@example.com",
        is_active=False,
        google_id="g-in" if by_google_id else None,
    )
    mock_exchange(
        monkeypatch, google_info(email="inactive@example.com", google_id="g-in")
    )
    state = start_google(client)
    resp = client.get(
        f"{API}/google/callback",
        params={"code": "c", "state": state},
        follow_redirects=False,
    )
    assert resp.headers["location"].endswith("/login?error=oauth_failed")


# --------------------------------------------------------------------------- google.py helpers


def _patch_httpx(monkeypatch: pytest.MonkeyPatch, handler: httpx.MockTransport) -> None:
    real = httpx.AsyncClient

    def _factory(**kwargs: object) -> httpx.AsyncClient:
        return real(transport=handler, **kwargs)  # type: ignore[arg-type]

    monkeypatch.setattr(google.httpx, "AsyncClient", _factory)


async def test_exchange_code_success(monkeypatch: pytest.MonkeyPatch) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "oauth2.googleapis.com":
            assert b"code=the-code" in request.content
            return httpx.Response(200, json={"access_token": "at"})
        assert request.headers["Authorization"] == "Bearer at"
        return httpx.Response(
            200,
            json={
                "sub": "42",
                "email": " Mixed@Example.COM ",
                "email_verified": True,
                "name": "N" * 150,
                "picture": "https://x/" + "p" * 600,
            },
        )

    _patch_httpx(monkeypatch, httpx.MockTransport(handler))
    info = await google.exchange_code_for_userinfo("the-code")
    assert info.google_id == "42"
    assert info.email == "mixed@example.com"
    assert info.email_verified is True
    assert info.full_name == "N" * 100
    assert info.avatar_url is None


@pytest.mark.parametrize(
    ("token_resp", "info_resp"),
    [
        (httpx.Response(400, json={}), None),
        (httpx.Response(200, json={"no": "token"}), None),
        (
            httpx.Response(200, json={"access_token": "at"}),
            httpx.Response(500, json={}),
        ),
        (
            httpx.Response(200, json={"access_token": "at"}),
            httpx.Response(200, json={"sub": "1"}),
        ),
        (
            httpx.Response(200, json={"access_token": "at"}),
            httpx.Response(200, json=[1, 2]),
        ),
        (
            httpx.Response(200, json={"access_token": "at"}),
            httpx.Response(200, content=b"not json"),
        ),
    ],
)
async def test_exchange_code_failures(
    monkeypatch: pytest.MonkeyPatch,
    token_resp: httpx.Response,
    info_resp: httpx.Response | None,
) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "oauth2.googleapis.com":
            return token_resp
        assert info_resp is not None
        return info_resp

    _patch_httpx(monkeypatch, httpx.MockTransport(handler))
    with pytest.raises(google.GoogleOAuthError):
        await google.exchange_code_for_userinfo("c")


async def test_exchange_code_network_error(monkeypatch: pytest.MonkeyPatch) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("down", request=request)

    _patch_httpx(monkeypatch, httpx.MockTransport(handler))
    with pytest.raises(google.GoogleOAuthError, match="ConnectError"):
        await google.exchange_code_for_userinfo("c")
