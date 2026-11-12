"""
backend/database/db_manager.py — SQLite WAL Connection Manager cho VIETBIZ GENESIS.
"""

import os
import json
import sqlite3
import logging
from contextlib import contextmanager
from typing import Optional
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
        """Tạo kết nối mới với WAL mode."""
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

            # Kiểm tra xem đã có dữ liệu market_chunks chưa
            cur = conn.cursor()
            count = cur.execute("SELECT COUNT(*) FROM market_chunks").fetchone()[0]
            if count == 0:
                self._seed_default_market_records(conn)
        except Exception as e:
            logger.error(f"Lỗi khởi tạo DB: {e}")
        finally:
            conn.close()

    def _seed_default_market_records(self, conn: sqlite3.Connection) -> None:
        """Nạp dữ liệu thị trường mốc chuẩn hoá."""
        seed_data = [
            (
                "MKT-001",
                "v1.0-production",
                "default",
                "DOC-MKT-01",
                "Bo_Cong_Thuong_TMDT_2025.pdf",
                1,
                "Quy mô TMĐT B2C",
                "Doanh thu TMĐT B2C Việt Nam",
                "Doanh thu TMĐT B2C Việt Nam năm 2025 đạt 31 tỷ USD (+25,5% YoY, chiếm ~11% tổng mức bán lẻ hàng hóa và doanh thu dịch vụ tiêu dùng cả nước).",
                "Doanh thu TMĐT B2C Việt Nam năm 2025 đạt 31 tỷ USD (+25,5% YoY, chiếm ~11% tổng mức bán lẻ hàng hóa và doanh thu dịch vụ tiêu dùng cả nước).",
                "Bộ Công Thương / VnBusiness",
                "https://vnbusiness.vn/doanh-thu-thuong-mai-dien-tu-lan-dau-vuot-moc-31-ty-usd.html",
                "2026-01-29",
                "Năm 2025",
                "Việt Nam",
                "actual",
                json.dumps(_generate_seed_vector(768)),
            ),
            (
                "MKT-002",
                "v1.0-production",
                "default",
                "DOC-MKT-02",
                "Flexport_MOQ_Working_Capital.pdf",
                1,
                "Ràng buộc vốn & MOQ",
                "Tác động của MOQ lên vốn lưu động",
                "Số lượng đặt hàng tối thiểu MOQ buộc các shop bán lẻ TMĐT phải giam một lượng vốn lưu động lớn vào hàng tồn kho trước khi phát sinh doanh thu thu tiền bán hàng.",
                "Số lượng đặt hàng tối thiểu MOQ buộc các shop bán lẻ TMĐT phải giam một lượng vốn lưu động lớn vào hàng tồn kho trước khi phát sinh doanh thu thu tiền bán hàng.",
                "Flexport Editorial",
                "https://www.flexport.com/blog/the-importance-of-moq-an-overview-for-ecommerce-sellers/",
                "2020-02-12",
                "2020-2026",
                "Thương mại điện tử",
                "actual",
                json.dumps(_generate_seed_vector(768)),
            ),
            (
                "MKT-003",
                "v1.0-production",
                "default",
                "DOC-MKT-03",
                "WorldBank_Vietnam_Enterprise_Survey.pdf",
                1,
                "Tiếp cận tài chính doanh nghiệp",
                "Tỷ lệ DN coi tiếp cận tài chính là trở ngại đáng kể thứ 2",
                "21% doanh nghiệp nhỏ và vừa khảo sát tại Việt Nam coi khó khăn trong tiếp cận tài chính là rào cản lớn thứ hai trong hoạt động sản xuất kinh doanh.",
                "21% doanh nghiệp nhỏ và vừa khảo sát tại Việt Nam coi khó khăn trong tiếp cận tài chính là rào cản lớn thứ hai trong hoạt động sản xuất kinh doanh.",
                "Ngân hàng Thế giới (World Bank)",
                "https://www.worldbank.org/vi/country/vietnam",
                "2023-2026",
                "2023-2026",
                "Việt Nam",
                "actual",
                json.dumps(_generate_seed_vector(768)),
            ),
            (
                "MKT-004",
                "v1.0-production",
                "default",
                "DOC-MKT-04",
                "Bao_Gia_Nam_Sai_Gon.txt",
                1,
                "Báo giá hộp bao bì carton mẫu",
                "Đơn giá hộp carton sóng E",
                "Báo giá mẫu mã SKU BOX-CARTON-01 đơn giá 65.000 VND/hộp, MOQ 1.000 hộp, thanh toán 2 đợt: đợt 1 trả 35.000.000 VND, đợt 2 trả 30.000.000 VND.",
                "Báo giá mẫu mã SKU BOX-CARTON-01 đơn giá 65.000 VND/hộp, MOQ 1.000 hộp, thanh toán 2 đợt: đợt 1 trả 35.000.000 VND, đợt 2 trả 30.000.000 VND.",
                "Xưởng Bao Bì Nam Sài Gòn",
                "local://quotes/sample_box_01.txt",
                "2026-02-01",
                "2026",
                "TP.HCM",
                "synthetic",
                json.dumps(_generate_seed_vector(768)),
            ),
        ]

        sql = """
            INSERT INTO market_chunks (
                record_id, version_id, workspace_id, document_id, filename, page_number,
                topic, metric, content, content_text, source_ref, source_url, source_date,
                period, region, data_label, embedding_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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


# Singleton instance
db = DBManager()
