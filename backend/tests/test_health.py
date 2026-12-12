"""Health check and global error-format tests."""

from fastapi.testclient import TestClient


def test_health(client: TestClient) -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "healthy"}


def test_unknown_route_uses_error_format(client: TestClient) -> None:
    resp = client.get("/api/v1/does-not-exist")
    assert resp.status_code == 404
    body = resp.json()
    assert set(body) == {"error"}
    assert body["error"]["code"] == "NOT_FOUND"
    assert isinstance(body["error"]["message"], str)


def test_method_not_allowed_uses_error_format(client: TestClient) -> None:
    resp = client.delete("/health")
    assert resp.status_code == 405
    assert resp.json()["error"]["code"] == "METHOD_NOT_ALLOWED"


def test_validation_error_format(client: TestClient) -> None:
    resp = client.post("/api/v1/auth/register", json={"email": "not-an-email"})
    assert resp.status_code == 422
    error = resp.json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    assert "email" in error["message"]
    assert isinstance(error["details"], list) and error["details"]


def test_missing_token_is_401_in_error_format(client: TestClient) -> None:
    resp = client.get("/api/v1/clients")
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "UNAUTHORIZED"


def test_invalid_token_is_401(client: TestClient) -> None:
    resp = client.get("/api/v1/clients", headers={"Authorization": "Bearer not-a-jwt"})
    assert resp.status_code == 401
    assert resp.json()["error"]["message"] == "Invalid or expired token"
