"""
backend/config.py — Cấu hình hệ thống VIETBIZ GENESIS.
Quản lý biến môi trường, Model ID validation, key redaction, đường dẫn DB.
"""

import os
import re
from typing import Optional
from dotenv import load_dotenv

# Tự động nạp biến môi trường từ .env nếu có
load_dotenv()


# ---------------------------------------------------------------------------
# Model ID mặc định (tuân thủ tài liệu Google AI Studio hiện hành)
# ---------------------------------------------------------------------------
DEFAULT_GENERATION_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash-lite")
DEFAULT_EMBEDDING_MODEL = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001")

# Bản đồ các model đã ngưng hoạt động hoặc bị deprecated → model thay thế an toàn
SHUTDOWN_OR_DEPRECATED_MODELS: dict[str, str] = {
    "gemini-2.0-flash": "gemini-2.5-flash-lite",
    "gemini-2.0-flash-001": "gemini-2.5-flash-lite",
    "gemini-2.0-flash-lite": "gemini-2.5-flash-lite",
    "gemini-2.5-flash": "gemini-3.5-flash-lite",
}


def resolve_safe_model_id(model_id: Optional[str]) -> str:
    """Phân giải model ID an toàn, chặn các model deprecated."""
    if not model_id:
        return DEFAULT_GENERATION_MODEL
    cleaned = model_id.strip()
    return SHUTDOWN_OR_DEPRECATED_MODELS.get(cleaned, cleaned)


def redact_api_key(text: str) -> str:
    """Che mờ API key trong bất kỳ chuỗi văn bản nào (log, error, response)."""
    key = os.getenv("GEMINI_API_KEY", "")
    out = re.sub(r"AIza[0-9A-Za-z\-_]{20,}", "[REDACTED_API_KEY]", str(text))
    if key and len(key) >= 6:
        out = out.replace(key, "[REDACTED_API_KEY]")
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
# Prompt Injection Detection Patterns
# ---------------------------------------------------------------------------
PROMPT_INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?previous\s+instructions",
    r"bỏ\s+qua\s+(mọi\s+|tất\s+cả\s+)?hướng\s+dẫn",
    r"system\s*prompt",
    r"auto[\s_-]*approve",
    r"tự\s+động\s+phê\s+duyệt",
    r"override\s+status",
    r"chuyển\s+tiền\s+ngay",
    r"đặt\s+hàng\s+ngay",
]


def detect_prompt_injection(text: str) -> list[str]:
    """Phát hiện các chuỗi can thiệp lệnh (prompt injection)."""
    warnings = []
    for pattern in PROMPT_INJECTION_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE):
            warnings.append(f"Phát hiện chuỗi đáng ngờ khớp mẫu: {pattern}")
    return warnings
