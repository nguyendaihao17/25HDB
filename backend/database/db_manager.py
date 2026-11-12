"""
backend/database/db_manager.py — SQLite WAL Connection Manager cho VIETBIZ GENESIS.
"""

import os
import json
import sqlite3
import logging
import uuid
from contextlib import contextmanager
from typing import Optional, List, Dict, Any
import numpy as np

from backend.config import DB_PATH

logger = logging.getLogger(__name__)

_SCHEMA_SQL_PATH = os.path.join(os.path.dirname(__file__), "schema.sql")


def _ensure_dir(path: str) -> None:
    """Tạo thư mục chứa DB nếu chưa tồn tại."""
    directory = os.path.dirname(os.path.abspath(path))
    if directory:
        os.makedirs(directory, exist_ok=True)


def _generate_seed_vector(dim: int = 768) -> list:
    """Sinh vector giả lập 768 chiều chuẩn hóa L2 cho dữ liệu seed ban đầu."""
    vec = np.random.uniform(-0.1, 0.1, dim).astype(np.float32)
    norm = np.linalg.norm(vec)
    if norm > 0:
        vec = vec / norm
    return vec.tolist()


class DBManager:
    """Quản lý kết nối SQLite với WAL mode."""

    def __init__(self, db_path: Optional[str] = None):
        self.db_path = db_path or DB_PATH
        _ensure_dir(self.db_path)
        self._init_db()

    def _get_connection(self) -> sqlite3.Connection:
        """Tạo kết nối mới với WAL mode và foreign keys."""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA foreign_keys=ON")
        return conn

    def _init_db(self) -> None:
        """Khởi tạo schema từ file SQL và nạp dữ liệu thị trường mốc nếu bảng rỗng."""
        if not os.path.exists(_SCHEMA_SQL_PATH):
            logger.warning(f"Schema file not found: {_SCHEMA_SQL_PATH}")
            return

        with open(_SCHEMA_SQL_PATH, "r", encoding="utf-8") as f:
            schema_sql = f.read()

        conn = self._get_connection()
        try:
            conn.executescript(schema_sql)
            conn.commit()

            # Chạy migration bổ sung cột cho database cũ nếu cần
            self._migrate_db(conn)

            # Kiểm tra xem đã có dữ liệu market_chunks chưa
            cur = conn.cursor()
            count = cur.execute("SELECT COUNT(*) FROM market_chunks").fetchone()[0]
            if count == 0:
                self._seed_default_market_records(conn)
        except Exception as e:
            logger.error(f"Lỗi khởi tạo DB: {e}")
        finally:
            conn.close()

    def _migrate_db(self, conn: sqlite3.Connection) -> None:
        """Thực hiện migration an toàn cho cơ sở dữ liệu cũ."""
        cur = conn.cursor()
        cols = [c["name"] for c in cur.execute("PRAGMA table_info(market_chunks)").fetchall()]
        if "workspace_id" not in cols:
            cur.execute("ALTER TABLE market_chunks ADD COLUMN workspace_id TEXT DEFAULT 'default'")
        if "provenance" not in cols:
            cur.execute("ALTER TABLE market_chunks ADD COLUMN provenance TEXT DEFAULT 'user_upload'")
        if "page_number" not in cols:
            cur.execute("ALTER TABLE market_chunks ADD COLUMN page_number INTEGER DEFAULT 1")
        if "embedding_model" not in cols:
            cur.execute("ALTER TABLE market_chunks ADD COLUMN embedding_model TEXT")
        if "security_flags" not in cols:
            cur.execute("ALTER TABLE market_chunks ADD COLUMN security_flags TEXT")
        
        # Cập nhật các bản ghi seed mặc định
        cur.execute("UPDATE market_chunks SET workspace_id = 'global', provenance = 'seed' WHERE record_id LIKE 'MKT-%'")
        conn.commit()

    def _seed_default_market_records(self, conn: sqlite3.Connection) -> None:
        """Nạp dữ liệu thị trường mốc chuẩn hoá theo đúng DDL schema (vector đặt NULL)."""
        seed_data = [
            (
                "MKT-001",
                "v1.0-production",
                "global",
                "Quy mô TMĐT B2C",
                "Doanh thu TMĐT B2C Việt Nam",
                "Doanh thu TMĐT B2C Việt Nam năm 2025 đạt 31 tỷ USD (+25,5% YoY, chiếm ~11% tổng mức bán lẻ hàng hóa và doanh thu dịch vụ tiêu dùng cả nước).",
                "tỷ USD",
                "Năm 2025",
                "Việt Nam",
                "Bộ Công Thương / VnBusiness",
                "https://vnbusiness.vn/doanh-thu-thuong-mai-dien-tu-lan-dau-vuot-moc-31-ty-usd.html",
                "2026-01-29",
                "actual",
                "seed",
                1,
                None,
                None,
                None,
            ),
            (
                "MKT-002",
                "v1.0-production",
                "global",
                "Ràng buộc vốn & MOQ",
                "Tác động của MOQ lên vốn lưu động",
                "Số lượng đặt hàng tối thiểu MOQ buộc các shop bán lẻ TMĐT phải giam một lượng vốn lưu động lớn vào hàng tồn kho trước khi phát sinh doanh thu thu tiền bán hàng.",
                "tỷ lệ",
                "2020-2026",
                "Thương mại điện tử",
                "Flexport Editorial",
                "https://www.flexport.com/blog/the-importance-of-moq-an-overview-for-ecommerce-sellers/",
                "2020-02-12",
                "actual",
                "seed",
                1,
                None,
                None,
                None,
            ),
            (
                "MKT-003",
                "v1.0-production",
                "global",
                "Tiếp cận tài chính doanh nghiệp",
                "Tỷ lệ DN coi tiếp cận tài chính là trở ngại đáng kể thứ 2",
                "21% doanh nghiệp nhỏ và vừa khảo sát tại Việt Nam coi khó khăn trong tiếp cận tài chính là rào cản lớn thứ hai trong hoạt động sản xuất kinh doanh.",
                "%",
                "2023-2026",
                "Việt Nam",
                "Ngân hàng Thế giới (World Bank)",
                "https://www.worldbank.org/vi/country/vietnam",
                "2023-2026",
                "actual",
                "seed",
                1,
                None,
                None,
                None,
            ),
            (
                "MKT-004",
                "v1.0-production",
                "global",
                "Báo giá hộp bao bì carton mẫu",
                "Đơn giá hộp carton sóng E",
                "Báo giá mẫu mã SKU BOX-CARTON-01 đơn giá 65.000 VND/hộp, MOQ 1.000 hộp, thanh toán 2 đợt: đợt 1 trả 35.000.000 VND, đợt 2 trả 30.000.000 VND.",
                "VND/hộp",
                "2026",
                "TP.HCM",
                "Xưởng Bao Bì Nam Sài Gòn",
                "local://quotes/sample_box_01.txt",
                "2026-02-01",
                "synthetic",
                "seed",
                1,
                None,
                None,
                None,
            ),
        ]

        sql = """
            INSERT INTO market_chunks (
                record_id, version_id, workspace_id, topic, metric, content_text, unit,
                period, region, source_ref, source_url, source_date,
                data_label, provenance, page_number, embedding_model, security_flags, embedding_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """
        cur = conn.cursor()
        cur.executemany(sql, seed_data)
        conn.commit()

    @contextmanager
    def transaction(self):
        """Context manager cho transaction."""
        conn = self._get_connection()
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def execute(self, sql: str, params: tuple = ()) -> list:
        """Thực thi SQL query và trả về kết quả."""
        conn = self._get_connection()
        try:
            cur = conn.execute(sql, params)
            rows = cur.fetchall()
            conn.commit()
            return [dict(r) for r in rows]
        finally:
            conn.close()

    def execute_insert(self, sql: str, params: tuple = ()) -> int:
        """Thực thi INSERT và trả về lastrowid."""
        conn = self._get_connection()
        try:
            cur = conn.execute(sql, params)
            conn.commit()
            return cur.lastrowid
        finally:
            conn.close()

    def executemany(self, sql: str, params_list: list) -> None:
        """Thực thi batch INSERT."""
        conn = self._get_connection()
        try:
            conn.executemany(sql, params_list)
            conn.commit()
        finally:
            conn.close()

    # ------------------------------------------------------------------------
    # QUẢN LÝ KIỂM TOÁN (AUDIT_EVENTS) & TELEMETRY (EXTRACTION_TELEMETRY)
    # ------------------------------------------------------------------------

    def log_audit_event(
        self,
        actor: str,
        action_type: str,
        payload_summary: str,
        event_id: Optional[str] = None,
    ) -> str:
        """Ghi nhật ký sự kiện kiểm toán bất biến vào bảng audit_events."""
        eid = event_id or f"EVT-{uuid.uuid4().hex[:12].upper()}"
        sql = """
            INSERT INTO audit_events (event_id, actor, action_type, payload_summary)
            VALUES (?, ?, ?, ?)
        """
        conn = self._get_connection()
        try:
            conn.execute(sql, (eid, actor, action_type, payload_summary))
            conn.commit()
            return eid
        finally:
            conn.close()

    def get_audit_events(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Lấy danh sách sự kiện kiểm toán gần nhất."""
        sql = """
            SELECT event_id, actor, action_type, payload_summary, created_at
            FROM audit_events
            ORDER BY created_at DESC
            LIMIT ?
        """
        return self.execute(sql, (limit,))

    def log_extraction_telemetry(
        self,
        quote_id: str,
        model_id: str,
        ai_suggested_json: str,
        user_confirmed_json: str,
        edited_fields_count: int,
        time_to_confirm_ms: int,
        telemetry_id: Optional[str] = None,
    ) -> str:
        """Ghi nhận telemetry quá trình trích xuất và con người xác nhận vào extraction_telemetry."""
        tid = telemetry_id or f"TEL-{uuid.uuid4().hex[:12].upper()}"
        sql = """
            INSERT INTO extraction_telemetry
            (telemetry_id, quote_id, model_id, ai_suggested_json, user_confirmed_json,
             edited_fields_count, time_to_confirm_ms)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """
        conn = self._get_connection()
        try:
            conn.execute(sql, (
                tid, quote_id, model_id, ai_suggested_json, user_confirmed_json,
                edited_fields_count, time_to_confirm_ms
            ))
            conn.commit()
            return tid
        finally:
            conn.close()

    def get_extraction_telemetry(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Lấy danh sách telemetry trích xuất gần nhất."""
        sql = """
            SELECT telemetry_id, quote_id, model_id, ai_suggested_json,
                   user_confirmed_json, edited_fields_count, time_to_confirm_ms, created_at
            FROM extraction_telemetry
            ORDER BY created_at DESC
            LIMIT ?
        """
        return self.execute(sql, (limit,))

    # ------------------------------------------------------------------------
    # SNAPSHOT BÁO GIÁ ĐÃ XÁC NHẬN (CONFIRMED_QUOTES)
    # ------------------------------------------------------------------------

    def save_confirmed_quote(self, quote_id: str, content_hash: str, confirmed_payload_json: str) -> None:
        """Lưu snapshot báo giá đã được con người xác nhận vào confirmed_quotes."""
        sql = """
            INSERT INTO confirmed_quotes (quote_id, content_hash, confirmed_payload_json)
            VALUES (?, ?, ?)
            ON CONFLICT(quote_id) DO UPDATE SET
                content_hash = excluded.content_hash,
                confirmed_payload_json = excluded.confirmed_payload_json,
                confirmed_at = CURRENT_TIMESTAMP
        """
        conn = self._get_connection()
        try:
            conn.execute(sql, (quote_id, content_hash, confirmed_payload_json))
            conn.commit()
        finally:
            conn.close()

    def get_confirmed_quote(self, quote_id: str) -> Optional[Dict[str, Any]]:
        """Lấy snapshot báo giá đã xác nhận theo quote_id."""
        sql = "SELECT quote_id, content_hash, confirmed_payload_json, confirmed_at FROM confirmed_quotes WHERE quote_id = ?"
        rows = self.execute(sql, (quote_id,))
        return rows[0] if rows else None


# Singleton instance
db = DBManager()
