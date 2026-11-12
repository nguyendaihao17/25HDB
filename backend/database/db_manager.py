"""
backend/database/db_manager.py — SQLite WAL Connection Manager cho VIETBIZ GENESIS.
"""

import os
import sqlite3
import logging
from contextlib import contextmanager
from typing import Optional

from backend.config import DB_PATH

logger = logging.getLogger(__name__)

_SCHEMA_SQL_PATH = os.path.join(os.path.dirname(__file__), "schema.sql")


def _ensure_dir(path: str) -> None:
    """Tạo thư mục chứa DB nếu chưa tồn tại."""
    directory = os.path.dirname(os.path.abspath(path))
    if directory:
        os.makedirs(directory, exist_ok=True)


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
        """Khởi tạo schema từ file SQL."""
        if not os.path.exists(_SCHEMA_SQL_PATH):
            logger.warning(f"Schema file not found: {_SCHEMA_SQL_PATH}")
            return

        with open(_SCHEMA_SQL_PATH, "r", encoding="utf-8") as f:
            schema_sql = f.read()

        conn = self._get_connection()
        try:
            conn.executescript(schema_sql)
            conn.commit()
        except Exception as e:
            logger.error(f"Lỗi khởi tạo DB: {e}")
        finally:
            conn.close()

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
