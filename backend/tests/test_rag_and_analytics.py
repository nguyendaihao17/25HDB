"""
Kiểm thử dịch vụ RAG, Ingestion tệp (TXT, CSV, PDF), MCP và Biểu đồ Xác định.
"""

import unittest
import io
from pypdf import PdfWriter
from backend.app.services.rag_service import rag_store
from backend.app.services.mcp_service import mcp_manager
from backend.app.services.analytics_service import (
    get_vietnam_ecommerce_growth_chart,
    generate_morphos_cashflow_chart,
)
from backend.app.services.gemini_adapter import gemini_adapter


class TestRAGAndAnalytics(unittest.TestCase):

    def setUp(self):
        self.workspace_a = "test_workspace_alpha"
        self.workspace_b = "test_workspace_beta"

    def test_01_ingest_txt_and_csv(self):
        """Kiểm tra nạp tệp TXT và CSV, chia đoạn và tạo metadata."""
        txt_content = "Hợp đồng cung cấp thùng carton 3 lớp sóng B. SKU: CT-01. Đơn giá: 15.000 VND/thùng. MOQ: 500 thùng.".encode("utf-8")
        res_txt = rag_store.ingest_document(
            workspace_id=self.workspace_a,
            filename="hop_dong_thung.txt",
            content_bytes=txt_content,
        )
        self.assertEqual(res_txt["filename"], "hop_dong_thung.txt")
        self.assertTrue(res_txt["chunks_created"] >= 1)

        csv_content = "SKU,Product,Price,MOQ\nBOX-A,Carton A,12000,1000\nBOX-B,Carton B,18000,500".encode("utf-8")
        res_csv = rag_store.ingest_document(
            workspace_id=self.workspace_a,
            filename="bang_gia.csv",
            content_bytes=csv_content,
        )
        self.assertEqual(res_csv["filename"], "bang_gia.csv")
        self.assertIn("CSV", res_csv["disclaimer"])

    def test_02_ingest_pdf_readable(self):
        """Kiểm tra nạp tệp PDF có text layer hợp lệ."""
        # Tạo PDF hợp lệ bằng PdfWriter
        writer = PdfWriter()
        writer.add_blank_page(width=200, height=200)
        pdf_bytes_io = io.BytesIO()
        writer.write(pdf_bytes_io)
        pdf_bytes = pdf_bytes_io.getvalue()

        res_pdf = rag_store.ingest_document(
            workspace_id=self.workspace_a,
            filename="tai_lieu_mau.pdf",
            content_bytes=pdf_bytes,
        )
        self.assertEqual(res_pdf["filename"], "tai_lieu_mau.pdf")
        self.assertEqual(res_pdf["page_count"], 1)

    def test_03_rag_retrieval_and_workspace_isolation(self):
        """Kiểm tra RAG chỉ trả về tài liệu thuộc đúng workspace."""
        # Nạp dữ liệu vào workspace B
        secret_content = "Bí mật dòng tiền Shop Beta: Lợi nhuận ròng 300 triệu tháng 10.".encode("utf-8")
        rag_store.ingest_document(
            workspace_id=self.workspace_b,
            filename="tai_chinh_beta.txt",
            content_bytes=secret_content,
        )

        # Workspace A tìm kiếm -> Không được thấy của Workspace B
        matches_a = rag_store.search_chunks(workspace_id=self.workspace_a, query="Lợi nhuận ròng Shop Beta")
        for m in matches_a:
            self.assertNotEqual(m["filename"], "tai_chinh_beta.txt")

        # Workspace B tìm kiếm -> Thấy đúng tài liệu của mình
        matches_b = rag_store.search_chunks(workspace_id=self.workspace_b, query="Lợi nhuận ròng Shop Beta")
        self.assertTrue(any(m["filename"] == "tai_chinh_beta.txt" for m in matches_b))

    def test_04_data_incomplete_when_no_evidence(self):
        """Kiểm tra trả về DATA_INCOMPLETE khi không có tài liệu bằng chứng liên quan."""
        empty_res = gemini_adapter.generate_rag_answer(
            query="Giá vàng thế giới hôm nay bao nhiêu?",
            retrieved_chunks=[],
            workspace_id="empty_workspace",
        )
        self.assertEqual(empty_res["data_status"].value, "DATA_INCOMPLETE")
        self.assertIn("DATA_INCOMPLETE", empty_res["reply"])
        self.assertIn("Việc cần xác minh tiếp theo", empty_res["reply"])

    def test_05_mcp_status_unconfigured(self):
        """Kiểm tra MCP khi chưa cấu hình phải trả trạng thái 'MCP chưa kết nối' trung thực."""
        mcp_st = mcp_manager.get_status()
        self.assertFalse(mcp_st["mcp_connected"])
        self.assertEqual(mcp_st["status"], "MCP chưa kết nối")

    def test_06_deterministic_charts_structure(self):
        """Kiểm tra tính toàn vẹn của biểu đồ xác định từ backend."""
        chart = get_vietnam_ecommerce_growth_chart()
        self.assertEqual(chart["chart_id"], "chart_ecommerce_growth_vn")
        self.assertIn("Bộ Công Thương", chart["source_ref"])
        self.assertEqual(chart["unit"], "Tỷ USD")
        self.assertTrue(len(chart["data_points"]) >= 5)
        self.assertTrue(len(chart["data_table"]) >= 5)

        # Kiểm tra biểu đồ MORPHOS
        sample_timeline = [
            {"day": 0, "closing_balance_vnd": 80000000, "total_outflow_vnd": 0, "total_inflow_vnd": 0, "is_negative": False},
            {"day": 14, "closing_balance_vnd": 20000000, "total_outflow_vnd": 60000000, "total_inflow_vnd": 0, "is_negative": False},
        ]
        morphos_chart = generate_morphos_cashflow_chart(sample_timeline)
        self.assertEqual(morphos_chart["chart_id"], "chart_morphos_cashflow_timeline")
        self.assertEqual(morphos_chart["unit"], "VND nguyên đồng")
        self.assertEqual(len(morphos_chart["data_points"]), 2)


if __name__ == "__main__":
    unittest.main()
