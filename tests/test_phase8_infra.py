"""
tests/test_phase8_infra.py — Kiểm thử Middleware Request-ID, Rate Limiting và Tệp Hạ tầng.
"""

import os
import pytest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.main import app
from backend.ai.gemini_gateway import gateway
from backend.middleware import (
    reset_rate_limit_store,
    set_rate_limiting_enabled,
    RATE_LIMIT_RULES,
)


@pytest.fixture(autouse=True)
def clean_rate_limits():
    """Reset rate limiter state before each test."""
    reset_rate_limit_store()
    set_rate_limiting_enabled(True)
    yield
    reset_rate_limit_store()
    set_rate_limiting_enabled(True)


def test_request_id_middleware_generated():
    """Kiểm tra X-Request-ID tự động được tạo và trả về trong response header."""
    client = TestClient(app)
    response = client.get("/api/ai/health")
    assert response.status_code == 200
    assert "X-Request-ID" in response.headers
    assert len(response.headers["X-Request-ID"]) > 10


def test_request_id_middleware_preserved():
    """Kiểm tra X-Request-ID từ client gửi lên được giữ nguyên qua pipeline."""
    client = TestClient(app)
    custom_id = "custom-trace-uuid-12345"
    response = client.get("/api/ai/health", headers={"X-Request-ID": custom_id})
    assert response.status_code == 200
    assert response.headers.get("X-Request-ID") == custom_id


def test_rate_limiter_extract_endpoint():
    """Kiểm tra rate limit trên /api/quotes/extract (tối đa 20 req/60s)."""
    client = TestClient(app)
    # Gửi 20 request hợp lệ
    payload = {"raw_text": "Báo giá: 100 cái", "sku": "SKU-TEST"}
    for i in range(20):
        resp = client.post("/api/quotes/extract", json=payload)
        assert resp.status_code in (200, 422), f"Request {i+1} failed with {resp.status_code}"

    # Request thứ 21 phải bị chặn 429
    blocked_resp = client.post("/api/quotes/extract", json=payload)
    assert blocked_resp.status_code == 429
    assert "Rate limit exceeded" in blocked_resp.json()["detail"]
    assert "Retry-After" in blocked_resp.headers
    assert "X-Request-ID" in blocked_resp.headers


def test_rate_limiter_reset():
    """Kiểm tra sau khi reset rate limit store, client lại có thể gửi request bình thường."""
    client = TestClient(app)
    payload = {"raw_text": "Báo giá test", "sku": "SKU-TEST"}
    for _ in range(20):
        client.post("/api/quotes/extract", json=payload)

    # Đang bị chặn
    assert client.post("/api/quotes/extract", json=payload).status_code == 429

    # Reset
    reset_rate_limit_store()

    # Sau reset, request lại thành công
    resp = client.post("/api/quotes/extract", json=payload)
    assert resp.status_code in (200, 422)


def test_gemini_live_health_check_is_rate_limited():
    client = TestClient(app)
    limit, window = RATE_LIMIT_RULES["/api/ai/health"]
    assert limit >= 20
    with patch.object(gateway, "check_health", return_value={"state": "CONNECTION_VERIFIED"}):
        for _ in range(limit):
            assert client.get("/api/ai/health?verify=true").status_code == 200
        blocked = client.get("/api/ai/health?verify=1")

    assert blocked.status_code == 429
    assert blocked.headers["Retry-After"] == str(window)


def test_gateway_check_health_uses_short_ttl_cache_and_invalidates_on_key_change():
    from types import SimpleNamespace
    from unittest.mock import MagicMock

    mock_client = MagicMock()
    mock_client.models.get.return_value = SimpleNamespace(display_name="Gemini 3.5 Flash Lite")
    original_key = gateway.api_key
    original_client = gateway._client
    try:
        gateway.api_key = "test-health-key"
        gateway._client = mock_client
        gateway.reset_health_cache()

        first = gateway.check_health(verify_live=True)
        second = gateway.check_health(verify_live=True)

        assert first["state"] == "CONNECTION_VERIFIED"
        assert second["state"] == "CONNECTION_VERIFIED"
        assert mock_client.models.get.call_count == 1

        gateway.reset_health_cache()
        gateway.check_health(verify_live=True)
        assert mock_client.models.get.call_count == 2
    finally:
        gateway.api_key = original_key
        gateway._client = original_client
        gateway.reset_health_cache()


def test_rate_limiter_covers_llm_endpoints_and_isolates_tokens():
    """Rate limit áp dụng cho các endpoint LLM khác (như /api/rag/query) và tách bucket theo Bearer token."""
    client = TestClient(app)
    limit, _ = RATE_LIMIT_RULES["/api/rag/query"]
    for _ in range(limit):
        resp = client.post(
            "/api/rag/query",
            json={"query": "hộp carton"},
            headers={"Authorization": "Bearer user-token-alpha-12345"},
        )
        assert resp.status_code == 200

    blocked = client.post(
        "/api/rag/query",
        json={"query": "hộp carton"},
        headers={"Authorization": "Bearer user-token-alpha-12345"},
    )
    assert blocked.status_code == 429

    # Người dùng khác dùng token khác vẫn gọi bình thường dù cùng IP
    other_user = client.post(
        "/api/rag/query",
        json={"query": "hộp carton"},
        headers={"Authorization": "Bearer user-token-beta-67890"},
    )
    assert other_user.status_code == 200


def test_infra_files_exist():
    """Kiểm tra sự tồn tại của Dockerfile và GitHub Actions workflow."""
    assert os.path.isfile("Dockerfile")
    assert os.path.isfile(".dockerignore")
    assert os.path.isfile("frontend/Dockerfile")
    assert os.path.isfile("frontend/.dockerignore")
    assert os.path.isfile("compose.yaml")
    assert os.path.isfile(".github/workflows/test.yml")
