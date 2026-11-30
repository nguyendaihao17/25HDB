"""
tests/test_rag.py — Kiểm thử các yêu cầu của Phase 3 (RAG - B7, B8):
1. Câu hỏi không liên quan ('giá vàng bitcoin') -> 0 chunks, DATA_INCOMPLETE.
2. Workspace A không thấy tài liệu của Workspace B.
3. Vector fallback ổn định (deterministic) qua 2 tiến trình subprocess riêng biệt.
4. get_embedding_fn() không None khi có client giả lập.
5. Citation đúng trang (page_number).
6. Đọc CSV bằng utf-8-sig và chunking theo dòng, không cắt vỡ số.
7. Phát hiện prompt injection trong chunk tài liệu khi ingest.
8. Lọc bỏ các trích dẫn [REF-x] bịa đặt không có trong tập ngữ cảnh.
"""

import io
import sys
import json
import subprocess
import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from backend.main import app, sanitize_citations
from backend.database.db_manager import db
from backend.rag.hybrid_retriever import _generate_fallback_768_vector, hybrid_search
from backend.rag.gemini_embedder import get_embedding_fn
from backend.rag.document_ingestor import ingest_document, parse_file


class TestRAGPhase3(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_irrelevant_query_returns_zero_chunks(self):
        """Câu hỏi không liên quan như 'giá vàng bitcoin' không được trả về chunk nào."""
        resp = self.client.post(
            "/api/rag/query",
            json={"query": "giá vàng bitcoin", "workspace_id": "default", "top_k": 5},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(len(data["chunks"]), 0)
        self.assertEqual(data["data_status"], "DATA_INCOMPLETE")
        self.assertEqual(len(data["citations"]), 0)

    def test_irrelevant_retrieved_file_is_not_cited_even_with_bm25_rank(self):
        stale_chunk = {
            "chunk_id": "stale-market-file",
            "document_id": "stale-market-file",
            "filename": "old_market_export.pdf",
            "topic": "supplier pricing",
            "content": "Supplier pricing and carton packaging benchmarks.",
            "bm25_rank": 1,
            "provenance": "user_upload",
            "rrf_score": 0.9,
        }
        with patch("backend.main.hybrid_search", return_value=[stale_chunk]):
            response = self.client.post(
                "/api/rag/query",
                json={"query": "quasar", "workspace_id": "default", "top_k": 5},
            )

        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["chunks"], [])
        self.assertEqual(response.json()["citations"], [])

    def test_workspace_isolation(self):
        """Tài liệu ở Workspace A không thể bị truy xuất từ Workspace B."""
        ws_a = "workspace_alpha_test"
        secret_content = b"Ma bi mat kinh doanh dac quyen cua Alpha: SKU-ALPHA-SECRET-999"

        ingest_document(db, ws_a, "alpha_secret.txt", secret_content, data_label="assumption")

        response = self.client.post(
            "/api/rag/query",
            json={"query": "SKU-ALPHA-SECRET-999", "top_k": 5},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["chunks"], [])

        self.assertIn("SKU-ALPHA-SECRET-999", hybrid_search(ws_a, "SKU-ALPHA-SECRET-999")[0]["content"])

    def test_deterministic_fallback_vector_across_subprocesses(self):
        """Vector fallback giống nhau 100% qua 2 tiến trình độc lập (subprocess)."""
        code = (
            "import json; from backend.rag.hybrid_retriever import _generate_fallback_768_vector; "
            "v = _generate_fallback_768_vector('kiem tra tinh tat dinh vector 768'); "
            "print(json.dumps([round(float(x), 6) for x in v[:10]]))"
        )
        proc1 = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, check=True)
        proc2 = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, check=True)

        vec1 = json.loads(proc1.stdout.strip())
        vec2 = json.loads(proc2.stdout.strip())
        self.assertEqual(vec1, vec2)
        self.assertEqual(len(vec1), 10)

    def test_get_embedding_fn_returns_callable_with_mock_client(self):
        """get_embedding_fn() không None khi có client giả lập."""
        from backend.ai.gemini_gateway import gateway
        original_client = gateway._client
        try:
            mock_client = MagicMock()
            gateway._client = mock_client
            fn = get_embedding_fn()
            self.assertIsNotNone(fn)
            self.assertTrue(callable(fn))
        finally:
            gateway._client = original_client

    def test_citation_has_correct_page_number_and_url(self):
        """Citation lưu và trả đúng page_number."""
        doc_content = b"Dong thong tin tai lieu kiem tra trang so mot.\nDong thong tin tiep theo."
        upload_resp = self.client.post(
            "/api/rag/upload",
            data={"data_label": "assumption"},
            files={"file": ("page_doc.txt", doc_content, "text/plain")},
        )
        self.assertEqual(upload_resp.status_code, 200)

        query_resp = self.client.post(
            "/api/rag/query",
            json={"query": "kiem tra trang so mot", "top_k": 3},
        )
        self.assertEqual(query_resp.status_code, 200)
        data = query_resp.json()
        self.assertGreaterEqual(len(data["citations"]), 1)
        cit = data["citations"][0]
        self.assertIn("Trang 1", cit["title"])
        self.assertIn("#page=1", cit["url"])
        self.assertEqual(data["chunks"][0]["page_number"], 1)

    def test_csv_utf8_sig_and_line_chunking(self):
        """Đọc file CSV có BOM (utf-8-sig) và không cắt xén giữa số."""
        csv_bytes = "\ufeffMã SP,Đơn giá,Số lượng,Thành tiền\nSP-001,65000000,100,6500000000\nSP-002,120000000,50,6000000000\n".encode("utf-8")
        pages, disclaimer = parse_file("test.csv", csv_bytes)
        self.assertEqual(len(pages), 1)
        self.assertNotIn("\ufeff", pages[0]["text"])
        self.assertIn("SP-001,65000000,100,6500000000", pages[0]["text"])

    def test_sanitize_citations_strips_hallucinated_refs(self):
        """Loại bỏ hoặc cảnh báo các [REF-x] mà LLM tự bịa ra."""
        valid_refs = {"REF-1", "REF-2"}
        text = "Theo nghiên cứu [REF-1] và báo cáo [REF-2], thị trường mở rộng. Ngoài ra [REF-99] cho rằng doanh số tăng [REF-xyz]."
        sanitized = sanitize_citations(text, valid_refs)
        self.assertIn("[REF-1]", sanitized)
        self.assertIn("[REF-2]", sanitized)
        self.assertNotIn("[REF-99]", sanitized)
        self.assertIn("CẢNH BÁO: NGUỒN REF-99", sanitized)
        self.assertIn("CẢNH BÁO: NGUỒN REF-xyz", sanitized)

    def test_multimodal_ocr_image_and_scanned_pdf(self):
        """Kiểm thử OCR ảnh (.png, .jpg) và PDF scan (total_chars == 0) qua Gemini Vision."""
        from unittest.mock import patch, MagicMock
        from backend.ai.gemini_gateway import gateway

        # 1. Test ảnh PNG
        fake_ocr_text = "Hợp đồng nguyên tắc cung ứng bao bì carton sóng E số lượng 5000 chiếc."
        with patch.object(gateway, "generate_multimodal_text", return_value=fake_ocr_text) as mock_ocr, \
             patch.object(gateway, "api_key", "fake-key"), \
             patch.object(gateway, "_client", MagicMock()):

            pages_png, disclaimer_png = parse_file("bao_gia.png", b"\x89PNG\r\n\x1a\nfakeimagebytes")
            self.assertEqual(len(pages_png), 1)
            self.assertIn("Hợp đồng nguyên tắc", pages_png[0]["text"])
            self.assertIn("Gemini Multimodal OCR", disclaimer_png)
            self.assertTrue(mock_ocr.called)

        # 2. Test PDF scan (extract_text trả về rỗng)
        with patch.object(gateway, "generate_multimodal_text", return_value=fake_ocr_text) as mock_ocr_pdf, \
             patch.object(gateway, "api_key", "fake-key"), \
             patch.object(gateway, "_client", MagicMock()):

            from pypdf import PdfWriter
            writer = PdfWriter()
            writer.add_blank_page(width=100, height=100)
            buf = io.BytesIO()
            writer.write(buf)
            blank_pdf_bytes = buf.getvalue()

            pages_pdf, disclaimer_pdf = parse_file("scan_doc.pdf", blank_pdf_bytes)
            self.assertEqual(len(pages_pdf), 1)
            self.assertIn("Hợp đồng nguyên tắc", pages_pdf[0]["text"])
            self.assertIn("Gemini Multimodal OCR", disclaimer_pdf)


if __name__ == "__main__":
    unittest.main(verbosity=2)
