import time
from uuid import uuid4

import jwt
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from backend.auth import (
    WorkspacePrincipal,
    auth_required,
    get_workspace_principal,
    require_workspace_role,
    validate_auth_startup_config,
)
from backend.main import app


JWT_SECRET = "test-only-signing-secret-that-is-long-enough"
SUPABASE_URL = "https://example.supabase.co"
client = TestClient(app)


def _token(memberships, **overrides):
    claims = {
        "aud": "authenticated",
        "exp": int(time.time()) + 600,
        "iss": f"{SUPABASE_URL}/auth/v1",
        "role": "authenticated",
        "sub": str(uuid4()),
        "workspace_memberships": memberships,
    }
    claims.update(overrides)
    return jwt.encode(claims, JWT_SECRET, algorithm="HS256")


@pytest.fixture
def configured_auth(monkeypatch):
    monkeypatch.setenv("SUPABASE_AUTH_REQUIRED", "true")
    monkeypatch.setenv("SUPABASE_URL", SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_JWT_SECRET", JWT_SECRET)


def test_workspace_principal_uses_verified_membership(configured_auth):
    workspace_id = str(uuid4())
    token = _token([{"id": workspace_id, "name": "Startup", "role": "editor"}])

    principal = get_workspace_principal(f"Bearer {token}", workspace_id)

    assert principal.workspace_id == workspace_id
    assert principal.role == "editor"


def test_workspace_principal_rejects_unassigned_workspace(configured_auth):
    workspace_id = str(uuid4())
    token = _token([{"id": workspace_id, "name": "Startup", "role": "viewer"}])

    with pytest.raises(HTTPException) as error:
        get_workspace_principal(f"Bearer {token}", str(uuid4()))

    assert error.value.status_code == 403


def test_workspace_principal_requires_workspace_selection_for_multiple_memberships(configured_auth):
    memberships = [
        {"id": str(uuid4()), "name": "First", "role": "owner"},
        {"id": str(uuid4()), "name": "Second", "role": "viewer"},
    ]

    with pytest.raises(HTTPException) as error:
        get_workspace_principal(f"Bearer {_token(memberships)}", None)

    assert error.value.status_code == 400


def test_workspace_role_rejects_viewer_writes():
    dependency = require_workspace_role("owner", "admin", "editor")
    principal = WorkspacePrincipal(str(uuid4()), str(uuid4()), "Startup", "viewer")

    with pytest.raises(HTTPException) as error:
        dependency(principal)

    assert error.value.status_code == 403


def test_workspace_principal_rejects_missing_or_invalid_tokens(configured_auth):
    with pytest.raises(HTTPException) as missing_error:
        get_workspace_principal(None, None)
    assert missing_error.value.status_code == 401

    invalid_token = _token([], iss="https://attacker.example/auth/v1")
    with pytest.raises(HTTPException) as invalid_error:
        get_workspace_principal(f"Bearer {invalid_token}", None)
    assert invalid_error.value.status_code == 401


def test_workspace_api_requires_verified_membership(configured_auth):
    workspace_id = str(uuid4())
    token = _token([{"id": workspace_id, "name": "Startup", "role": "viewer"}])

    missing_token = client.get("/api/business-context")
    valid_membership = client.get(
        "/api/business-context",
        headers={
            "Authorization": f"Bearer {token}",
            "X-Workspace-ID": workspace_id,
        },
    )
    forged_workspace = client.get(
        "/api/business-context",
        headers={
            "Authorization": f"Bearer {token}",
            "X-Workspace-ID": str(uuid4()),
        },
    )

    assert missing_token.status_code == 401
    assert valid_membership.status_code == 200
    assert forged_workspace.status_code == 403


def test_local_mode_retains_default_workspace(monkeypatch):
    monkeypatch.setenv("SUPABASE_AUTH_REQUIRED", "false")
    monkeypatch.delenv("SUPABASE_URL", raising=False)

    principal = get_workspace_principal(None, None)

    assert principal.workspace_id == "default"
    assert principal.role == "owner"


def test_production_cannot_disable_auth_with_environment_override(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("SUPABASE_AUTH_REQUIRED", "false")
    monkeypatch.setenv("SUPABASE_URL", SUPABASE_URL)

    assert auth_required() is True
    assert client.get("/api/ai/health").status_code == 401


def test_unconfigured_environment_fails_closed(monkeypatch):
    monkeypatch.delenv("APP_ENV", raising=False)
    monkeypatch.delenv("TEST_MODE", raising=False)
    monkeypatch.delenv("SUPABASE_AUTH_REQUIRED", raising=False)
    monkeypatch.delenv("SUPABASE_URL", raising=False)

    assert auth_required() is True


def test_staging_cannot_disable_auth_and_startup_validates(monkeypatch):
    monkeypatch.setenv("APP_ENV", "staging")
    monkeypatch.setenv("SUPABASE_AUTH_REQUIRED", "false")
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("ADMIN_TOKEN", raising=False)

    assert auth_required() is True
    with pytest.raises(RuntimeError):
        validate_auth_startup_config()

    monkeypatch.setenv("SUPABASE_URL", SUPABASE_URL)
    monkeypatch.setenv("ADMIN_TOKEN", "x" * 32)
    validate_auth_startup_config()


def test_jwks_url_in_jwt_secret_is_not_used_as_hs256_secret(monkeypatch):
    jwks_url = f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json"
    monkeypatch.setenv("SUPABASE_AUTH_REQUIRED", "true")
    monkeypatch.setenv("SUPABASE_URL", SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_JWT_SECRET", jwks_url)

    forged_hs256 = jwt.encode(
        {
            "aud": "authenticated",
            "exp": int(time.time()) + 600,
            "iss": f"{SUPABASE_URL}/auth/v1",
            "role": "authenticated",
            "sub": str(uuid4()),
            "workspace_memberships": [{"id": str(uuid4()), "name": "WS", "role": "owner"}],
        },
        jwks_url,
        algorithm="HS256",
    )

    with pytest.raises(HTTPException) as error:
        get_workspace_principal(f"Bearer {forged_hs256}", None)
    assert error.value.status_code == 401


def test_public_vs_authenticated_and_guest_endpoints(monkeypatch):
    # 1. Production/auth-required: /healthz and /api/billing/plans stay public (200),
    # while workspace routes and /api/ai/health return 401 without token.
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("SUPABASE_AUTH_REQUIRED", "true")
    monkeypatch.setenv("SUPABASE_URL", SUPABASE_URL)

    assert client.get("/healthz").status_code == 200
    assert client.get("/api/billing/plans").status_code == 200
    assert client.get("/api/ai/health").status_code == 401
    assert client.post(
        "/api/morphos/evaluate",
        json={"manual_scenario": True, "sku": "SKU-1", "quantity": 10, "moq": 10, "base_unit_price_vnd": 1000, "quote_valid_until_day": 7, "initial_cash_vnd": 50000, "payment_schedule": [{"day": 0, "amount_vnd": 10000, "label": "Dot 1"}]},
    ).status_code == 401

    # 2. Development/guest mode (SUPABASE_AUTH_REQUIRED=false): tab endpoints return 200 (never 401/500)
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("SUPABASE_AUTH_REQUIRED", "false")
    assert client.get("/api/billing/plans").status_code == 200
    assert client.get("/api/ai/health").status_code == 200
    assert client.get("/api/market/intelligence").status_code == 200
    assert client.get("/api/market/analytics").status_code == 200
    assert client.get("/api/quotes/sample").status_code == 200
    assert client.get("/api/quotes/confirmed").status_code == 200
    assert client.get("/api/morphos/benchmarks").status_code == 200
    assert client.get("/api/decisions").status_code == 200
    assert client.get("/api/survival/reminders").status_code == 200
    assert client.post("/api/survival/true-margin", json=[]).status_code == 200
    assert client.post(
        "/api/morphos/evaluate",
        json={"manual_scenario": True, "sku": "SKU-1", "quantity": 10, "moq": 10, "base_unit_price_vnd": 1000, "quote_valid_until_day": 7, "initial_cash_vnd": 50000, "payment_schedule": [{"day": 0, "amount_vnd": 10000, "label": "Dot 1"}]},
    ).status_code == 200
    assert client.post(
        "/api/chat",
        json={"messages": [{"role": "user", "content": "Xin chao"}]},
    ).status_code == 200


def test_settlement_import_to_inflows_persists_without_500(monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("SUPABASE_AUTH_REQUIRED", "false")

    resp = client.post(
        "/api/settlement/import-to-inflows",
        json={"inflows": [{"day": 7, "amount_vnd": 15000000, "label": "Shopee settlement", "platform": "shopee"}]},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["merged_count"] == 1
    assert data["total_inflows"] >= 1
