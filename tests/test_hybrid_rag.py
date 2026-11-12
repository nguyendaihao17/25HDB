"""
tests/test_hybrid_rag.py — Kiểm thử HybridMarketRetriever (FTS5 BM25 + Gemini Vector Embedding + RRF).
"""

import unittest
from backend.database.db_manager import db
from backend.ai.gemini_gateway import gateway
from backend.rag.hybrid_retriever import HybridMarketRetriever, hybrid_search


class TestHybridMarketRetriever(unittest.TestCase):
    def setUp(self):
        self.conn = db._get_connection()
        self.retriever = HybridMarketRetriever(self.conn, gateway)

    def tearDown(self):
        self.conn.close()

    def test_search_market_rag_b2c_revenue(self):
        """Truy xuất từ khóa quy mô TMĐT 31 tỷ USD."""
        res = self.retriever.search("Doanh thu 31 tỷ", version_id="v1.0-production", top_k=5)
        self.assertEqual(res["evidence_status"], "EVIDENCE_FOUND")
        self.assertGreaterEqual(res["matched_count"], 1)

        # Kiểm tra xem MKT-001 có xuất hiện trong top kết quả không
        record_ids = [r["record_id"] for r in res["records"]]
        self.assertIn("MKT-001", record_ids)

        mkt1 = next(r for r in res["records"] if r["record_id"] == "MKT-001")
        self.assertIn("31 tỷ USD", mkt1["verbatim_quote"])
        self.assertEqual(mkt1["data_label"], "actual")
        self.assertGreater(mkt1["rrf_score"], 0)

    def test_search_market_rag_financial_access_21_pct(self):
        """Truy xuất từ khóa tiếp cận tài chính 21%."""
        res = self.retriever.search("tiếp cận tài chính 21%", version_id="v1.0-production", top_k=5)
        self.assertEqual(res["evidence_status"], "EVIDENCE_FOUND")
        record_ids = [r["record_id"] for r in res["records"]]
        self.assertIn("MKT-003", record_ids)

    def test_search_market_rag_moq_capital_tie_up(self):
        """Truy xuất từ khóa MOQ vốn lưu động."""
        res = self.retriever.search("MOQ vốn lưu động hàng tồn kho", version_id="v1.0-production", top_k=5)
        self.assertEqual(res["evidence_status"], "EVIDENCE_FOUND")
        record_ids = [r["record_id"] for r in res["records"]]
        self.assertIn("MKT-002", record_ids)

    def test_hybrid_search_helper_compatibility(self):
        """Kiểm tra hàm bọc hybrid_search trả về đúng định dạng cho API."""
        chunks = hybrid_search(query="hộp carton 65.000", top_k=3)
        self.assertGreaterEqual(len(chunks), 1)
        self.assertTrue(any("BOX-CARTON-01" in c["content"] or "MKT-004" in c["chunk_id"] for c in chunks))


if __name__ == "__main__":
    unittest.main(verbosity=2)
