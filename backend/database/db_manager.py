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
from backend.ai.schemas import StandardQuoteRecord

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
    """Quản lý kết nối SQLite với WAL mode và khởi tạo lười (lazy initialization)."""

    def __init__(self, db_path: Optional[str] = None):
        self._db_path = db_path
        self._initialized_paths: set = set()

    @property
    def db_path(self) -> str:
        if self._db_path:
            return self._db_path
        from backend.config import DB_PATH
        return os.getenv("DB_PATH", DB_PATH)

    @db_path.setter
    def db_path(self, val: str) -> None:
        self._db_path = val

    def _ensure_initialized(self) -> None:
        """Đảm bảo database tại db_path hiện tại đã được khởi tạo schema và seed."""
        cur_path = os.path.abspath(self.db_path)
        if cur_path not in self._initialized_paths:
            _ensure_dir(cur_path)
            self._init_db()
            self._initialized_paths.add(cur_path)

    def _get_raw_connection(self) -> sqlite3.Connection:
        """Tạo kết nối mới trực tiếp tới db_path mà không kích hoạt init đệ quy."""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA foreign_keys=ON")
        return conn

    def _get_connection(self) -> sqlite3.Connection:
        """Tạo kết nối mới sau khi đảm bảo DB đã được khởi tạo."""
        self._ensure_initialized()
        return self._get_raw_connection()

    def _init_db(self) -> None:
        """Khởi tạo schema từ file SQL và nạp dữ liệu thị trường mốc nếu bảng rỗng."""
        if not os.path.exists(_SCHEMA_SQL_PATH):
            logger.warning(f"Schema file not found: {_SCHEMA_SQL_PATH}")
            return

        with open(_SCHEMA_SQL_PATH, "r", encoding="utf-8") as f:
            schema_sql = f.read()

        conn = self._get_raw_connection()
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
        quote_cols = [c["name"] for c in cur.execute("PRAGMA table_info(confirmed_quotes)").fetchall()]
        if "workspace_id" not in quote_cols:
            cur.execute("ALTER TABLE confirmed_quotes ADD COLUMN workspace_id TEXT NOT NULL DEFAULT 'default'")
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

        # Migration bảng audit_events bổ sung seq tự tăng và triggers append-only
        audit_cols = [c["name"] for c in cur.execute("PRAGMA table_info(audit_events)").fetchall()]
        if "seq" not in audit_cols:
            cur.executescript("""
                CREATE TABLE IF NOT EXISTS audit_events_new (
                    seq INTEGER PRIMARY KEY AUTOINCREMENT,
                    event_id TEXT UNIQUE NOT NULL,
                    actor TEXT NOT NULL,
                    action_type TEXT NOT NULL,
                    payload_summary TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
                INSERT OR IGNORE INTO audit_events_new (event_id, actor, action_type, payload_summary, created_at)
                SELECT event_id, actor, action_type, payload_summary, created_at FROM audit_events;
                DROP TABLE audit_events;
                ALTER TABLE audit_events_new RENAME TO audit_events;
            """)

        cur.executescript("""
            CREATE TRIGGER IF NOT EXISTS audit_events_no_update
            BEFORE UPDATE ON audit_events
            BEGIN
                SELECT RAISE(ABORT, 'Audit log is append-only: UPDATE is strictly prohibited');
            END;

            CREATE TRIGGER IF NOT EXISTS audit_events_no_delete
            BEFORE DELETE ON audit_events
            BEGIN
                SELECT RAISE(ABORT, 'Audit log is append-only: DELETE is strictly prohibited');
            END;
        """)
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
        """Lấy danh sách sự kiện kiểm toán sắp xếp theo seq tự tăng giảm dần."""
        sql = """
            SELECT seq, event_id, actor, action_type, payload_summary, created_at
            FROM audit_events
            ORDER BY seq DESC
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

    def save_confirmed_quote(
        self, quote_id: str, content_hash: str, confirmed_payload_json: str, workspace_id: str = "default",
    ) -> bool:
        """Lưu snapshot báo giá đã được con người xác nhận vào confirmed_quotes."""
        sql = """
            INSERT INTO confirmed_quotes (quote_id, content_hash, confirmed_payload_json, workspace_id)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(quote_id) DO UPDATE SET
                content_hash = excluded.content_hash,
                confirmed_payload_json = excluded.confirmed_payload_json,
                confirmed_at = CURRENT_TIMESTAMP
            WHERE confirmed_quotes.workspace_id = excluded.workspace_id
        """
        conn = self._get_connection()
        try:
            cursor = conn.execute(sql, (quote_id, content_hash, confirmed_payload_json, workspace_id))
            conn.commit()
            return cursor.rowcount == 1
        finally:
            conn.close()

    def get_confirmed_quote(self, quote_id: str, workspace_id: str = "default") -> Optional[Dict[str, Any]]:
        """Lấy snapshot báo giá đã xác nhận theo quote_id."""
        sql = "SELECT quote_id, content_hash, confirmed_payload_json, confirmed_at FROM confirmed_quotes WHERE quote_id = ? AND workspace_id = ?"
        rows = self.execute(sql, (quote_id, workspace_id))
        return rows[0] if rows else None

    def list_confirmed_quotes(self, workspace_id: str = "default") -> List[Dict[str, Any]]:
        """Lấy danh sách các báo giá đã xác nhận trong workspace."""
        sql = """
            SELECT quote_id, content_hash, confirmed_payload_json, confirmed_at
            FROM confirmed_quotes
            WHERE workspace_id = ?
            ORDER BY confirmed_at DESC
        """
        return self.execute(sql, (workspace_id,))

    # ------------------------------------------------------------------------
    # BỐI CẢNH DOANH NGHIỆP (BUSINESS_CONTEXT)
    # ------------------------------------------------------------------------

    def get_business_context(self, workspace_id: str = "default") -> Optional[Dict[str, Any]]:
        """Lấy thông tin bối cảnh doanh nghiệp theo workspace_id."""
        sql = """
            SELECT workspace_id, initial_cash_vnd, min_reserve_vnd,
                   expected_inflows_json, short_term_loan_rate_annual,
                   platform_settlement_delay_days, target_retail_price_vnd,
                   updated_at
            FROM business_context
            WHERE workspace_id = ?
        """
        rows = self.execute(sql, (workspace_id,))
        if not rows:
            return None
        row = rows[0]
        try:
            inflows = json.loads(row.get("expected_inflows_json", "[]"))
        except Exception:
            inflows = []
        return {
            "workspace_id": row["workspace_id"],
            "initial_cash_vnd": row["initial_cash_vnd"],
            "min_reserve_vnd": row["min_reserve_vnd"],
            "expected_inflows": inflows,
            "short_term_loan_rate_annual": row["short_term_loan_rate_annual"],
            "platform_settlement_delay_days": row["platform_settlement_delay_days"],
            "target_retail_price_vnd": row["target_retail_price_vnd"],
            "updated_at": row["updated_at"],
        }

    def save_business_context(self, workspace_id: str, context: Dict[str, Any]) -> Dict[str, Any]:
        """Lưu hoặc cập nhật bối cảnh doanh nghiệp cho workspace (upsert)."""
        sql = """
            INSERT INTO business_context (
                workspace_id, initial_cash_vnd, min_reserve_vnd,
                expected_inflows_json, short_term_loan_rate_annual,
                platform_settlement_delay_days, target_retail_price_vnd,
                updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(workspace_id) DO UPDATE SET
                initial_cash_vnd = excluded.initial_cash_vnd,
                min_reserve_vnd = excluded.min_reserve_vnd,
                expected_inflows_json = excluded.expected_inflows_json,
                short_term_loan_rate_annual = excluded.short_term_loan_rate_annual,
                platform_settlement_delay_days = excluded.platform_settlement_delay_days,
                target_retail_price_vnd = excluded.target_retail_price_vnd,
                updated_at = CURRENT_TIMESTAMP
        """
        inflows_json = json.dumps(context.get("expected_inflows", []), ensure_ascii=False)
        conn = self._get_connection()
        try:
            conn.execute(sql, (
                workspace_id,
                int(context["initial_cash_vnd"]),
                int(context["min_reserve_vnd"]),
                inflows_json,
                float(context.get("short_term_loan_rate_annual", 0.09)),
                int(context.get("platform_settlement_delay_days", 7)),
                context.get("target_retail_price_vnd"),
            ))
            conn.commit()
        finally:
            conn.close()

        updated = self.get_business_context(workspace_id)
        if not updated:
            raise RuntimeError("Lỗi khi lưu bối cảnh doanh nghiệp vào CSDL.")
        return updated


# Singleton instance
db = DBManager()


def get_confirmed_quote(quote_id: str, workspace_id: str = "default") -> Optional[StandardQuoteRecord]:
    """
    Một hàm duy nhất đọc báo giá đã xác nhận từ bản lưu server (Single Source of Truth).
    Trả về StandardQuoteRecord hoặc None nếu không tồn tại / không hợp lệ.
    """
    if not quote_id or not str(quote_id).strip():
        return None
    row = db.get_confirmed_quote(quote_id, workspace_id)
    if row:
        try:
            data = json.loads(row.get("confirmed_payload_json", "{}"))
            data["quote_id"] = row.get("quote_id", quote_id)
            return StandardQuoteRecord(**data)
        except Exception as exc:
            logger.error("Lỗi parse StandardQuoteRecord cho '%s': %s", quote_id, exc)
            return None
    if str(quote_id).startswith("SAMPLE-"):
        try:
            from backend.main import SAMPLE_QUOTES
            for s in SAMPLE_QUOTES:
                if s.get("quote_id") == quote_id:
                    return StandardQuoteRecord(**s)
        except Exception:
            pass
    return None
