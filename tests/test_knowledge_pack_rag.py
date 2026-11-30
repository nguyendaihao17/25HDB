import pytest
from fastapi.testclient import TestClient

from backend.database.db_manager import DBManager
from backend.main import app
from backend.rag.hybrid_retriever import HybridMarketRetriever
from backend.rag.knowledge_pack import (
    KNOWLEDGE_PACK_RECORDS,
    get_knowledge_pack_status,
    seed_knowledge_pack,
)


def test_seed_knowledge_pack_is_idempotent_and_searchable(tmp_path):
    db_path = str(tmp_path / "kb_test.db")
    test_db = DBManager(db_path=db_path)

    status_before = get_knowledge_pack_status(test_db)
    assert status_before["seeded_records"] == 0
    assert status_before["is_fully_seeded"] is False

    first = seed_knowledge_pack(test_db, embedding_fn=None)
    assert first["inserted_count"] == len(KNOWLEDGE_PACK_RECORDS)
    assert first["seeded_records"] == len(KNOWLEDGE_PACK_RECORDS)
    assert first["is_fully_seeded"] is True

    # Chạy lần 2 không chèn trùng
    second = seed_knowledge_pack(test_db, embedding_fn=None)
    assert second["inserted_count"] == 0
    assert second["seeded_records"] == len(KNOWLEDGE_PACK_RECORDS)

    # Truy vấn Hybrid RAG phải tìm được các chuyên đề mới
    with test_db.transaction() as conn:
        retriever = HybridMarketRetriever(conn, gemini_gateway=None)
        res = retriever.search("Break-even ROAS và phí sàn Shopee TikTok", workspace_id="default", top_k=5)
        assert res["matched_count"] >= 1
        assert any("KB-VN-" in r["record_id"] for r in res["records"])


def test_knowledge_pack_endpoints_dev_mode(monkeypatch):
    monkeypatch.setenv("SUPABASE_AUTH_REQUIRED", "false")
    client = TestClient(app)

    res_status = client.get("/api/rag/knowledge-pack/status")
    assert res_status.status_code == 200
    body = res_status.json()
    assert body["total_records"] == len(KNOWLEDGE_PACK_RECORDS)

    res_seed = client.post("/api/rag/knowledge-pack/seed")
    assert res_seed.status_code == 200
    seed_body = res_seed.json()
    assert seed_body["seeded_records"] == len(KNOWLEDGE_PACK_RECORDS)
    assert seed_body["is_fully_seeded"] is True
