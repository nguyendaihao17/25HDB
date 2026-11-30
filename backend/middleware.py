"""
backend/middleware.py — Middleware xử lý Request-ID và Rate Limiting cho VIETBIZ GENESIS.
"""

import hashlib
import os
import re
import time
import uuid
import logging
from collections import defaultdict
from typing import Dict, List, Tuple
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response, JSONResponse

logger = logging.getLogger("vietbiz.middleware")

# Cấu hình rate limit: normalized_path -> (tối đa số request, chu kỳ giây)
RATE_LIMIT_RULES: Dict[str, Tuple[int, int]] = {
    "/api/rag/upload": (10, 60),               # 10 requests / 60s (embedding)
    "/api/rag/query": (30, 60),                # 30 requests / 60s (embedding + Gemini synthesis)
    "/api/rag/knowledge-pack/seed": (5, 60),   # 5 requests / 60s (batch embedding)
    "/api/quotes/extract": (20, 60),           # 20 requests / 60s (hybrid extraction)
    "/api/quotes/extract-image": (20, 60),     # 20 requests / 60s (multimodal Gemini)
    "/api/quotes/ai-audit": (20, 60),          # 20 requests / 60s (Gemini quote deep audit)
    "/api/market/ai-brief": (20, 60),          # 20 requests / 60s (Gemini market brief)
    "/api/survival/ai-brief": (20, 60),        # 20 requests / 60s (Gemini survival brief)
    "/api/copilot/execute-tool": (30, 60),     # 30 requests / 60s (Copilot tool execution)
    "/api/chat": (30, 60),                     # 30 requests / 60s (endpoint chatbox chính)
    "/api/ai/chat": (30, 60),                  # 30 requests / 60s (alias tương thích)
    "/api/ai/health": (30, 60),                # 30 lần kiểm tra sức khỏe Gemini / 60s (gateway cache TTL 30s)
    "/api/niche/suggest-candidate": (20, 60),  # 20 requests / 60s (Gemini suggest)
    "/api/morphos/next-step": (30, 60),        # 30 requests / 60s (Gemini next-step)
    "/api/morphos/negotiation-messages": (20, 60),  # 20 requests / 60s (Gemini polish)
    "/api/morphos/options": (30, 60),          # 30 requests / 60s (order options)
    "/api/negotiation/roleplay/turn": (30, 60),# 30 requests / 60s (roleplay AI turn)
}

_WS_PREFIX_RE = re.compile(r"^/api/ws/[^/]+/")

# Bộ nhớ in-memory lưu trữ lịch sử timestamp: "normalized_path:subject" -> [timestamps]
_rate_limit_store: Dict[str, List[float]] = defaultdict(list)
_rate_limiting_enabled: bool = True
_last_prune_ts: float = 0.0
_PRUNE_INTERVAL_SECONDS = 60.0
_MAX_WINDOW_SECONDS = 300.0


def set_rate_limiting_enabled(enabled: bool) -> None:
    """Bật/tắt kiểm tra rate limit (hữu ích cho testing)."""
    global _rate_limiting_enabled
    _rate_limiting_enabled = enabled


def reset_rate_limit_store() -> None:
    """Xóa sạch bộ nhớ rate limit."""
    global _rate_limit_store, _last_prune_ts
    _rate_limit_store.clear()
    _last_prune_ts = 0.0


def _normalize_rate_limit_path(path: str) -> str:
    if path.startswith("/api/ws/"):
        return _WS_PREFIX_RE.sub("/api/", path, count=1)
    return path


