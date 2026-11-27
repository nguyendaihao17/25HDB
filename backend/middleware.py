"""
backend/middleware.py — Middleware xử lý Request-ID và Rate Limiting cho VIETBIZ GENESIS.
"""

import time
import uuid
import logging
from collections import defaultdict
from typing import Dict, List, Tuple
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response, JSONResponse

logger = logging.getLogger("vietbiz.middleware")

# Cấu hình rate limit: path -> (tối đa số request, chu kỳ giây)
RATE_LIMIT_RULES: Dict[str, Tuple[int, int]] = {
    "/api/rag/upload": (10, 60),          # 10 requests / 60s
    "/api/quotes/extract": (20, 60),      # 20 requests / 60s
    "/api/quotes/extract-image": (20, 60),# 20 requests / 60s
    "/api/chat": (30, 60),                # 30 requests / 60s (endpoint chatbox chính)
    "/api/ai/chat": (30, 60),             # 30 requests / 60s (alias tương thích)
    "/api/ai/health": (5, 60),            # 5 lần xác minh Gemini trực tiếp / 60s
}

# Bộ nhớ in-memory lưu trữ lịch sử timestamp: "path:client_ip" -> [timestamps]
_rate_limit_store: Dict[str, List[float]] = defaultdict(list)
_rate_limiting_enabled: bool = True


def set_rate_limiting_enabled(enabled: bool) -> None:
    """Bật/tắt kiểm tra rate limit (hữu ích cho testing)."""
    global _rate_limiting_enabled
    _rate_limiting_enabled = enabled


def reset_rate_limit_store() -> None:
    """Xóa sạch bộ nhớ rate limit."""
    global _rate_limit_store
    _rate_limit_store.clear()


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
    Giới hạn tần suất gọi API cho các endpoint nhạy cảm (upload, extract, chat).
    Vượt ngưỡng sẽ trả về HTTP 429 Too Many Requests kèm Retry-After.
    """

    async def dispatch(self, request: Request, call_next):
        if not _rate_limiting_enabled:
            return await call_next(request)

        path = request.url.path
        rule = RATE_LIMIT_RULES.get(path)
        verify_live = (
            request.query_params.get("verify", "").strip().lower()
            in {"1", "true", "yes", "on"}
        )
        if path == "/api/ai/health" and not verify_live:
            rule = None

        if rule:
            max_requests, window_seconds = rule
            client_ip = request.client.host if request.client else "unknown"
            key = f"{path}:{client_ip}"

            now = time.time()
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
