"""Business profile (/settings) API tests."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.utils import validators

API = "/api/v1/settings"


def profile_body(**overrides: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "business_name": "Acme Studio",
        "gstin": "29abcde1234f1z5",
        "email": "billing@acme.example",
        "phone": "9876543210",
        "address_line1": "1 MG Road",
        "address_line2": "",
        "city": "Bengaluru",
        "state_code": "29",
        "pincode": "560001",
        "invoice_prefix": "acme",
        "default_gst_rate": "18",
        "bank_details": "HDFC 1234",
    }
    body.update(overrides)
    return body


def test_get_404_then_put_creates_then_put_updates(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    resp = client.get(API, headers=auth_headers)
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "NOT_FOUND"

    created = client.put(API, json=profile_body(), headers=auth_headers)
    assert created.status_code == 200
    body = created.json()
    assert body["gstin"] == "29ABCDE1234F1Z5"
    assert body["state"] == "Karnataka"
    assert body["invoice_prefix"] == "ACME"
    assert body["default_gst_rate"] == "18.00"
    assert body["address_line2"] is None

    assert client.get(API, headers=auth_headers).json() == body

    updated = client.put(
        API,
        json=profile_body(
            business_name="Renamed", state_code="27", gstin=None, state="maharashtra"
        ),
        headers=auth_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["id"] == body["id"]
    assert updated.json()["business_name"] == "Renamed"
    assert updated.json()["state"] == "Maharashtra"
    assert updated.json()["gstin"] is None


def test_settings_require_auth(client: TestClient) -> None:
    assert client.get(API).status_code == 401
    assert client.put(API, json=profile_body()).status_code == 401


def test_settings_are_per_user(
    client: TestClient, auth_headers: dict[str, str], other_auth_headers: dict[str, str]
) -> None:
    client.put(API, json=profile_body(), headers=auth_headers)
    assert client.get(API, headers=other_auth_headers).status_code == 404
    other = client.put(
        API, json=profile_body(business_name="Other Biz"), headers=other_auth_headers
    )
    assert other.status_code == 200
    assert (
        client.get(API, headers=auth_headers).json()["business_name"] == "Acme Studio"
    )


@pytest.mark.parametrize(
    "overrides",
    [
        {"gstin": "INVALIDGSTIN"},
        {"gstin": "27ABCDE1234F1Z5"},  # prefix mismatches state_code 29
        {"gstin": "99ABCDE1234F1Z5"},  # unknown state prefix
        {"pincode": "012345"},
        {"pincode": "56001"},
        {"state_code": "00"},
        {"state": "Kerala"},  # does not match state_code 29
        {"default_gst_rate": "10"},
        {"default_gst_rate": "NaN"},
        {"invoice_prefix": "IN-V"},
        {"invoice_prefix": "TOOLONGPREFIX"},
        {"invoice_prefix": "ABCDEF"},  # > 5 chars would break the 16-char GST limit
        {"business_name": ""},
        {"address_line1": ""},
        {"city": "   "},
        {"email": "not-an-email"},
    ],
)
def test_settings_validation_422(
    client: TestClient, auth_headers: dict[str, str], overrides: dict[str, Any]
) -> None:
    resp = client.put(API, json=profile_body(**overrides), headers=auth_headers)
    assert resp.status_code == 422, resp.json()
    assert resp.json()["error"]["code"] == "VALIDATION_ERROR"


def test_settings_missing_required_fields(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    resp = client.put(API, json={"business_name": "x"}, headers=auth_headers)
    assert resp.status_code == 422


# --------------------------------------------------------------------------- validators


@pytest.mark.parametrize("value", ["29ABCDE1234F1Z5", " 27aaaaa0000a1zz "])
def test_validate_gstin_ok(value: str) -> None:
    assert validators.validate_gstin(value) == value.strip().upper()


@pytest.mark.parametrize(
    "value", ["", "29ABCDE1234F1Y5", "29ABCDE1234F0Z5", "00ABCDE1234F1Z5"]
)
def test_validate_gstin_bad(value: str) -> None:
    with pytest.raises(ValueError):
        validators.validate_gstin(value)


def test_validate_pincode_and_state_code() -> None:
    assert validators.validate_pincode(" 560001 ") == "560001"
    assert validators.validate_state_code(" 07 ") == "07"
    with pytest.raises(ValueError):
        validators.validate_pincode("1234567")
    with pytest.raises(ValueError):
        validators.validate_state_code("7")
