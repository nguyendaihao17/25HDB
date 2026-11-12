-- schema.sql — Cấu trúc cơ sở dữ liệu SQLite cho VIETBIZ GENESIS
-- Bao gồm FTS5 cho tìm kiếm toàn văn (Full-Text Search)

-- Bảng dữ liệu thị trường (chunks cho RAG)
CREATE TABLE IF NOT EXISTS market_chunks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id TEXT NOT NULL,
    document_id TEXT NOT NULL DEFAULT '',
    filename TEXT NOT NULL DEFAULT '',
    page_number INTEGER NOT NULL DEFAULT 1,
    data_label TEXT NOT NULL DEFAULT 'synthetic'
        CHECK(data_label IN ('actual', 'assumption', 'synthetic', 'ai_derived')),
    topic TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    embedding_json TEXT NOT NULL DEFAULT '[]',
    source_ref TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    source_date TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- FTS5 Virtual Table cho tìm kiếm BM25
CREATE VIRTUAL TABLE IF NOT EXISTS market_chunks_fts USING fts5(
    topic,
    content,
    content='market_chunks',
    content_rowid='id'
);

-- Trigger đồng bộ FTS5 khi INSERT
CREATE TRIGGER IF NOT EXISTS market_chunks_ai AFTER INSERT ON market_chunks BEGIN
    INSERT INTO market_chunks_fts(rowid, topic, content) VALUES (new.id, new.topic, new.content);
END;

-- Trigger đồng bộ FTS5 khi DELETE
CREATE TRIGGER IF NOT EXISTS market_chunks_ad AFTER DELETE ON market_chunks BEGIN
    INSERT INTO market_chunks_fts(market_chunks_fts, rowid, topic, content)
        VALUES('delete', old.id, old.topic, old.content);
END;

-- Trigger đồng bộ FTS5 khi UPDATE
CREATE TRIGGER IF NOT EXISTS market_chunks_au AFTER UPDATE ON market_chunks BEGIN
    INSERT INTO market_chunks_fts(market_chunks_fts, rowid, topic, content)
        VALUES('delete', old.id, old.topic, old.content);
    INSERT INTO market_chunks_fts(rowid, topic, content) VALUES (new.id, new.topic, new.content);
END;

-- Bảng báo giá đã trích xuất
CREATE TABLE IF NOT EXISTS quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id TEXT NOT NULL,
    document_name TEXT NOT NULL,
    fields_json TEXT NOT NULL DEFAULT '{}',
    confirmed INTEGER NOT NULL DEFAULT 0,
    cross_check_result TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Bảng nhật ký kiểm toán
CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Index tối ưu truy vấn
CREATE INDEX IF NOT EXISTS idx_chunks_workspace ON market_chunks(workspace_id);
CREATE INDEX IF NOT EXISTS idx_chunks_document ON market_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_quotes_workspace ON quotes(workspace_id);
CREATE INDEX IF NOT EXISTS idx_audit_workspace ON audit_logs(workspace_id);
