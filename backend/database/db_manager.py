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
            message = f"Schema file not found: {_SCHEMA_SQL_PATH}"
            logger.error(message)
            raise FileNotFoundError(message)

        conn = None
        try:
            with open(_SCHEMA_SQL_PATH, "r", encoding="utf-8") as f:
                schema_sql = f.read()
            conn = self._get_raw_connection()
            conn.executescript(schema_sql)
            conn.commit()

            # Chạy migration bổ sung cột cho database cũ nếu cần
            self._migrate_db(conn)

            # Kiểm tra xem đã có dữ liệu market_chunks chưa
            cur = conn.cursor()
            count = cur.execute("SELECT COUNT(*) FROM market_chunks").fetchone()[0]
            if count == 0:
                self._seed_default_market_records(conn)
        except Exception:
            logger.exception("Lỗi khởi tạo DB tại %s", self.db_path)
            raise
        finally:
            if conn is not None:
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

        business_context_cols = [
            c["name"] for c in cur.execute("PRAGMA table_info(business_context)").fetchall()
        ]
        if "fixed_costs_json" not in business_context_cols:
            cur.execute(
                "ALTER TABLE business_context ADD COLUMN fixed_costs_json TEXT NOT NULL DEFAULT '[]'"
            )
        if "purchase_outflows_json" not in business_context_cols:
            cur.execute(
                "ALTER TABLE business_context ADD COLUMN purchase_outflows_json TEXT NOT NULL DEFAULT '[]'"
            )

        chat_turn_cols = [c["name"] for c in cur.execute("PRAGMA table_info(advisor_chat_turns)").fetchall()]
        if "conversation_id" not in chat_turn_cols:
            cur.execute(
                "ALTER TABLE advisor_chat_turns ADD COLUMN conversation_id TEXT NOT NULL DEFAULT 'legacy'"
            )

        market_obs_cols = [c["name"] for c in cur.execute("PRAGMA table_info(market_observations)").fetchall()]
        if "traffic_channel" not in market_obs_cols:
            cur.execute("ALTER TABLE market_observations ADD COLUMN traffic_channel TEXT NOT NULL DEFAULT ''")
        if "creator_count" not in market_obs_cols:
            cur.execute("ALTER TABLE market_observations ADD COLUMN creator_count INTEGER NOT NULL DEFAULT 0")
        if "commission_pct" not in market_obs_cols:
            cur.execute("ALTER TABLE market_observations ADD COLUMN commission_pct REAL NOT NULL DEFAULT 0.0")
        if "ad_spend_vnd" not in market_obs_cols:
            cur.execute("ALTER TABLE market_observations ADD COLUMN ad_spend_vnd REAL NOT NULL DEFAULT 0.0")
        if "shop_type" not in market_obs_cols:
            cur.execute("ALTER TABLE market_observations ADD COLUMN shop_type TEXT NOT NULL DEFAULT ''")
        if "variant_name" not in market_obs_cols:
            cur.execute("ALTER TABLE market_observations ADD COLUMN variant_name TEXT NOT NULL DEFAULT ''")
        if "list_price_vnd" not in market_obs_cols:
            cur.execute("ALTER TABLE market_observations ADD COLUMN list_price_vnd REAL NOT NULL DEFAULT 0.0")
        if "promo_type" not in market_obs_cols:
            cur.execute("ALTER TABLE market_observations ADD COLUMN promo_type TEXT NOT NULL DEFAULT ''")
        cur.execute(
            """
            INSERT OR IGNORE INTO advisor_chat_conversations
                (conversation_id, workspace_id, title)
            SELECT 'legacy', workspace_id, 'Lịch sử trước đây'
            FROM advisor_chat_turns
            GROUP BY workspace_id
            """
        )
        cur.execute(
            "CREATE INDEX IF NOT EXISTS idx_advisor_chat_turns_conversation_seq "
            "ON advisor_chat_turns(workspace_id, conversation_id, seq)"
        )
        telemetry_cols = [c["name"] for c in cur.execute("PRAGMA table_info(extraction_telemetry)").fetchall()]
        if "workspace_id" not in telemetry_cols:
            cur.execute("ALTER TABLE extraction_telemetry ADD COLUMN workspace_id TEXT NOT NULL DEFAULT 'default'")
        cur.execute(
            "CREATE INDEX IF NOT EXISTS idx_extraction_telemetry_ws_created "
            "ON extraction_telemetry(workspace_id, created_at DESC)"
        )
        # Migration cho phép period_granularity = 'quarter' trên bảng market_observations hiện có
        mo_ddl_row = cur.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='market_observations'"
        ).fetchone()
        if mo_ddl_row and "'quarter'" not in (mo_ddl_row[0] or ""):
            cur.executescript("""
                DROP TABLE IF EXISTS market_observations_new;
                CREATE TABLE market_observations_new (
                    observation_id TEXT PRIMARY KEY,
                    observation_key TEXT NOT NULL,
                    workspace_id TEXT NOT NULL,
                    platform TEXT NOT NULL DEFAULT 'other',
                    category TEXT NOT NULL DEFAULT '',
                    product_id TEXT NOT NULL DEFAULT '',
                    product_name TEXT NOT NULL DEFAULT '',
                    seller_id TEXT NOT NULL DEFAULT '',
                    seller_name TEXT NOT NULL DEFAULT '',
                    metric TEXT NOT NULL CHECK(metric IN ('gmv', 'orders', 'price')),
                    metric_value REAL NOT NULL CHECK(metric_value >= 0),
                    unit TEXT NOT NULL,
                    currency TEXT NOT NULL DEFAULT '',
                    period_start TEXT NOT NULL,
                    period_end TEXT NOT NULL,
                    period_granularity TEXT NOT NULL CHECK(period_granularity IN ('day', 'month', 'quarter', 'year')),
                    region TEXT NOT NULL DEFAULT '',
                    source_ref TEXT NOT NULL,
                    source_url TEXT NOT NULL DEFAULT '',
                    traffic_channel TEXT NOT NULL DEFAULT '',
                    creator_count INTEGER NOT NULL DEFAULT 0,
                    commission_pct REAL NOT NULL DEFAULT 0.0,
                    ad_spend_vnd REAL NOT NULL DEFAULT 0.0,
                    shop_type TEXT NOT NULL DEFAULT '',
                    variant_name TEXT NOT NULL DEFAULT '',
                    list_price_vnd REAL NOT NULL DEFAULT 0.0,
                    promo_type TEXT NOT NULL DEFAULT '',
                    data_label TEXT NOT NULL CHECK(data_label IN ('actual', 'assumption', 'synthetic')),
                    provenance TEXT NOT NULL DEFAULT 'user_upload',
                    imported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(workspace_id, observation_key)
                );
                INSERT INTO market_observations_new (
                    observation_id, observation_key, workspace_id, platform, category,
                    product_id, product_name, seller_id, seller_name, metric,
                    metric_value, unit, currency, period_start, period_end,
                    period_granularity, region, source_ref, source_url,
                    traffic_channel, creator_count, commission_pct, ad_spend_vnd,
                    shop_type, variant_name, list_price_vnd, promo_type,
                    data_label, provenance, imported_at
                )
                SELECT
                    observation_id, observation_key, workspace_id, platform, category,
                    product_id, product_name, seller_id, seller_name, metric,
                    metric_value, unit, currency, period_start, period_end,
                    period_granularity, region, source_ref, source_url,
                    traffic_channel, creator_count, commission_pct, ad_spend_vnd,
                    shop_type, variant_name, list_price_vnd, promo_type,
                    data_label, provenance, imported_at
                FROM market_observations;
                DROP TABLE market_observations;
                ALTER TABLE market_observations_new RENAME TO market_observations;
                CREATE INDEX IF NOT EXISTS idx_market_observations_metric_period
                    ON market_observations(workspace_id, metric, period_granularity, period_start);
                CREATE INDEX IF NOT EXISTS idx_market_observations_dimensions
                    ON market_observations(workspace_id, platform, category, region);
            """)

        market_obs_cols = {
            c["name"] for c in cur.execute("PRAGMA table_info(market_observations)").fetchall()
        }
        market_metadata_columns = {
            "period": "TEXT NOT NULL DEFAULT ''",
            "category_l1": "TEXT NOT NULL DEFAULT ''",
            "category_l2": "TEXT NOT NULL DEFAULT ''",
            "shop_id": "TEXT NOT NULL DEFAULT ''",
            "units": "INTEGER NOT NULL DEFAULT 0",
            "source": "TEXT NOT NULL DEFAULT 'manual'",
            "quality_flags_json": "TEXT NOT NULL DEFAULT '[]'",
        }
        for column, definition in market_metadata_columns.items():
            if column not in market_obs_cols:
                cur.execute(f"ALTER TABLE market_observations ADD COLUMN {column} {definition}")
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS market_category_aliases (
                alias_key TEXT PRIMARY KEY,
                canonical_name TEXT NOT NULL
            )
            """
        )
        cur.executemany(
            "INSERT OR IGNORE INTO market_category_aliases (alias_key, canonical_name) VALUES (?, ?)",
            [
                ("nha_cua_doi_song", "Nhà cửa & Đời sống"),
                ("nha_cua_va_doi_song", "Nhà cửa & Đời sống"),
                ("nha_cua_va_gia_dung", "Nhà cửa & Đời sống"),
                ("lam_dep_cham_soc_da", "Làm đẹp & Chăm sóc da"),
                ("lam_dep_va_cham_soc_da", "Làm đẹp & Chăm sóc da"),
            ],
        )
        cur.execute(
            """
            UPDATE market_observations
            SET period = CASE
                    WHEN period_granularity = 'year' THEN substr(period_start, 1, 4)
                    WHEN period_granularity = 'month' THEN substr(period_start, 1, 7)
                    WHEN period_granularity = 'quarter'
                        THEN substr(period_start, 1, 4) || '-Q' ||
                             CAST(((CAST(substr(period_start, 6, 2) AS INTEGER) - 1) / 3) + 1 AS INTEGER)
                    ELSE period_start
                END,
                category_l1 = COALESCE(NULLIF(category_l1, ''), category),
                shop_id = COALESCE(NULLIF(shop_id, ''), seller_id),
                source = CASE
                    WHEN lower(source_ref) LIKE '%kalodata%' THEN 'kalodata'
                    WHEN lower(source_ref) LIKE '%shopee%' THEN 'shopee'
                    WHEN lower(source_ref) LIKE '%tiktok%' OR lower(platform) LIKE '%tiktok%' THEN 'tiktok'
                    ELSE COALESCE(NULLIF(source, ''), 'manual')
                END
            """
        )
        from backend.market_data import _CATEGORY_ALIASES, _canonical_category

        cur.executemany(
            """
            INSERT OR REPLACE INTO market_category_aliases (alias_key, canonical_name)
            VALUES (?, ?)
            """,
            list(_CATEGORY_ALIASES.items()),
        )

        for market_category in cur.execute(
            "SELECT rowid, category_l1 FROM market_observations WHERE category_l1 != ''"
        ).fetchall():
            canonical_category = _canonical_category(market_category["category_l1"])
            if canonical_category != market_category["category_l1"]:
                cur.execute(
                    "UPDATE market_observations SET category_l1 = ? WHERE rowid = ?",
                    (canonical_category, market_category["rowid"]),
                )
        cur.execute(
            """
            UPDATE market_observations AS observation
            SET quality_flags_json = CASE
                WHEN observation.metric = 'gmv'
                 AND COALESCE(NULLIF(observation.product_id, ''), NULLIF(observation.product_name, '')) IS NOT NULL
                 AND NOT EXISTS (
                    SELECT 1 FROM market_observations AS order_observation
                    WHERE order_observation.workspace_id = observation.workspace_id
                      AND order_observation.metric = 'orders'
                      AND order_observation.metric_value > 0
                      AND order_observation.platform = observation.platform
                      AND order_observation.period_start = observation.period_start
                      AND order_observation.period_end = observation.period_end
                      AND order_observation.period_granularity = observation.period_granularity
                      AND COALESCE(NULLIF(order_observation.product_id, ''), NULLIF(order_observation.product_name, '')) =
                          COALESCE(NULLIF(observation.product_id, ''), NULLIF(observation.product_name, ''))
                 )
                THEN '["gmv_without_orders"]'
                ELSE '[]'
            END
            """
        )
        cur.executescript(
            """
            DROP VIEW IF EXISTS market_observations_valid;
            CREATE VIEW market_observations_valid AS
            SELECT observation.*
            FROM market_observations AS observation
            WHERE observation.metric != 'gmv'
               OR COALESCE(NULLIF(observation.product_id, ''), NULLIF(observation.product_name, '')) IS NULL
               OR EXISTS (
                   SELECT 1
                   FROM market_observations AS order_observation
                   WHERE order_observation.workspace_id = observation.workspace_id
                     AND order_observation.metric = 'orders'
                     AND order_observation.metric_value > 0
                     AND order_observation.platform = observation.platform
                     AND order_observation.period_start = observation.period_start
                     AND order_observation.period_end = observation.period_end
                     AND order_observation.period_granularity = observation.period_granularity
                     AND COALESCE(NULLIF(order_observation.product_id, ''), NULLIF(order_observation.product_name, '')) =
                         COALESCE(NULLIF(observation.product_id, ''), NULLIF(observation.product_name, ''))
               );
            """
        )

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

            CREATE TABLE IF NOT EXISTS decision_records (
                decision_id TEXT PRIMARY KEY,
                workspace_id TEXT NOT NULL DEFAULT 'default',
                quote_id TEXT NOT NULL,
                order_date_day INTEGER NOT NULL,
                planned_payment_schedule_json TEXT NOT NULL DEFAULT '[]',
                planned_inflows_json TEXT NOT NULL DEFAULT '[]',
                morphos_result_snapshot_json TEXT,
                morphos_status TEXT,
                notes TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS actual_events (
                event_id TEXT PRIMARY KEY,
                decision_id TEXT NOT NULL REFERENCES decision_records(decision_id),
                event_type TEXT NOT NULL CHECK(event_type IN ('payment','delivery','inflow','other')),
                planned_day INTEGER,
                actual_day INTEGER,
                planned_amount_vnd INTEGER,
                actual_amount_vnd INTEGER,
                description TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE INDEX IF NOT EXISTS idx_decision_records_ws ON decision_records(workspace_id);
            CREATE INDEX IF NOT EXISTS idx_decision_records_quote ON decision_records(quote_id);
            CREATE INDEX IF NOT EXISTS idx_actual_events_decision ON actual_events(decision_id);

            CREATE TABLE IF NOT EXISTS workspace_subscriptions (
                workspace_id TEXT PRIMARY KEY,
                plan_id TEXT NOT NULL DEFAULT 'free',
                monthly_credits_limit INTEGER NOT NULL DEFAULT 25,
                credits_used_this_month INTEGER NOT NULL DEFAULT 0,
                bonus_credits INTEGER NOT NULL DEFAULT 0,
                billing_period_ym TEXT NOT NULL DEFAULT '2026-11',
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS ai_usage_ledger (
                ledger_id TEXT PRIMARY KEY,
                workspace_id TEXT NOT NULL,
                action_type TEXT NOT NULL,
                credits_cost INTEGER NOT NULL DEFAULT 1,
                model_tier TEXT NOT NULL DEFAULT 'VietBiz G1',
                estimated_vnd_cost INTEGER NOT NULL DEFAULT 0,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE INDEX IF NOT EXISTS idx_ai_usage_ledger_ws_created
                ON ai_usage_ledger(workspace_id, created_at);

            CREATE TABLE IF NOT EXISTS enterprise_leads (
                lead_id TEXT PRIMARY KEY,
                workspace_id TEXT NOT NULL DEFAULT 'default',
                company_name TEXT NOT NULL,
                contact_note TEXT NOT NULL,
                team_size TEXT NOT NULL DEFAULT '',
                monthly_gmv_tier TEXT NOT NULL DEFAULT '',
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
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

    def save_advisor_chat_turn(
        self,
        workspace_id: str,
        question: str,
        context: Dict[str, Any],
        reply: Dict[str, Any],
        conversation_id: str = "legacy",
    ) -> None:
        """Lưu một lượt hỏi-đáp của Cố vấn AI trong workspace."""
        with self.transaction() as conn:
            conn.execute(
                """
                INSERT OR IGNORE INTO advisor_chat_conversations
                    (conversation_id, workspace_id, title, updated_at)
                VALUES (?, ?, ?, strftime('%Y-%m-%d %H:%M:%f', 'now'))
                """,
                (conversation_id, workspace_id, question[:80] or "Cuộc trò chuyện mới"),
            )
            conn.execute(
                """
                UPDATE advisor_chat_conversations
                SET updated_at = strftime('%Y-%m-%d %H:%M:%f', 'now'),
                    title = CASE WHEN title = 'Cuộc trò chuyện mới' THEN ? ELSE title END
                WHERE workspace_id = ? AND conversation_id = ?
                """,
                (question[:80] or "Cuộc trò chuyện mới", workspace_id, conversation_id),
            )
            conn.execute(
                """
                INSERT INTO advisor_chat_turns
                    (turn_id, workspace_id, conversation_id, question, context_json, reply_json)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    str(uuid.uuid4()),
                    workspace_id,
                    conversation_id,
                    question,
                    json.dumps(context, ensure_ascii=False),
                    json.dumps(reply, ensure_ascii=False),
                ),
            )

    def get_advisor_chat_conversations(self, workspace_id: str) -> List[Dict[str, Any]]:
        rows = self.execute(
            """
            SELECT conversation_id, title, created_at, updated_at
            FROM advisor_chat_conversations
            WHERE workspace_id = ?
              AND EXISTS (
                  SELECT 1 FROM advisor_chat_turns
                  WHERE advisor_chat_turns.workspace_id = advisor_chat_conversations.workspace_id
                    AND advisor_chat_turns.conversation_id = advisor_chat_conversations.conversation_id
              )
            ORDER BY updated_at DESC, created_at DESC
            """,
            (workspace_id,),
        )
        return [dict(row) for row in rows]

    def create_advisor_chat_conversation(self, workspace_id: str, conversation_id: str) -> Dict[str, Any]:
        with self.transaction() as conn:
            conn.execute(
                """
                INSERT OR IGNORE INTO advisor_chat_conversations
                    (conversation_id, workspace_id, title, updated_at)
                VALUES (?, ?, 'Cuộc trò chuyện mới', strftime('%Y-%m-%d %H:%M:%f', 'now'))
                """,
                (conversation_id, workspace_id),
            )
            row = conn.execute(
                """
                SELECT conversation_id, title, created_at, updated_at
                FROM advisor_chat_conversations
                WHERE workspace_id = ? AND conversation_id = ?
                """,
                (workspace_id, conversation_id),
            ).fetchone()
        return dict(row)

    def get_advisor_chat_history(self, workspace_id: str, conversation_id: str = "legacy") -> List[Dict[str, Any]]:
        """Lấy lịch sử của một cuộc trò chuyện trong đúng workspace."""
        rows = self.execute(
            """
            SELECT question, context_json, reply_json, created_at
            FROM advisor_chat_turns
            WHERE workspace_id = ? AND conversation_id = ?
            ORDER BY seq ASC
            """,
            (workspace_id, conversation_id),
        )
        return [
            {
                "question": row["question"],
                "context": json.loads(row["context_json"]),
                "reply": json.loads(row["reply_json"]),
                "created_at": row["created_at"],
            }
            for row in rows
        ]

    def delete_advisor_chat_conversation(self, workspace_id: str, conversation_id: str) -> bool:
        """Xóa một cuộc trò chuyện trong đúng workspace."""
        with self.transaction() as conn:
            turns = conn.execute(
                "DELETE FROM advisor_chat_turns WHERE workspace_id = ? AND conversation_id = ?",
                (workspace_id, conversation_id),
            ).rowcount
            conversation = conn.execute(
                "DELETE FROM advisor_chat_conversations WHERE workspace_id = ? AND conversation_id = ?",
                (workspace_id, conversation_id),
            ).rowcount
        return bool(turns or conversation)

    def clear_advisor_chat_history(self, workspace_id: str) -> None:
        """Xóa lịch sử chat trong đúng workspace."""
        with self.transaction() as conn:
            conn.execute(
                "DELETE FROM advisor_chat_turns WHERE workspace_id = ?",
                (workspace_id,),
            )
            conn.execute(
                "DELETE FROM advisor_chat_conversations WHERE workspace_id = ?",
                (workspace_id,),
            )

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
        workspace_id: str = "default",
    ) -> str:
        """Ghi nhận telemetry quá trình trích xuất và con người xác nhận vào extraction_telemetry."""
        tid = telemetry_id or f"TEL-{uuid.uuid4().hex[:12].upper()}"
        ws = (workspace_id or "default").strip() or "default"
        sql = """
            INSERT INTO extraction_telemetry
            (telemetry_id, workspace_id, quote_id, model_id, ai_suggested_json, user_confirmed_json,
             edited_fields_count, time_to_confirm_ms)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """
        conn = self._get_connection()
        try:
            conn.execute(sql, (
                tid, ws, quote_id, model_id, ai_suggested_json, user_confirmed_json,
                edited_fields_count, time_to_confirm_ms
            ))
            conn.commit()
            return tid
        finally:
            conn.close()

    def get_extraction_telemetry(
        self,
        limit: int = 50,
        workspace_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Lấy danh sách telemetry trích xuất gần nhất (cô lập theo workspace nếu có)."""
        if workspace_id:
            ws = workspace_id.strip() or "default"
            sql = """
                SELECT telemetry_id, workspace_id, quote_id, model_id, ai_suggested_json,
                       user_confirmed_json, edited_fields_count, time_to_confirm_ms, created_at
                FROM extraction_telemetry
                WHERE workspace_id = ?
                ORDER BY created_at DESC
                LIMIT ?
            """
            return self.execute(sql, (ws, limit))
        sql = """
            SELECT telemetry_id, workspace_id, quote_id, model_id, ai_suggested_json,
                   user_confirmed_json, edited_fields_count, time_to_confirm_ms, created_at
            FROM extraction_telemetry
            ORDER BY created_at DESC
            LIMIT ?
        """
        return self.execute(sql, (limit,))

    def get_telemetry_correction_patterns(
        self,
        limit: int = 30,
        workspace_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Tổng hợp các mẫu lỗi AI bóc tách báo giá hay bị người dùng sửa lại theo workspace để làm few-shot động."""
        if workspace_id:
            ws = workspace_id.strip() or "default"
            rows = self.execute(
                """
                SELECT quote_id, ai_suggested_json, user_confirmed_json, edited_fields_count, created_at
                FROM extraction_telemetry
                WHERE edited_fields_count > 0 AND workspace_id = ?
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (ws, limit),
            )
        else:
            rows = self.execute(
                """
                SELECT quote_id, ai_suggested_json, user_confirmed_json, edited_fields_count, created_at
                FROM extraction_telemetry
                WHERE edited_fields_count > 0
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (limit,),
            )
        patterns: Dict[str, Dict[str, Any]] = {}

        def _unwrap_val(raw_val: Any) -> Any:
            if isinstance(raw_val, dict) and "value" in raw_val:
                return raw_val["value"]
            return raw_val

        for row in rows:
            try:
                ai_data = json.loads(row.get("ai_suggested_json") or "{}")
                user_data = json.loads(row.get("user_confirmed_json") or "{}")
            except Exception:
                continue
            if not isinstance(ai_data, dict) or not isinstance(user_data, dict):
                continue
            for field_name, user_raw in user_data.items():
                ai_val = _unwrap_val(ai_data.get(field_name))
                user_val = _unwrap_val(user_raw)
                if ai_val == user_val:
                    continue
                if user_val in (None, "", []):
                    continue
                entry = patterns.setdefault(
                    str(field_name),
                    {"field_name": str(field_name), "correction_count": 0, "examples": []},
                )
                entry["correction_count"] += 1
                if len(entry["examples"]) < 3:
                    entry["examples"].append(
                        {
                            "quote_id": row.get("quote_id", ""),
                            "ai_value": ai_val,
                            "confirmed_value": user_val,
                        }
                    )

        return sorted(
            patterns.values(),
            key=lambda item: item["correction_count"],
            reverse=True,
        )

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
                   expected_inflows_json, fixed_costs_json, purchase_outflows_json,
                   short_term_loan_rate_annual,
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
        try:
            fixed_costs = json.loads(row.get("fixed_costs_json", "[]"))
        except Exception:
            fixed_costs = []
        try:
            purchase_outflows = json.loads(row.get("purchase_outflows_json", "[]"))
        except Exception:
            purchase_outflows = []
        return {
            "workspace_id": row["workspace_id"],
            "initial_cash_vnd": row["initial_cash_vnd"],
            "min_reserve_vnd": row["min_reserve_vnd"],
            "expected_inflows": inflows,
            "fixed_costs": fixed_costs,
            "purchase_outflows": purchase_outflows,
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
                expected_inflows_json, fixed_costs_json, purchase_outflows_json,
                short_term_loan_rate_annual,
                platform_settlement_delay_days, target_retail_price_vnd,
                updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(workspace_id) DO UPDATE SET
                initial_cash_vnd = excluded.initial_cash_vnd,
                min_reserve_vnd = excluded.min_reserve_vnd,
                expected_inflows_json = excluded.expected_inflows_json,
                fixed_costs_json = excluded.fixed_costs_json,
                purchase_outflows_json = excluded.purchase_outflows_json,
                short_term_loan_rate_annual = excluded.short_term_loan_rate_annual,
                platform_settlement_delay_days = excluded.platform_settlement_delay_days,
                target_retail_price_vnd = excluded.target_retail_price_vnd,
                updated_at = CURRENT_TIMESTAMP
        """
        inflows_json = json.dumps(context.get("expected_inflows", []), ensure_ascii=False)
        fixed_costs_json = json.dumps(context.get("fixed_costs", []), ensure_ascii=False)
        purchase_outflows_json = json.dumps(context.get("purchase_outflows", []), ensure_ascii=False)
        conn = self._get_connection()
        try:
            conn.execute(sql, (
                workspace_id,
                int(context["initial_cash_vnd"]),
                int(context["min_reserve_vnd"]),
                inflows_json,
                fixed_costs_json,
                purchase_outflows_json,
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

    # ------------------------------------------------------------------------
    # 7 & 8. HỒ SƠ QUYẾT ĐỊNH (DECISION RECORDS) & SỰ KIỆN THỰC TẾ (ACTUAL EVENTS)
    # ------------------------------------------------------------------------

    def create_decision_record(
        self,
        workspace_id: str = "default",
        quote_id: str = "",
        order_date_day: int = 0,
        planned_payment_schedule: Any = None,
        planned_inflows: Any = None,
        morphos_result_snapshot: Any = None,
        morphos_status: Optional[str] = None,
        notes: Optional[str] = None,
        decision_id: Optional[str] = None,
    ) -> str:
        """Tạo mới hồ sơ quyết định đặt hàng (Decision Record)."""
        did = decision_id or f"DEC-{uuid.uuid4().hex[:12].upper()}"

        if isinstance(planned_payment_schedule, (list, dict)):
            sched_json = json.dumps(planned_payment_schedule, ensure_ascii=False)
        elif isinstance(planned_payment_schedule, str):
            sched_json = planned_payment_schedule
        else:
            sched_json = "[]"

        if isinstance(planned_inflows, (list, dict)):
            inflows_json = json.dumps(planned_inflows, ensure_ascii=False)
        elif isinstance(planned_inflows, str):
            inflows_json = planned_inflows
        else:
            inflows_json = "[]"

        if isinstance(morphos_result_snapshot, (list, dict)):
            snapshot_json = json.dumps(morphos_result_snapshot, ensure_ascii=False)
        elif isinstance(morphos_result_snapshot, str):
            snapshot_json = morphos_result_snapshot
        else:
            snapshot_json = None

        sql = """
            INSERT INTO decision_records (
                decision_id, workspace_id, quote_id, order_date_day,
                planned_payment_schedule_json, planned_inflows_json,
                morphos_result_snapshot_json, morphos_status, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """
        conn = self._get_connection()
        try:
            conn.execute(sql, (
                did, workspace_id, quote_id, int(order_date_day),
                sched_json, inflows_json, snapshot_json, morphos_status, notes
            ))
            conn.commit()
            return did
        finally:
            conn.close()

    def list_decision_records(self, workspace_id: str = "default", limit: int = 20) -> List[Dict[str, Any]]:
        """Lấy danh sách các hồ sơ quyết định theo workspace_id."""
        sql = """
            SELECT decision_id, workspace_id, quote_id, order_date_day,
                   planned_payment_schedule_json, planned_inflows_json,
                   morphos_result_snapshot_json, morphos_status, notes, created_at
            FROM decision_records
            WHERE workspace_id = ?
            ORDER BY created_at DESC
            LIMIT ?
        """
        rows = self.execute(sql, (workspace_id, limit))
        results = []
        for r in rows:
            item = dict(r)
            try:
                item["planned_payment_schedule"] = json.loads(item.get("planned_payment_schedule_json") or "[]")
            except Exception:
                item["planned_payment_schedule"] = []
            try:
                item["planned_inflows"] = json.loads(item.get("planned_inflows_json") or "[]")
            except Exception:
                item["planned_inflows"] = []
            if item.get("morphos_result_snapshot_json"):
                try:
                    item["morphos_result_snapshot"] = json.loads(item["morphos_result_snapshot_json"])
                except Exception:
                    item["morphos_result_snapshot"] = None
            else:
                item["morphos_result_snapshot"] = None
            results.append(item)
        return results

    def get_decision_record(self, decision_id: str, workspace_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
        """Lấy chi tiết một hồ sơ quyết định theo decision_id (và workspace_id nếu có)."""
        if workspace_id:
            sql = """
                SELECT decision_id, workspace_id, quote_id, order_date_day,
                       planned_payment_schedule_json, planned_inflows_json,
                       morphos_result_snapshot_json, morphos_status, notes, created_at
                FROM decision_records
                WHERE decision_id = ? AND workspace_id = ?
            """
            rows = self.execute(sql, (decision_id, workspace_id))
        else:
            sql = """
                SELECT decision_id, workspace_id, quote_id, order_date_day,
                       planned_payment_schedule_json, planned_inflows_json,
                       morphos_result_snapshot_json, morphos_status, notes, created_at
                FROM decision_records
                WHERE decision_id = ?
            """
            rows = self.execute(sql, (decision_id,))

        if not rows:
            return None
        item = dict(rows[0])
        try:
            item["planned_payment_schedule"] = json.loads(item.get("planned_payment_schedule_json") or "[]")
        except Exception:
            item["planned_payment_schedule"] = []
        try:
            item["planned_inflows"] = json.loads(item.get("planned_inflows_json") or "[]")
        except Exception:
            item["planned_inflows"] = []
        if item.get("morphos_result_snapshot_json"):
            try:
                item["morphos_result_snapshot"] = json.loads(item["morphos_result_snapshot_json"])
            except Exception:
                item["morphos_result_snapshot"] = None
        else:
            item["morphos_result_snapshot"] = None
        return item

    def add_actual_event(
        self,
        decision_id: str,
        event_type: str,
        planned_day: Optional[int] = None,
        actual_day: Optional[int] = None,
        planned_amount_vnd: Optional[int] = None,
        actual_amount_vnd: Optional[int] = None,
        description: Optional[str] = "",
        event_id: Optional[str] = None,
    ) -> str:
        """Thêm sự kiện thực tế phát sinh gắn với hồ sơ quyết định."""
        eid = event_id or f"EVT-ACT-{uuid.uuid4().hex[:12].upper()}"
        sql = """
            INSERT INTO actual_events (
                event_id, decision_id, event_type,
                planned_day, actual_day, planned_amount_vnd,
                actual_amount_vnd, description
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """
        conn = self._get_connection()
        try:
            conn.execute(sql, (
                eid, decision_id, event_type,
                planned_day, actual_day, planned_amount_vnd,
                actual_amount_vnd, description or ""
            ))
            conn.commit()
            return eid
        finally:
            conn.close()

    def list_actual_events(self, decision_id: str) -> List[Dict[str, Any]]:
        """Lấy danh sách các sự kiện thực tế của hồ sơ quyết định."""
        sql = """
            SELECT event_id, decision_id, event_type,
                   planned_day, actual_day, planned_amount_vnd,
                   actual_amount_vnd, description, created_at
            FROM actual_events
            WHERE decision_id = ?
            ORDER BY COALESCE(actual_day, planned_day, 0) ASC, created_at ASC
        """
        return self.execute(sql, (decision_id,))

    def delete_actual_event(self, decision_id: str, event_id: str) -> bool:
        """Xóa một sự kiện thực tế gắn với quyết định."""
        conn = self._get_connection()
        try:
            cur = conn.execute(
                "DELETE FROM actual_events WHERE decision_id = ? AND event_id = ?",
                (decision_id, event_id),
            )
            conn.commit()
            return cur.rowcount > 0
        finally:
            conn.close()

    def delete_decision_record(self, decision_id: str, workspace_id: Optional[str] = None) -> bool:
        """Xóa hồ sơ quyết định cùng toàn bộ sự kiện thực tế liên quan."""
        conn = self._get_connection()
        try:
            if workspace_id:
                row = conn.execute(
                    "SELECT decision_id FROM decision_records WHERE decision_id = ? AND workspace_id = ?",
                    (decision_id, workspace_id),
                ).fetchone()
                if not row:
                    return False
            conn.execute("DELETE FROM actual_events WHERE decision_id = ?", (decision_id,))
            if workspace_id:
                cur = conn.execute(
                    "DELETE FROM decision_records WHERE decision_id = ? AND workspace_id = ?",
                    (decision_id, workspace_id),
                )
            else:
                cur = conn.execute(
                    "DELETE FROM decision_records WHERE decision_id = ?",
                    (decision_id,),
                )
            conn.commit()
            return cur.rowcount > 0
        finally:
            conn.close()

    def get_variance_summary(self, decision_id: str) -> Dict[str, Any]:
        """
        Tính toán tổng hợp sai lệch (variance) giữa kế hoạch và thực tế tách rạch ròi Dòng Thu và Dòng Chi.
        """
        decision = self.get_decision_record(decision_id)
        events = self.list_actual_events(decision_id)
        return compute_tracking_variance_metrics(decision_id, events, decision=decision)

    def get_calibration_summary(self, workspace_id: str = "default") -> Dict[str, Any]:
        """Tổng hợp sai lệch thực tế từ decision_records & actual_events để hiệu chuẩn lời khuyên CFO."""
        decision_rows = self.execute(
            "SELECT COUNT(*) AS cnt FROM decision_records WHERE workspace_id = ?",
            (workspace_id,),
        )
        decision_count = int(decision_rows[0]["cnt"]) if decision_rows else 0

        events = self.execute(
            """
            SELECT ae.event_type, ae.planned_day, ae.actual_day,
                   ae.planned_amount_vnd, ae.actual_amount_vnd, dr.quote_id
            FROM actual_events ae
            JOIN decision_records dr ON ae.decision_id = dr.decision_id
            WHERE dr.workspace_id = ?
            ORDER BY ae.created_at DESC
            """,
            (workspace_id,),
        )
        delivery_delays: List[int] = []
        inflow_delays: List[int] = []
        payment_delays: List[int] = []
        planned_inflow_sum = 0
        actual_inflow_sum = 0
        payment_variance_vnd = 0

        for ev in events:
            etype = ev.get("event_type")
            p_day = ev.get("planned_day")
            a_day = ev.get("actual_day")
            p_amt = ev.get("planned_amount_vnd")
            a_amt = ev.get("actual_amount_vnd")

            if p_day is not None and a_day is not None:
                diff_day = int(a_day) - int(p_day)
                if etype == "delivery":
                    delivery_delays.append(diff_day)
                elif etype == "inflow":
                    inflow_delays.append(diff_day)
                elif etype == "payment":
                    payment_delays.append(diff_day)

            if etype == "inflow" and p_amt is not None and a_amt is not None and int(p_amt) > 0:
                planned_inflow_sum += int(p_amt)
                actual_inflow_sum += int(a_amt)
            elif etype == "payment" and p_amt is not None and a_amt is not None:
                payment_variance_vnd += int(a_amt) - int(p_amt)

        avg_delivery_delay = round(sum(delivery_delays) / len(delivery_delays), 1) if delivery_delays else None
        avg_inflow_delay = round(sum(inflow_delays) / len(inflow_delays), 1) if inflow_delays else None
        avg_payment_delay = round(sum(payment_delays) / len(payment_delays), 1) if payment_delays else None
        inflow_realization_rate = (
            round(actual_inflow_sum / planned_inflow_sum, 4) if planned_inflow_sum > 0 else None
        )

        notes: List[str] = []
        if avg_delivery_delay is not None:
            notes.append(
                f"Lịch sử {len(delivery_delays)} lần giao hàng: thực tế chênh {avg_delivery_delay:+.1f} ngày so với kế hoạch."
            )
        if avg_inflow_delay is not None:
            notes.append(
                f"Lịch sử {len(inflow_delays)} kỳ thu tiền sàn: thực tế chênh {avg_inflow_delay:+.1f} ngày so với kế hoạch."
            )
        if inflow_realization_rate is not None:
            notes.append(
                f"Tỷ lệ thu hồi tiền thực tế so với dự kiến: {inflow_realization_rate * 100:.1f}% ({actual_inflow_sum:,}/{planned_inflow_sum:,} VND)."
            )
        if payment_variance_vnd != 0:
            notes.append(
                f"Chênh lệch thanh toán thực tế so với kế hoạch: {payment_variance_vnd:+,} VND."
            )

        return {
            "workspace_id": workspace_id,
            "has_calibration_data": len(events) > 0,
            "decision_count": decision_count,
            "event_count": len(events),
            "avg_delivery_delay_days": avg_delivery_delay,
            "avg_inflow_delay_days": avg_inflow_delay,
            "avg_payment_delay_days": avg_payment_delay,
            "inflow_realization_rate": inflow_realization_rate,
            "payment_variance_vnd": payment_variance_vnd,
            "summary_notes": notes,
        }

    # =========================================================================
    # QUẢN LÝ GÓI DỊCH VỤ, AI CREDITS & ENTERPRISE LEADS
    # =========================================================================

    def _current_billing_ym(self) -> str:
        from datetime import datetime
        return datetime.now().strftime("%Y-%m")

    def get_workspace_subscription_usage(
        self,
        workspace_id: str,
        quota_enforced: bool = False,
    ) -> Dict[str, Any]:
        """Lấy thông tin gói hiện tại, số AI Credits còn lại và thống kê tiêu dùng tháng hiện tại."""
        from backend.billing import PLAN_QUOTA_DEFAULTS, get_action_credit_spec

        ws = (workspace_id or "default").strip() or "default"
        ym = self._current_billing_ym()
        conn = self._get_connection()
        try:
            cur = conn.cursor()
            row = cur.execute(
                "SELECT workspace_id, plan_id, monthly_credits_limit, credits_used_this_month, bonus_credits, billing_period_ym, updated_at "
                "FROM workspace_subscriptions WHERE workspace_id = ?",
                (ws,),
            ).fetchone()

            if row is None:
                defaults = PLAN_QUOTA_DEFAULTS["free"]
                cur.execute(
                    """
                    INSERT INTO workspace_subscriptions (
                        workspace_id, plan_id, monthly_credits_limit,
                        credits_used_this_month, bonus_credits, billing_period_ym
                    ) VALUES (?, 'free', ?, 0, 0, ?)
                    """,
                    (ws, int(defaults["monthly_credits"]), ym),
                )
                conn.commit()
                row = cur.execute(
                    "SELECT workspace_id, plan_id, monthly_credits_limit, credits_used_this_month, bonus_credits, billing_period_ym, updated_at "
                    "FROM workspace_subscriptions WHERE workspace_id = ?",
                    (ws,),
                ).fetchone()
            elif row["billing_period_ym"] != ym:
                # Sang tháng mới: reset counter dùng theo tháng, giữ nguyên bonus_credits chưa dùng hết
                cur.execute(
                    """
                    UPDATE workspace_subscriptions
                    SET credits_used_this_month = 0,
                        billing_period_ym = ?,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE workspace_id = ?
                    """,
                    (ym, ws),
                )
                conn.commit()
                row = cur.execute(
                    "SELECT workspace_id, plan_id, monthly_credits_limit, credits_used_this_month, bonus_credits, billing_period_ym, updated_at "
                    "FROM workspace_subscriptions WHERE workspace_id = ?",
                    (ws,),
                ).fetchone()

            plan_id = row["plan_id"] if row["plan_id"] in PLAN_QUOTA_DEFAULTS else "free"
            plan_meta = PLAN_QUOTA_DEFAULTS[plan_id]
            monthly_limit = int(row["monthly_credits_limit"] or plan_meta["monthly_credits"])
            bonus = int(row["bonus_credits"] or 0)
            used = int(row["credits_used_this_month"] or 0)
            total_avail = monthly_limit + bonus
            remaining = max(0, total_avail - used)
            usage_pct = round(min(100.0, (used / total_avail * 100.0) if total_avail > 0 else 0.0), 1)

            ym_prefix = f"{ym}-%"
            ledger_rows = cur.execute(
                """
                SELECT action_type,
                       COUNT(*) AS calls,
                       COALESCE(SUM(credits_cost), 0) AS credits_spent,
                       COALESCE(SUM(estimated_vnd_cost), 0) AS est_cost
                FROM ai_usage_ledger
                WHERE workspace_id = ? AND created_at LIKE ?
                GROUP BY action_type
                ORDER BY credits_spent DESC
                """,
                (ws, ym_prefix),
            ).fetchall()

            breakdown = []
            est_total_vnd = 0
            for lr in ledger_rows:
                act = str(lr["action_type"])
                _, _, label = get_action_credit_spec(act)
                c_vnd = int(lr["est_cost"] or 0)
                est_total_vnd += c_vnd
                breakdown.append(
                    {
                        "action_type": act,
                        "label": label,
                        "calls": int(lr["calls"] or 0),
                        "credits_spent": int(lr["credits_spent"] or 0),
                        "estimated_vnd_cost": c_vnd,
                    }
                )

            return {
                "workspace_id": ws,
                "plan_id": plan_id,
                "plan_name": str(plan_meta["name"]),
                "billing_period_ym": ym,
                "monthly_credits_limit": monthly_limit,
                "bonus_credits": bonus,
                "total_credits_available": total_avail,
                "credits_used_this_month": used,
                "credits_remaining": remaining,
                "usage_pct": usage_pct,
                "quota_enforced": quota_enforced,
                "estimated_api_cost_vnd": est_total_vnd,
                "max_workspaces": int(plan_meta["max_workspaces"]),
                "max_seats": int(plan_meta["max_seats"]),
                "model_tier_access": str(plan_meta["model_tier_access"]),
                "max_scenarios_per_month": int(plan_meta.get("max_scenarios_per_month", 2)),
                "auto_project_365": bool(plan_meta.get("auto_project_365", False)),
                "supplier_comparison": bool(plan_meta.get("supplier_comparison", False)),
                "actual_tracking": bool(plan_meta.get("actual_tracking", False)),
                "multimodal_ocr": bool(plan_meta.get("multimodal_ocr", False)),
                "breakdown": breakdown,
                "updated_at": str(row["updated_at"]) if row["updated_at"] is not None else None,
            }
        finally:
            conn.close()

    def set_workspace_plan(
        self,
        workspace_id: str,
        plan_id: str,
        quota_enforced: bool = False,
    ) -> Dict[str, Any]:
        """Chuyển đổi gói đăng ký cho workspace và cập nhật hạn mức AI Credits tương ứng."""
        from backend.billing import PLAN_QUOTA_DEFAULTS

        ws = (workspace_id or "default").strip() or "default"
        if plan_id not in PLAN_QUOTA_DEFAULTS:
            raise ValueError(f"Gói '{plan_id}' không hợp lệ.")
        plan_meta = PLAN_QUOTA_DEFAULTS[plan_id]
        monthly_limit = int(plan_meta["monthly_credits"])
        ym = self._current_billing_ym()

        conn = self._get_connection()
        try:
            conn.execute(
                """
                INSERT INTO workspace_subscriptions (
                    workspace_id, plan_id, monthly_credits_limit,
                    credits_used_this_month, bonus_credits, billing_period_ym
                ) VALUES (?, ?, ?, 0, 0, ?)
                ON CONFLICT(workspace_id) DO UPDATE SET
                    plan_id = excluded.plan_id,
                    monthly_credits_limit = excluded.monthly_credits_limit,
                    updated_at = CURRENT_TIMESTAMP
                """,
                (ws, plan_id, monthly_limit, ym),
            )
            conn.commit()
        finally:
            conn.close()
        return self.get_workspace_subscription_usage(ws, quota_enforced=quota_enforced)

    def add_workspace_bonus_credits(
        self,
        workspace_id: str,
        add_credits: int,
        quota_enforced: bool = False,
    ) -> Dict[str, Any]:
        """Nạp thêm AI Credits bổ sung (Top-up) cho workspace."""
        ws = (workspace_id or "default").strip() or "default"
        self.get_workspace_subscription_usage(ws, quota_enforced=quota_enforced)
        conn = self._get_connection()
        try:
            conn.execute(
                """
                UPDATE workspace_subscriptions
                SET bonus_credits = bonus_credits + ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE workspace_id = ?
                """,
                (max(0, int(add_credits)), ws),
            )
            conn.commit()
        finally:
            conn.close()
        return self.get_workspace_subscription_usage(ws, quota_enforced=quota_enforced)

    def reserve_ai_credits(
        self,
        workspace_id: str,
        action_type: str,
        credits_cost: int,
        model_tier: str = "VietBiz G1",
        estimated_vnd_cost: int = 0,
        quota_enforced: bool = False,
    ) -> Optional[Dict[str, Any]]:
        """Trừ/giữ chỗ AI Credit nguyên tử (atomic) để chống race condition TOCTOU. Trả về None nếu hết quota."""
        ws = (workspace_id or "default").strip() or "default"
        cost = max(0, int(credits_cost))
        self.get_workspace_subscription_usage(ws, quota_enforced=quota_enforced)
        lid = f"LED-{uuid.uuid4().hex[:12].upper()}"
        conn = self._get_connection()
        try:
            conn.execute("BEGIN IMMEDIATE")
            if cost > 0:
                if quota_enforced:
                    cur = conn.execute(
                        """
                        UPDATE workspace_subscriptions
                        SET credits_used_this_month = credits_used_this_month + ?,
                            updated_at = CURRENT_TIMESTAMP
                        WHERE workspace_id = ?
                          AND (credits_used_this_month + ? <= monthly_credits_limit + bonus_credits)
                        """,
                        (cost, ws, cost),
                    )
                    if cur.rowcount == 0:
                        conn.rollback()
                        return None
                else:
                    conn.execute(
                        """
                        UPDATE workspace_subscriptions
                        SET credits_used_this_month = credits_used_this_month + ?,
                            updated_at = CURRENT_TIMESTAMP
                        WHERE workspace_id = ?
                        """,
                        (cost, ws),
                    )
            conn.execute(
                """
                INSERT INTO ai_usage_ledger (
                    ledger_id, workspace_id, action_type, credits_cost, model_tier, estimated_vnd_cost
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (lid, ws, action_type, cost, model_tier, max(0, int(estimated_vnd_cost))),
            )
            conn.commit()
        finally:
            conn.close()
        return self.get_workspace_subscription_usage(ws, quota_enforced=quota_enforced)

    def refund_ai_credits(
        self,
        workspace_id: str,
        action_type: str,
        credits_cost: int,
        quota_enforced: bool = False,
    ) -> Dict[str, Any]:
        """Hoàn lại AI Credit khi lệnh gọi Gemini thất bại sau bước giữ chỗ."""
        ws = (workspace_id or "default").strip() or "default"
        cost = max(0, int(credits_cost))
        if cost > 0:
            lid = f"REF-{uuid.uuid4().hex[:12].upper()}"
            conn = self._get_connection()
            try:
                conn.execute("BEGIN IMMEDIATE")
                conn.execute(
                    """
                    UPDATE workspace_subscriptions
                    SET credits_used_this_month = MAX(0, credits_used_this_month - ?),
                        updated_at = CURRENT_TIMESTAMP
                    WHERE workspace_id = ?
                    """,
                    (cost, ws),
                )
                conn.execute(
                    """
                    INSERT INTO ai_usage_ledger (
                        ledger_id, workspace_id, action_type, credits_cost, model_tier, estimated_vnd_cost
                    ) VALUES (?, ?, ?, ?, ?, 0)
                    """,
                    (lid, ws, f"{action_type}_refund", -cost, "system_refund"),
                )
                conn.commit()
            finally:
                conn.close()
        return self.get_workspace_subscription_usage(ws, quota_enforced=quota_enforced)

    def record_ai_credit_usage(
        self,
        workspace_id: str,
        action_type: str,
        credits_cost: int,
        model_tier: str = "VietBiz G1",
        estimated_vnd_cost: int = 0,
        quota_enforced: bool = False,
    ) -> Dict[str, Any]:
        """Ghi nhận nhật ký tiêu dùng AI Credit vào ledger và cộng dồn vào kỳ hiện tại."""
        ws = (workspace_id or "default").strip() or "default"
        cost = max(0, int(credits_cost))
        self.get_workspace_subscription_usage(ws, quota_enforced=quota_enforced)
        lid = f"LED-{uuid.uuid4().hex[:12].upper()}"
        conn = self._get_connection()
        try:
            conn.execute(
                """
                INSERT INTO ai_usage_ledger (
                    ledger_id, workspace_id, action_type, credits_cost, model_tier, estimated_vnd_cost
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (lid, ws, action_type, cost, model_tier, max(0, int(estimated_vnd_cost))),
            )
            if cost > 0:
                conn.execute(
                    """
                    UPDATE workspace_subscriptions
                    SET credits_used_this_month = credits_used_this_month + ?,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE workspace_id = ?
                    """,
                    (cost, ws),
                )
            conn.commit()
        finally:
            conn.close()
        return self.get_workspace_subscription_usage(ws, quota_enforced=quota_enforced)

    def create_enterprise_lead(
        self,
        workspace_id: str,
        company_name: str,
        contact_note: str,
        team_size: str,
        monthly_gmv_tier: str,
    ) -> Dict[str, Any]:
        """Lưu yêu cầu tư vấn gói Enterprise vào cơ sở dữ liệu."""
        ws = (workspace_id or "default").strip() or "default"
        lead_id = f"ENT-{uuid.uuid4().hex[:10].upper()}"
        conn = self._get_connection()
        try:
            conn.execute(
                """
                INSERT INTO enterprise_leads (
                    lead_id, workspace_id, company_name, contact_note, team_size, monthly_gmv_tier
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (lead_id, ws, company_name.strip(), contact_note.strip(), team_size.strip(), monthly_gmv_tier.strip()),
            )
            conn.commit()
            row = conn.execute(
                "SELECT lead_id, workspace_id, company_name, contact_note, team_size, monthly_gmv_tier, created_at "
                "FROM enterprise_leads WHERE lead_id = ?",
                (lead_id,),
            ).fetchone()
            return dict(row) if row else {
                "lead_id": lead_id,
                "workspace_id": ws,
                "company_name": company_name.strip(),
                "contact_note": contact_note.strip(),
                "team_size": team_size.strip(),
                "monthly_gmv_tier": monthly_gmv_tier.strip(),
                "created_at": "",
            }
        finally:
            conn.close()

    def list_enterprise_leads(self, workspace_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """Lấy danh sách yêu cầu tư vấn Enterprise đã ghi nhận."""
        if workspace_id:
            return self.execute(
                "SELECT lead_id, workspace_id, company_name, contact_note, team_size, monthly_gmv_tier, created_at "
                "FROM enterprise_leads WHERE workspace_id = ? ORDER BY created_at DESC",
                (workspace_id,),
            )
        return self.execute(
            "SELECT lead_id, workspace_id, company_name, contact_note, team_size, monthly_gmv_tier, created_at "
            "FROM enterprise_leads ORDER BY created_at DESC"
        )


# Singleton instance
db = DBManager()
DatabaseManager = DBManager



def compute_tracking_variance_metrics(
    decision_id: str,
    events: List[Dict[str, Any]],
    decision: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Hàm tính toán thuần xác định (in-memory) sai lệch Thu / Chi / Ròng cho WF-6 và QA Benchmark."""
    processed_events = []
    total_planned_inflow = 0
    total_actual_inflow = 0
    total_planned_outflow = 0
    total_actual_outflow = 0

    delivery_delays: List[int] = []
    inflow_delays: List[int] = []
    payment_delays: List[int] = []

    for e in events:
        item = dict(e)
        etype = item.get("event_type")
        p_day = item.get("planned_day")
        a_day = item.get("actual_day")
        p_amt = item.get("planned_amount_vnd")
        a_amt = item.get("actual_amount_vnd")

        valid_days = (
            p_day is not None
            and a_day is not None
            and int(p_day) >= 0
            and int(a_day) >= 0
        )
        valid_amounts = (
            p_amt is not None
            and a_amt is not None
            and int(p_amt) >= 0
            and int(a_amt) >= 0
        )
        var_days = (int(a_day) - int(p_day)) if valid_days else None
        var_amt = (int(a_amt) - int(p_amt)) if valid_amounts else None

        item["variance_days"] = var_days
        item["variance_amount_vnd"] = var_amt
        processed_events.append(item)

        if var_days is not None:
            if etype == "delivery":
                delivery_delays.append(var_days)
            elif etype == "inflow":
                inflow_delays.append(var_days)
            elif etype == "payment":
                payment_delays.append(var_days)

        if etype == "inflow":
            if p_amt is not None and int(p_amt) >= 0:
                total_planned_inflow += int(p_amt)
            if a_amt is not None and int(a_amt) >= 0:
                total_actual_inflow += int(a_amt)
        elif etype in ("payment", "other"):
            if p_amt is not None and int(p_amt) >= 0:
                total_planned_outflow += int(p_amt)
            if a_amt is not None and int(a_amt) >= 0:
                total_actual_outflow += int(a_amt)

    baseline_planned_outflow = 0
    baseline_planned_inflow = 0
    if decision:
        for item in decision.get("planned_payment_schedule") or []:
            if (
                isinstance(item, dict)
                and item.get("amount_vnd") is not None
                and int(item.get("amount_vnd")) >= 0
            ):
                baseline_planned_outflow += int(item.get("amount_vnd") or 0)
        for item in decision.get("planned_inflows") or []:
            if (
                isinstance(item, dict)
                and item.get("amount_vnd") is not None
                and int(item.get("amount_vnd")) >= 0
            ):
                baseline_planned_inflow += int(item.get("amount_vnd") or 0)

    inflow_variance = total_actual_inflow - total_planned_inflow
    outflow_variance = total_actual_outflow - total_planned_outflow
    net_planned = total_planned_inflow - total_planned_outflow
    net_actual = total_actual_inflow - total_actual_outflow
    net_variance = net_actual - net_planned

    avg_delivery_delay = round(sum(delivery_delays) / len(delivery_delays), 1) if delivery_delays else None
    avg_inflow_delay = round(sum(inflow_delays) / len(inflow_delays), 1) if inflow_delays else None
    avg_payment_delay = round(sum(payment_delays) / len(payment_delays), 1) if payment_delays else None

    note_parts: List[str] = []
    if not processed_events:
        note_parts.append("Chưa có sự kiện thực tế nào. Hãy ghi nhận từng đợt thanh toán, nhận hàng hoặc tiền sàn về để đối chiếu.")
    else:
        if net_variance < 0:
            note_parts.append(
                f"Cảnh báo dòng tiền ròng hụt {abs(net_variance):,}đ so với kế hoạch đã đối soát"
            )
        elif net_variance > 0:
            note_parts.append(
                f"Dòng tiền ròng thực tế khả quan hơn kế hoạch +{net_variance:,}đ"
            )
        else:
            note_parts.append("Dòng tiền ròng thực tế khớp đúng kế hoạch đã đối soát")

        if total_planned_inflow > 0 or total_actual_inflow > 0:
            note_parts.append(
                f"Thu thực tế {total_actual_inflow:,}đ / kế hoạch {total_planned_inflow:,}đ ({inflow_variance:+,}đ)"
            )
        if total_planned_outflow > 0 or total_actual_outflow > 0:
            note_parts.append(
                f"Chi thực tế {total_actual_outflow:,}đ / kế hoạch {total_planned_outflow:,}đ ({outflow_variance:+,}đ)"
            )
        if avg_delivery_delay is not None and avg_delivery_delay != 0:
            note_parts.append(f"giao hàng {'trễ' if avg_delivery_delay > 0 else 'sớm'} TB {abs(avg_delivery_delay)} ngày")
        if avg_inflow_delay is not None and avg_inflow_delay != 0:
            note_parts.append(f"tiền về {'chậm' if avg_inflow_delay > 0 else 'sớm'} TB {abs(avg_inflow_delay)} ngày")

    summary_note = "; ".join(note_parts) + ". (Số liệu tổng hợp xác định từ sổ đối soát, không phải suy đoán AI)."

    return {
        "decision_id": decision_id,
        "events": processed_events,
        "total_planned_amount_vnd": total_planned_inflow + total_planned_outflow,
        "total_actual_amount_vnd": total_actual_inflow + total_actual_outflow,
        "total_variance_amount_vnd": net_variance,
        "total_events_count": len(processed_events),
        "total_planned_inflow_vnd": total_planned_inflow,
        "total_actual_inflow_vnd": total_actual_inflow,
        "inflow_variance_vnd": inflow_variance,
        "total_planned_outflow_vnd": total_planned_outflow,
        "total_actual_outflow_vnd": total_actual_outflow,
        "outflow_variance_vnd": outflow_variance,
        "net_planned_cashflow_vnd": net_planned,
        "net_actual_cashflow_vnd": net_actual,
        "net_cashflow_variance_vnd": net_variance,
        "baseline_planned_inflow_vnd": baseline_planned_inflow,
        "baseline_planned_outflow_vnd": baseline_planned_outflow,
        "avg_delivery_delay_days": avg_delivery_delay,
        "avg_inflow_delay_days": avg_inflow_delay,
        "avg_payment_delay_days": avg_payment_delay,
        "ai_summary_note": summary_note,
    }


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
