-- schema.sql — Cấu trúc cơ sở dữ liệu SQLite cho VIETBIZ GENESIS
-- Chế độ Write-Ahead Logging (WAL) và ràng buộc khóa ngoại (Foreign Keys)
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- 1. BẢNG DỮ LIỆU THỊ TRƯỜNG (MARKET CHUNKS) CHO HYBRID RAG
CREATE TABLE IF NOT EXISTS market_chunks (
    rowid INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id TEXT UNIQUE NOT NULL,
    version_id TEXT NOT NULL,
    workspace_id TEXT DEFAULT 'default',
    topic TEXT NOT NULL,
    metric TEXT NOT NULL,
    content_text TEXT NOT NULL,
    unit TEXT NOT NULL,
    period TEXT,
    region TEXT,
    source_ref TEXT NOT NULL,
    source_url TEXT NOT NULL,
    source_date TEXT NOT NULL,
    data_label TEXT CHECK(data_label IN ('actual', 'assumption', 'synthetic')) NOT NULL,
    provenance TEXT DEFAULT 'user_upload',
    page_number INTEGER DEFAULT 1,
    embedding_model TEXT,
    security_flags TEXT,
    embedding_json TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. FTS5 VIRTUAL TABLE CHO TÌM KIẾM TỪ VỰNG BM25 (EXTERNAL CONTENT TABLE)
CREATE VIRTUAL TABLE IF NOT EXISTS market_chunks_fts USING fts5(
    topic, metric, content_text, region, source_ref,
    content='market_chunks', content_rowid='rowid'
);

-- Trigger đồng bộ FTS5 khi INSERT
CREATE TRIGGER IF NOT EXISTS market_chunks_ai AFTER INSERT ON market_chunks BEGIN
    INSERT INTO market_chunks_fts(rowid, topic, metric, content_text, region, source_ref)
    VALUES (new.rowid, new.topic, new.metric, new.content_text, new.region, new.source_ref);
END;

-- Trigger đồng bộ FTS5 khi DELETE
CREATE TRIGGER IF NOT EXISTS market_chunks_ad AFTER DELETE ON market_chunks BEGIN
    INSERT INTO market_chunks_fts(market_chunks_fts, rowid, topic, metric, content_text, region, source_ref)
    VALUES('delete', old.rowid, old.topic, old.metric, old.content_text, old.region, old.source_ref);
END;

-- Trigger đồng bộ FTS5 khi UPDATE
CREATE TRIGGER IF NOT EXISTS market_chunks_au AFTER UPDATE ON market_chunks BEGIN
    INSERT INTO market_chunks_fts(market_chunks_fts, rowid, topic, metric, content_text, region, source_ref)
    VALUES('delete', old.rowid, old.topic, old.metric, old.content_text, old.region, old.source_ref);
    INSERT INTO market_chunks_fts(rowid, topic, metric, content_text, region, source_ref)
    VALUES (new.rowid, new.topic, new.metric, new.content_text, new.region, new.source_ref);
END;

-- 3. BẢNG TELEMETRY QUÁ TRÌNH TRÍCH XUẤT VÀ CON NGƯỜI XÁC NHẬN BÁO GIÁ
CREATE TABLE IF NOT EXISTS extraction_telemetry (
    telemetry_id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'default',
    quote_id TEXT NOT NULL,
    model_id TEXT NOT NULL,
    ai_suggested_json TEXT NOT NULL,
    user_confirmed_json TEXT NOT NULL,
    edited_fields_count INTEGER NOT NULL,
    time_to_confirm_ms INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. BẢNG NHẬT KÝ KIỂM TOÁN BẤT BIẾN (AUDIT EVENTS - APPEND ONLY)
CREATE TABLE IF NOT EXISTS audit_events (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT UNIQUE NOT NULL,
    actor TEXT NOT NULL, -- 'USER' | 'GEMINI_AI' | 'MORPHOS_ENGINE' | 'MCP_SERVER' | 'RULE_PARSER'
    action_type TEXT NOT NULL,
    payload_summary TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Triggers ngăn chặn UPDATE và DELETE trên audit_events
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

-- 5. BẢNG SNAPSHOT BÁO GIÁ ĐÃ XÁC NHẬN (HUMAN-IN-THE-LOOP CONFIRMATION)
CREATE TABLE IF NOT EXISTS confirmed_quotes (
    quote_id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'default',
    content_hash TEXT NOT NULL,
    confirmed_payload_json TEXT NOT NULL,
    confirmed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. BẢNG BỐI CẢNH DOANH NGHIỆP (BUSINESS CONTEXT) THEO WORKSPACE
CREATE TABLE IF NOT EXISTS business_context (
    workspace_id TEXT PRIMARY KEY,
    initial_cash_vnd INTEGER NOT NULL CHECK (initial_cash_vnd >= 0),
    min_reserve_vnd INTEGER NOT NULL CHECK (min_reserve_vnd >= 0),
    expected_inflows_json TEXT NOT NULL DEFAULT '[]',
    fixed_costs_json TEXT NOT NULL DEFAULT '[]',
    purchase_outflows_json TEXT NOT NULL DEFAULT '[]',
    short_term_loan_rate_annual REAL NOT NULL DEFAULT 0.09 CHECK (short_term_loan_rate_annual >= 0.0),
    platform_settlement_delay_days INTEGER NOT NULL DEFAULT 7 CHECK (platform_settlement_delay_days >= 0),
    target_retail_price_vnd INTEGER CHECK (target_retail_price_vnd IS NULL OR target_retail_price_vnd >= 0),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Index tối ưu truy vấn
CREATE INDEX IF NOT EXISTS idx_chunks_version ON market_chunks(version_id);
CREATE INDEX IF NOT EXISTS idx_chunks_record ON market_chunks(record_id);

-- 1B. SỐ LIỆU THỊ TRƯỜNG ĐÃ CHUẨN HÓA TỪ CSV/XLSX VÀ CÁC KẾT NỐI ĐƯỢC ỦY QUYỀN
CREATE TABLE IF NOT EXISTS market_observations (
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
    period TEXT NOT NULL DEFAULT '',
    category_l1 TEXT NOT NULL DEFAULT '',
    category_l2 TEXT NOT NULL DEFAULT '',
    shop_id TEXT NOT NULL DEFAULT '',
    units INTEGER NOT NULL DEFAULT 0 CHECK(units >= 0),
    source TEXT NOT NULL DEFAULT 'manual' CHECK(source IN ('kalodata', 'shopee', 'tiktok', 'manual')),
    quality_flags_json TEXT NOT NULL DEFAULT '[]',
    imported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(workspace_id, observation_key)
);

CREATE TABLE IF NOT EXISTS market_category_aliases (
    alias_key TEXT PRIMARY KEY,
    canonical_name TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_market_observations_metric_period
    ON market_observations(workspace_id, metric, period_granularity, period_start);
CREATE INDEX IF NOT EXISTS idx_market_observations_dimensions
    ON market_observations(workspace_id, platform, category, region);
CREATE VIEW IF NOT EXISTS market_observations_valid AS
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
CREATE INDEX IF NOT EXISTS idx_telemetry_quote ON extraction_telemetry(quote_id);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_events(actor);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_events(action_type);
CREATE INDEX IF NOT EXISTS idx_confirmed_quote_hash ON confirmed_quotes(content_hash);
CREATE INDEX IF NOT EXISTS idx_business_context_ws ON business_context(workspace_id);

-- 7. BẢNG HỒ SƠ QUYẾT ĐỊNH (DECISION RECORDS)
CREATE TABLE IF NOT EXISTS decision_records (
    decision_id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'default',
    quote_id TEXT NOT NULL,
    order_date_day INTEGER NOT NULL,  -- relative day offset from quote acceptance
    planned_payment_schedule_json TEXT NOT NULL DEFAULT '[]',
    planned_inflows_json TEXT NOT NULL DEFAULT '[]',
    morphos_result_snapshot_json TEXT,  -- snapshot of MORPHOS result at decision time
    morphos_status TEXT,  -- CONDITIONAL | REJECTED | DATA_INCOMPLETE
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 8. BẢNG SỰ KIỆN THỰC TẾ (ACTUAL EVENTS)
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

-- 9. LỊCH SỬ TRAO ĐỔI CỐ VẤN AI THEO WORKSPACE
CREATE TABLE IF NOT EXISTS advisor_chat_conversations (
    conversation_id TEXT NOT NULL,
    workspace_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT 'Cuộc trò chuyện mới',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, conversation_id)
);

CREATE TABLE IF NOT EXISTS advisor_chat_turns (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    turn_id TEXT NOT NULL UNIQUE,
    workspace_id TEXT NOT NULL,
    conversation_id TEXT NOT NULL DEFAULT 'legacy',
    question TEXT NOT NULL,
    context_json TEXT NOT NULL DEFAULT '{}',
    reply_json TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_advisor_chat_turns_workspace_seq
    ON advisor_chat_turns(workspace_id, seq);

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
