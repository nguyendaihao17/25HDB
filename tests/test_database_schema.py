"""
tests/test_database_schema.py — Kiểm thử Schema SQLite, FTS5 và Telemetry/Audit Tables.
"""

import unittest
import sqlite3
import json
import os
import tempfile
from unittest.mock import patch
from backend.database.db_manager import DBManager, db


class TestDatabaseSchema(unittest.TestCase):
    def test_missing_schema_fails_initialization_and_is_not_marked_initialized(self):
        with tempfile.TemporaryDirectory(prefix="vietbiz_missing_schema_") as temp_dir:
            db_path = os.path.join(temp_dir, "missing.sqlite")
            missing_schema = os.path.join(temp_dir, "missing-schema.sql")
            manager = DBManager(db_path)

            with patch("backend.database.db_manager._SCHEMA_SQL_PATH", missing_schema):
                with self.assertRaises(FileNotFoundError):
                    manager._ensure_initialized()

            self.assertNotIn(os.path.abspath(db_path), manager._initialized_paths)

    def test_legacy_business_context_gets_cashflow_columns(self):
        with tempfile.TemporaryDirectory(prefix="vietbiz_legacy_context_") as temp_dir:
            db_path = os.path.join(temp_dir, "legacy.sqlite")
            conn = sqlite3.connect(db_path)
            conn.execute("""
                CREATE TABLE business_context (
                    workspace_id TEXT PRIMARY KEY,
                    initial_cash_vnd INTEGER NOT NULL,
                    min_reserve_vnd INTEGER NOT NULL,
                    expected_inflows_json TEXT NOT NULL DEFAULT '[]',
                    short_term_loan_rate_annual REAL NOT NULL DEFAULT 0.09,
                    platform_settlement_delay_days INTEGER NOT NULL DEFAULT 7,
                    target_retail_price_vnd INTEGER,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.commit()
            conn.close()

            manager = DBManager(db_path)
            manager._ensure_initialized()
            columns = {
                column["name"]
                for column in manager.execute("PRAGMA table_info(business_context)")
            }

            self.assertIn("fixed_costs_json", columns)
            self.assertIn("purchase_outflows_json", columns)

    def test_pragmas_wal_and_foreign_keys(self):
        """Kiểm tra chế độ WAL và Foreign Keys được kích hoạt."""
        conn = db._get_connection()
        try:
            journal_mode = conn.execute("PRAGMA journal_mode").fetchone()[0]
            foreign_keys = conn.execute("PRAGMA foreign_keys").fetchone()[0]
            self.assertEqual(journal_mode.lower(), "wal")
            self.assertEqual(foreign_keys, 1)
        finally:
            conn.close()

    def test_table_structure_market_chunks(self):
        """Kiểm tra đúng các trường của bảng market_chunks theo DDL chuẩn."""
        cols = db.execute("PRAGMA table_info(market_chunks)")
        col_names = [c["name"] for c in cols]
        expected_cols = [
            "rowid",
            "record_id",
            "version_id",
            "topic",
            "metric",
            "content_text",
            "unit",
            "period",
            "region",
            "source_ref",
            "source_url",
            "source_date",
            "data_label",
            "embedding_json",
            "created_at",
        ]
        for col in expected_cols:
            self.assertIn(col, col_names, f"Thiếu cột {col} trong market_chunks")

    def test_table_structure_extraction_telemetry(self):
        """Kiểm tra đúng các trường của bảng extraction_telemetry."""
        cols = db.execute("PRAGMA table_info(extraction_telemetry)")
        col_names = [c["name"] for c in cols]
        expected_cols = [
            "telemetry_id",
            "quote_id",
            "model_id",
            "ai_suggested_json",
            "user_confirmed_json",
            "edited_fields_count",
            "time_to_confirm_ms",
            "created_at",
        ]
        for col in expected_cols:
            self.assertIn(col, col_names, f"Thiếu cột {col} trong extraction_telemetry")

    def test_table_structure_audit_events(self):
        """Kiểm tra đúng các trường của bảng audit_events bao gồm cột seq tự tăng."""
        cols = db.execute("PRAGMA table_info(audit_events)")
        col_names = [c["name"] for c in cols]
        expected_cols = [
            "seq",
            "event_id",
            "actor",
            "action_type",
            "payload_summary",
            "created_at",
        ]
        for col in expected_cols:
            self.assertIn(col, col_names, f"Thiếu cột {col} trong audit_events")

    def test_audit_events_append_only_triggers(self):
        """Bảo vệ nhật ký kiểm toán append-only: UPDATE và DELETE bị chặn tuyệt đối bằng trigger RAISE."""
        eid = db.log_audit_event("USER", "TEST_IMMUTABILITY", "Test payload")
        conn = db._get_connection()
        try:
            # 1. Thử UPDATE -> Phải ném ngoại lệ
            with self.assertRaises(sqlite3.IntegrityError):
                conn.execute(
                    "UPDATE audit_events SET payload_summary = 'ALTERED' WHERE event_id = ?",
                    (eid,),
                )

            # 2. Thử DELETE -> Phải ném ngoại lệ
            with self.assertRaises(sqlite3.IntegrityError):
                conn.execute(
                    "DELETE FROM audit_events WHERE event_id = ?",
                    (eid,),
                )
        finally:
            conn.close()

    def test_audit_events_seq_autoincrement_and_ordering(self):
        """Kiểm tra cột seq tự tăng và kết quả get_audit_events được sắp xếp theo seq DESC."""
        eid1 = db.log_audit_event("USER", "TEST_SEQ_1", "Payload 1")
        eid2 = db.log_audit_event("USER", "TEST_SEQ_2", "Payload 2")

        events = db.get_audit_events(limit=10)
        e1 = next(e for e in events if e["event_id"] == eid1)
        e2 = next(e for e in events if e["event_id"] == eid2)
        self.assertGreater(e2["seq"], e1["seq"])

        # Thứ tự phải giảm dần theo seq
        seqs = [e["seq"] for e in events if "seq" in e and e["seq"] is not None]
        self.assertEqual(seqs, sorted(seqs, reverse=True))

    def test_fts5_triggers_insert_update_delete(self):
        """Kiểm tra FTS5 tự động đồng bộ qua trigger khi thêm, sửa, xóa market_chunks."""
        test_rec_id = "TEST-FTS-CHUNK-99"
        # 1. Thêm mới
        db.execute(
            """
            INSERT INTO market_chunks (
                record_id, version_id, topic, metric, content_text, unit, period, region,
                source_ref, source_url, source_date, data_label, embedding_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                test_rec_id, "v1.0-test", "Bao bì thử nghiệm", "Độ dày sóng giấy",
                "Chất lượng sóng E chịu lực 25kg siêu bền", "kg", "2026",
                "Hà Nội", "Bao Bì Thăng Long", "http://test.vn", "2026-03-01",
                "actual", "[]"
            ),
        )

        # Kiểm tra FTS5 tìm thấy
        res = db.execute(
            """
            SELECT c.record_id, bm25(market_chunks_fts) AS score
            FROM market_chunks_fts f
            JOIN market_chunks c ON f.rowid = c.rowid
            WHERE market_chunks_fts MATCH ? AND c.record_id = ?
            """,
            ("siêu bền", test_rec_id),
        )
        self.assertEqual(len(res), 1)
        self.assertEqual(res[0]["record_id"], test_rec_id)

        # 2. Cập nhật
        db.execute(
            "UPDATE market_chunks SET content_text = ? WHERE record_id = ?",
            ("Chất lượng sóng E chịu lực 50kg siêu cứng", test_rec_id),
        )
        res_updated = db.execute(
            """
            SELECT c.record_id
            FROM market_chunks_fts f
            JOIN market_chunks c ON f.rowid = c.rowid
            WHERE market_chunks_fts MATCH ? AND c.record_id = ?
            """,
            ("siêu cứng", test_rec_id),
        )
        self.assertEqual(len(res_updated), 1)

        # 3. Xóa
        db.execute("DELETE FROM market_chunks WHERE record_id = ?", (test_rec_id,))
        res_deleted = db.execute(
            """
            SELECT c.record_id
            FROM market_chunks_fts f
            JOIN market_chunks c ON f.rowid = c.rowid
            WHERE market_chunks_fts MATCH ? AND c.record_id = ?
            """,
            ("siêu cứng", test_rec_id),
        )
        self.assertEqual(len(res_deleted), 0)

    def test_audit_event_logging(self):
        """Kiểm tra ghi nhận sự kiện kiểm toán cho 4 tác nhân chuẩn."""
        actors = ["USER", "GEMINI_AI", "MORPHOS_ENGINE", "MCP_SERVER"]
        for actor in actors:
            eid = db.log_audit_event(
                actor=actor,
                action_type="TEST_ACTION",
                payload_summary=f"Sự kiện kiểm toán của tác nhân {actor}",
            )
            self.assertTrue(eid.startswith("EVT-"))

        events = db.get_audit_events(limit=10)
        logged_actors = {e["actor"] for e in events}
        for actor in actors:
            self.assertIn(actor, logged_actors)

    def test_extraction_telemetry_logging(self):
        """Kiểm tra ghi nhận telemetry trích xuất và con người xác nhận."""
        tid = db.log_extraction_telemetry(
            quote_id="QUOTE-TEST-001",
            model_id="gemini-2.5-flash-lite",
            ai_suggested_json=json.dumps({"quantity": 1000, "unit_price_vnd": 60000}),
            user_confirmed_json=json.dumps({"quantity": 1000, "unit_price_vnd": 65000}),
            edited_fields_count=1,
            time_to_confirm_ms=4500,
        )
        self.assertTrue(tid.startswith("TEL-"))

        records = db.get_extraction_telemetry(limit=5)
        matched = [r for r in records if r["telemetry_id"] == tid]
        self.assertEqual(len(matched), 1)
        self.assertEqual(matched[0]["edited_fields_count"], 1)
        self.assertEqual(matched[0]["time_to_confirm_ms"], 4500)


if __name__ == "__main__":
    unittest.main(verbosity=2)
