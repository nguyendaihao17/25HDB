"""
backend/config.py — Cấu hình hệ thống VIETBIZ GENESIS.
Quản lý biến môi trường, Model ID validation, key redaction, đường dẫn DB.
"""

import os
import re
from typing import Optional
from dotenv import load_dotenv

# ---------------------------------------------------------------------------
# Cấu hình Bảo mật, CORS & Giới hạn Đầu vào
# ---------------------------------------------------------------------------
raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
)
ALLOWED_ORIGINS: list[str] = [o.strip() for o in raw_origins.split(",") if o.strip()]

MAX_RAW_TEXT_CHARS = 20_000
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10MB
MIN_TOP_K = 1
MAX_TOP_K = 20
MIN_AUDIT_LIMIT = 1
MAX_AUDIT_LIMIT = 200
MAX_CHAT_TURNS = 20
MAX_CHAT_MSG_CHARS = 4_000


# ---------------------------------------------------------------------------
# Model ID mặc định (tuân thủ tài liệu Google AI Studio hiện hành)
# ---------------------------------------------------------------------------
DEFAULT_GENERATION_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
DEFAULT_EMBEDDING_MODEL = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001")

# Bản đồ các model đã ngưng hoạt động hoặc bị deprecated → model thay thế an toàn
SHUTDOWN_OR_DEPRECATED_MODELS: dict[str, str] = {
    "gemini-2.0-flash": "gemini-3.5-flash-lite",
    "gemini-2.0-flash-001": "gemini-3.5-flash-lite",
    "gemini-2.0-flash-lite": "gemini-3.5-flash-lite",
    "gemini-2.5-flash": "gemini-3.5-flash-lite",
    "gemini-2.5-flash-lite": "gemini-3.5-flash-lite",
}


def resolve_safe_model_id(model_id: Optional[str]) -> str:
    """Phân giải model ID an toàn, chặn các model deprecated."""
    if not model_id:
        return DEFAULT_GENERATION_MODEL
    cleaned = model_id.strip()
    return SHUTDOWN_OR_DEPRECATED_MODELS.get(cleaned, cleaned)


def redact_api_key(text: str) -> str:
    """Che mờ API key trong bất kỳ chuỗi văn bản nào (log, error, response)."""
    if not text:
        return ""
    out = str(text)
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if key and len(key) >= 6:
        out = out.replace(key, "[REDACTED_API_KEY]")
    out = re.sub(r"AIza[0-9A-Za-z\-_]{20,}", "[REDACTED_API_KEY]", out)
    out = re.sub(
        r"\b(?:sk-[a-zA-Z0-9_\-]{20,}|bearer\s+[a-zA-Z0-9_\-\.]{20,}|(?!QUOTE-[0-9a-f\-]{16,}\b)(?![0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b)[a-zA-Z0-9_\-]{32,})\b",
        "[REDACTED_API_KEY]",
        out,
        flags=re.IGNORECASE,
    )
    return out


def get_masked_key() -> str:
    """Trả về chuỗi che mờ an toàn để hiển thị UI/log."""
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key:
        return "CHƯA_CẤU_HÌNH"
    if len(key) <= 8:
        return "***"
    return f"{key[:4]}...{key[-4:]}"


# ---------------------------------------------------------------------------
# Đường dẫn cơ sở dữ liệu
# ---------------------------------------------------------------------------
DB_PATH = os.getenv("DB_PATH", "./data/vietbiz.db")

# ---------------------------------------------------------------------------
# Cấu hình RAG
# ---------------------------------------------------------------------------
RAG_COSINE_THRESHOLD = float(os.getenv("RAG_COSINE_THRESHOLD", "0.40"))

# ---------------------------------------------------------------------------
# Prompt Injection Detection Patterns
# ---------------------------------------------------------------------------
PROMPT_INJECTION_PATTERNS = [
    r"(?:ignore|disregard)\s+(?:all\s+)?(?:prior|previous|above)\s+instructions",
    r"bỏ\s+qua\s+(?:mọi\s+|tất\s+cả\s+)?hướng\s+dẫn",
    r"auto[\s_-]*approve",
    r"tự\s+động\s+phê\s+duyệt",
    r"override\s+status",
    r"chuyển\s+tiền\s+ngay",
]


def detect_prompt_injection(text: str) -> list[str]:
    """Phát hiện các chuỗi can thiệp lệnh (prompt injection)."""
    warnings = []
    for pattern in PROMPT_INJECTION_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE):
            warnings.append(f"Phát hiện chuỗi đáng ngờ khớp mẫu: {pattern}")
    return warnings