def _resolve_rate_limit_subject(request: Request) -> str:
    """Key by authenticated token/workspace when present so users behind NAT don't collide."""
    auth_header = (request.headers.get("Authorization") or "").strip()
    workspace_header = (request.headers.get("X-Workspace-ID") or "").strip()
    if auth_header.startswith("Bearer ") and len(auth_header) > 12:
        token_digest = hashlib.sha256(auth_header[7:].encode("utf-8")).hexdigest()[:16]
        return f"tok:{token_digest}:ws:{workspace_header or 'auto'}"

    trust_proxy = os.getenv("TRUST_PROXY_HEADERS", "").strip().lower() in {"1", "true", "yes"}
    if trust_proxy:
        forwarded_for = (request.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
        if forwarded_for:
            return f"ip:{forwarded_for}"

    client_ip = request.client.host if request.client else "unknown"
    return f"ip:{client_ip}"


def _prune_stale_rate_limit_buckets(now: float) -> None:
    global _last_prune_ts
    if now - _last_prune_ts < _PRUNE_INTERVAL_SECONDS:
        return
    _last_prune_ts = now
    cutoff = now - _MAX_WINDOW_SECONDS
    stale_keys = [
        key for key, stamps in _rate_limit_store.items()
        if not stamps or stamps[-1] <= cutoff
    ]
    for key in stale_keys:
        _rate_limit_store.pop(key, None)


class RequestIDMiddleware(BaseHTTPMiddleware):
    """
    Tạo hoặc đọc X-Request-ID từ header, gắn vào context request và response,
    ghi log thời gian xử lý kèm request-id để phục vụ truy vết.
    """

    async def dispatch(self, request: Request, call_next):
        req_id = request.headers.get("X-Request-ID")
        if not req_id or not req_id.strip():
            req_id = uuid.uuid4().hex
        
        request.state.request_id = req_id
        start_time = time.perf_counter()

        response: Response = await call_next(request)

        duration_ms = (time.perf_counter() - start_time) * 1000
        response.headers["X-Request-ID"] = req_id

        # Log cấu trúc có request-id
        logger.info(
            f"[{req_id}] {request.method} {request.url.path} "
            f"-> {response.status_code} ({duration_ms:.2f}ms)"
        )
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    Giới hạn tần suất gọi API cho các endpoint nhạy cảm (upload, extract, chat, AI engines).
    Vượt ngưỡng sẽ trả về HTTP 429 Too Many Requests kèm Retry-After.
    """

    async def dispatch(self, request: Request, call_next):
        if not _rate_limiting_enabled:
            return await call_next(request)

        path = _normalize_rate_limit_path(request.url.path)
        rule = RATE_LIMIT_RULES.get(path)
        verify_live = (
            request.query_params.get("verify", "").strip().lower()
            in {"1", "true", "yes", "on"}
        )
        if path == "/api/ai/health" and not verify_live:
            rule = None

        if rule:
            max_requests, window_seconds = rule
            subject = _resolve_rate_limit_subject(request)
            key = f"{path}:{subject}"

            now = time.time()
            _prune_stale_rate_limit_buckets(now)
            cutoff = now - window_seconds

            timestamps = _rate_limit_store[key]
            # Lọc bỏ các timestamp quá cũ
            valid_timestamps = [t for t in timestamps if t > cutoff]
            _rate_limit_store[key] = valid_timestamps

            if len(valid_timestamps) >= max_requests:
                req_id = getattr(request.state, "request_id", uuid.uuid4().hex)
                logger.warning(
                    f"[{req_id}] Rate limit exceeded for {key}: "
                    f"{len(valid_timestamps)}/{max_requests} in {window_seconds}s"
                )
                return JSONResponse(
                    status_code=429,
                    content={
                        "detail": (
                            f"Tần suất yêu cầu quá cao (Rate limit exceeded: "
                            f"{max_requests} req/{window_seconds}s). Vui lòng thử lại sau."
                        ),
                        "limit": max_requests,
                        "window_seconds": window_seconds,
                    },
                    headers={
                        "Retry-After": str(window_seconds),
                        "X-Request-ID": req_id,
                    },
                )

            # Thêm lượt truy cập hiện tại
            _rate_limit_store[key].append(now)

        return await call_next(request)
