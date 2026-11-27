"""Scope application data and protect administrative API routes."""

import os
from hmac import compare_digest

from fastapi import Depends, Header, HTTPException, Response

from backend.auth import WorkspacePrincipal, get_workspace_principal


def current_workspace(
    principal: WorkspacePrincipal = Depends(get_workspace_principal),
) -> str:
    return principal.workspace_id


def check_workspace(workspace: str, requested: str | None) -> None:
    if requested is not None and requested != workspace:
        raise HTTPException(403, "Không thể truy cập dữ liệu ngoài workspace đang chọn.")


def require_admin(response: Response, token: str | None = Header(None, alias="X-Admin-Token")) -> None:
    expected = os.getenv("ADMIN_TOKEN", "").strip()
    if len(expected) < 32 or not token or not compare_digest(token.encode(), expected.encode()):
        raise HTTPException(401, "Cần token quản trị đã cấu hình và hợp lệ.")
    response.headers["Cache-Control"] = "no-store"
