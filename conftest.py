"""
conftest.py — Cấu hình kiểm thử cách ly cho toàn bộ test suite.
Yêu cầu bắt buộc:
1. Mọi bài kiểm thử chạy trên cơ sở dữ liệu tạm thời (DB_PATH set trước).
2. Tuyệt đối không ghi đè hay sửa đổi cơ sở dữ liệu thực tế data/vietbiz.db.
3. Sau khi chạy toàn bộ test, số lượng bản ghi trong data/vietbiz.db không đổi.
"""

import os
import shutil
import sqlite3
import tempfile
import pytest

REAL_DB_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "data", "vietbiz.db"))


def _count_all_rows_in_db(db_file: str) -> dict:
    if not os.path.exists(db_file):
        return {}
    conn = sqlite3.connect(db_file)
    cur = conn.cursor()
    tables = [
        r[0]
        for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        if not r[0].startswith("sqlite_") and not r[0].endswith("_fts") and not "_fts_" in r[0]
    ]
    counts = {}
    for t in tables:
        counts[t] = cur.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
    conn.close()
    return counts


@pytest.fixture(scope="session", autouse=True)
def isolate_test_database():
    """Tạo DB tạm cho toàn bộ phiên kiểm thử, bảo vệ tuyệt đối data/vietbiz.db."""
    # 1. Ghi nhận số dòng của data/vietbiz.db trước khi chạy test
    initial_counts = _count_all_rows_in_db(REAL_DB_PATH)

    # 2. Tạo DB tạm
    temp_dir = tempfile.mkdtemp(prefix="vietbiz_test_")
    temp_db_path = os.path.join(temp_dir, "test_vietbiz.db")

    # Đặt biến môi trường và cấu hình
    os.environ.setdefault("TEST_MODE", "1")
    os.environ["DB_PATH"] = temp_db_path

    import backend.config as cfg
    cfg.DB_PATH = temp_db_path

    from backend.database.db_manager import db
    db.db_path = temp_db_path
    db._ensure_initialized()

    yield temp_db_path

    # 3. Kiểm tra tính toàn vẹn của data/vietbiz.db sau phiên test
    final_counts = _count_all_rows_in_db(REAL_DB_PATH)
    assert initial_counts == final_counts, (
        f"LỖI VI PHẠM BẤT BIẾN: Số dòng trong data/vietbiz.db đã bị thay đổi sau test!\n"
        f"Trước: {initial_counts}\nSau: {final_counts}"
    )

    # Dọn dẹp thư mục tạm
    try:
        shutil.rmtree(temp_dir, ignore_errors=True)
    except Exception:
        pass


@pytest.fixture(autouse=True)
def configure_test_access(monkeypatch):
    from tests.api_client import TEST_ADMIN_TOKEN

    monkeypatch.setenv("ADMIN_TOKEN", TEST_ADMIN_TOKEN)


@pytest.fixture(autouse=True)
def mock_gemini_gateway_by_default():
    """Mặc định mock gateway._client = None để không gọi Gemini thật trong pytest."""
    from backend.ai.gemini_gateway import gateway

    original_client = gateway._client
    gateway._client = None
    yield
    gateway._client = original_client

