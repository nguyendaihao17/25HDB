"""Verify production API liveness and authentication without printing credentials."""

import getpass
import os
import sys
from typing import Callable
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


class _NoRedirectHandler(HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        return None


def _request_status(
    url: str,
    access_token: str | None = None,
    workspace_id: str | None = None,
) -> int:
    headers = {"Accept": "application/json"}
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"
    if workspace_id:
        headers["X-Workspace-ID"] = workspace_id
    request = Request(url, headers=headers)
    opener = build_opener(_NoRedirectHandler)
    try:
        with opener.open(request, timeout=10) as response:
            return response.status
    except HTTPError as exc:
        return exc.code
    except (URLError, TimeoutError) as exc:
        raise RuntimeError("Unable to reach a staging API endpoint.") from exc


def run_smoke_check(
    api_base_url: str,
    access_token: str | None = None,
    workspace_id: str | None = None,
    request_status: Callable[[str, str | None, str | None], int] = _request_status,
) -> list[str]:
    parsed = urlsplit(api_base_url)
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.username
        or parsed.password
        or parsed.query
        or parsed.fragment
        or parsed.path not in {"", "/"}
    ):
        raise ValueError("Set STAGING_API_BASE_URL to an API origin without credentials or paths.")
    if parsed.scheme != "https" and parsed.hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise ValueError("Remote staging URLs must use HTTPS.")

    base = api_base_url.rstrip("/")
    checks: list[tuple[str, str, str | None, int]] = [
        ("liveness", "/healthz", None, 200),
        ("anonymous AI health is denied", "/api/ai/health", None, 401),
        ("anonymous workspace access is denied", "/api/business-context", None, 401),
    ]
    if access_token:
        checks.extend(
            [
                ("authenticated AI health", "/api/ai/health", access_token, 200),
                ("authenticated workspace access", "/api/business-context", access_token, 200),
            ]
        )

    results = []
    for label, path, token, expected_status in checks:
        actual_status = request_status(
            f"{base}{path}",
            token,
            workspace_id if token else None,
        )
        if actual_status != expected_status:
            raise RuntimeError(
                f"Staging check failed for {path}: expected HTTP {expected_status}, "
                f"received HTTP {actual_status}."
            )
        results.append(f"PASS: {label} (HTTP {actual_status})")
    if not access_token:
        results.append("SKIP: authenticated checks; no token provided.")
    return results


def main() -> int:
    api_base_url = os.getenv("STAGING_API_BASE_URL", "http://127.0.0.1:8000")
    access_token = os.getenv("STAGING_ACCESS_TOKEN", "").strip() or None
    workspace_id = os.getenv("STAGING_WORKSPACE_ID", "").strip() or None
    if not access_token and sys.stdin.isatty():
        access_token = getpass.getpass(
            "Optional Supabase access token for authenticated checks (Enter to skip): "
        ).strip() or None

    try:
        for result in run_smoke_check(api_base_url, access_token, workspace_id):
            print(result)
        return 0
    except (RuntimeError, ValueError) as exc:
        print(f"Staging smoke check failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
