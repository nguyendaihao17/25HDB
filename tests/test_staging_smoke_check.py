import pytest

from scripts.staging_smoke_check import run_smoke_check


def test_staging_smoke_check_verifies_liveness_and_auth_guards():
    observed = []
    statuses = {
        "/healthz": 200,
        "/api/ai/health": 401,
        "/api/business-context": 401,
    }

    def request_status(url, token, workspace_id):
        path = url.removeprefix("http://127.0.0.1:8000")
        observed.append((path, token, workspace_id))
        return statuses[path]

    results = run_smoke_check("http://127.0.0.1:8000", request_status=request_status)

    assert len(results) == 4
    assert all(token is None and workspace_id is None for _, token, workspace_id in observed)


def test_staging_smoke_check_can_verify_authenticated_workspace():
    statuses = {
        ("/healthz", None): 200,
        ("/api/ai/health", None): 401,
        ("/api/business-context", None): 401,
        ("/api/ai/health", "test-token"): 200,
        ("/api/business-context", "test-token"): 200,
    }

    def request_status(url, token, workspace_id):
        path = url.split("8000", 1)[1]
        observed.append((path, token, workspace_id))
        return statuses[(path, token)]

    observed = []
    results = run_smoke_check(
        "http://localhost:8000",
        access_token="test-token",
        workspace_id="workspace-123",
        request_status=request_status,
    )

    assert len(results) == 5
    assert all("test-token" not in result for result in results)
    assert all(
        workspace_id == ("workspace-123" if token else None)
        for _, token, workspace_id in observed
    )


def test_staging_smoke_check_rejects_remote_http_and_embedded_credentials():
    with pytest.raises(ValueError, match="HTTPS"):
        run_smoke_check("http://staging.example.com")
    with pytest.raises(ValueError, match="origin"):
        run_smoke_check("https://user:password@staging.example.com")
