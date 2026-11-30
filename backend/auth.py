"""Supabase access-token verification and workspace-role dependencies."""

import logging
import os
from dataclasses import dataclass
from functools import lru_cache
from typing import Any
from urllib.parse import urlsplit
from uuid import UUID

import jwt
from fastapi import Depends, Header, HTTPException
from jwt import PyJWKClient
from jwt.exceptions import PyJWKClientConnectionError, PyJWKClientError, PyJWTError

logger = logging.getLogger("vietbiz.auth")

WORKSPACE_ROLES = frozenset({"owner", "admin", "editor", "viewer"})
WRITE_ROLES = frozenset({"owner", "admin", "editor"})


@dataclass(frozen=True)
class WorkspacePrincipal:
    user_id: str
    workspace_id: str
    workspace_name: str
    role: str


def auth_required() -> bool:
    app_env = os.getenv("APP_ENV", "").strip().lower()
    if app_env in {"prod", "production", "staging"}:
        return True

    test_mode = os.getenv("TEST_MODE", "").strip().lower() in {"1", "true", "yes", "on"}
    dev_env = app_env in {"dev", "development", "local", "test", "testing"}

    configured = os.getenv("SUPABASE_AUTH_REQUIRED")
    if configured is not None:
        wants_auth = configured.strip().lower() in {"1", "true", "yes", "on"}
        if wants_auth:
            return True
        if dev_env or test_mode or (app_env == "" and not os.getenv("SUPABASE_URL", "").strip()):
            return False
        return True

    if os.getenv("SUPABASE_URL", "").strip():
        return True
    if test_mode:
        return False
    return True


def _is_http_url(value: str) -> bool:
    parsed = urlsplit(value.strip())
    return parsed.scheme.lower() in {"http", "https"} and bool(parsed.netloc)


def _resolve_jwks_url(supabase_url: str) -> str:
    configured_secret = os.getenv("SUPABASE_JWT_SECRET", "").strip()
    if _is_http_url(configured_secret) and configured_secret.startswith(f"{supabase_url}/"):
        return configured_secret
    return f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"


def validate_auth_startup_config() -> None:
    """Fail fast at startup if prod/staging is missing required auth/admin secrets."""
    app_env = os.getenv("APP_ENV", "").strip().lower()
    if app_env in {"prod", "production", "staging"}:
        if not os.getenv("SUPABASE_URL", "").strip():
            raise RuntimeError(
                f"APP_ENV={app_env} requires SUPABASE_URL to be configured."
            )
        if len(os.getenv("ADMIN_TOKEN", "").strip()) < 32:
            raise RuntimeError(
                f"APP_ENV={app_env} requires ADMIN_TOKEN with at least 32 characters."
            )
    configured_secret = os.getenv("SUPABASE_JWT_SECRET", "").strip()
    if _is_http_url(configured_secret):
        logger.warning(
            "SUPABASE_JWT_SECRET is set to a URL (%s); ignoring it for HS256 and using JWKS.",
            configured_secret,
        )


@lru_cache(maxsize=4)
def _jwks_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(
        jwks_url,
        cache_keys=True,
        timeout=5,
    )


def _decode_access_token(token: str) -> dict[str, Any]:
    supabase_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    if not supabase_url:
        raise HTTPException(503, "Supabase authentication is not configured.")

    issuer = f"{supabase_url}/auth/v1"
    try:
        algorithm = jwt.get_unverified_header(token).get("alg")
        if algorithm == "HS256":
            secret = os.getenv("SUPABASE_JWT_SECRET", "").strip()
            if not secret or _is_http_url(secret):
                if _is_http_url(secret):
                    logger.warning(
                        "Rejecting HS256 token because SUPABASE_JWT_SECRET is configured as a URL instead of an HS256 secret."
                    )
                raise HTTPException(401, "Invalid access token.")
            key: Any = secret
        elif algorithm in {"ES256", "RS256"}:
            jwks_url = _resolve_jwks_url(supabase_url)
            key = _jwks_client(jwks_url).get_signing_key_from_jwt(token).key
        else:
            raise HTTPException(401, "Invalid access token.")

        claims = jwt.decode(
            token,
            key,
            algorithms=[algorithm],
            audience="authenticated",
            issuer=issuer,
            options={"require": ["exp", "sub", "role", "iss", "aud"]},
        )
    except HTTPException:
        raise
    except PyJWKClientConnectionError as exc:
        raise HTTPException(503, "Unable to verify Supabase signing keys.") from exc
    except (PyJWKClientError, PyJWTError, ValueError) as exc:
        raise HTTPException(401, "Invalid or expired access token.") from exc

    if claims.get("role") != "authenticated":
        raise HTTPException(401, "Invalid access token.")
    try:
        UUID(str(claims.get("sub", "")))
    except ValueError as exc:
        raise HTTPException(401, "Invalid access token.") from exc
    return claims


def get_workspace_principal(
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-ID"),
) -> WorkspacePrincipal:
    if not auth_required():
        return WorkspacePrincipal("local", "default", "Không gian làm việc", "owner")

    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Cần đăng nhập để truy cập không gian làm việc.")

    token = authorization[7:].strip()
    if not token:
        raise HTTPException(401, "Cần đăng nhập để truy cập không gian làm việc.")

    claims = _decode_access_token(token)
    memberships = claims.get("workspace_memberships")
    if not isinstance(memberships, list):
        raise HTTPException(403, "Tài khoản chưa được gán vào workspace nào.")

    valid_memberships = []
    for membership in memberships:
        if not isinstance(membership, dict):
            continue
        workspace_id = membership.get("id")
        role = membership.get("role")
        name = membership.get("name")
        try:
            UUID(str(workspace_id))
        except (ValueError, TypeError):
            continue
        if role in WORKSPACE_ROLES:
            valid_memberships.append(
                (str(workspace_id), str(name or "Workspace")[:120], role)
            )

    if x_workspace_id:
        selected = next(
            (membership for membership in valid_memberships if membership[0] == x_workspace_id),
            None,
        )
        if selected is None:
            raise HTTPException(403, "Bạn không có quyền truy cập workspace này.")
    elif len(valid_memberships) == 1:
        selected = valid_memberships[0]
    elif not valid_memberships:
        raise HTTPException(403, "Tài khoản chưa có workspace hợp lệ.")
    else:
        raise HTTPException(400, "Hãy chọn workspace bằng header X-Workspace-ID.")

    return WorkspacePrincipal(
        user_id=str(claims["sub"]),
        workspace_id=selected[0],
        workspace_name=selected[1],
        role=selected[2],
    )


def require_workspace_role(*allowed_roles: str):
    allowed = frozenset(allowed_roles)
    if not allowed or not allowed.issubset(WORKSPACE_ROLES):
        raise ValueError("Allowed roles must be selected from WORKSPACE_ROLES.")

    def dependency(
        principal: WorkspacePrincipal = Depends(get_workspace_principal),
    ) -> WorkspacePrincipal:
        if principal.role not in allowed:
            raise HTTPException(403, "Vai trò của bạn không được phép thực hiện thao tác này.")
        return principal

    return dependency


def require_workspace_editor(
    principal: WorkspacePrincipal = Depends(get_workspace_principal),
) -> WorkspacePrincipal:
    return require_workspace_role(*WRITE_ROLES)(principal)
