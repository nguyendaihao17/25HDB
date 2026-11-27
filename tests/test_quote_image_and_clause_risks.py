"""
tests/test_quote_image_and_clause_risks.py — Kiểm thử Đọc ảnh báo giá và Clause Risks.
Tuân thủ:
- Không gọi Gemini thật, mock gateway.
- Kiểm tra chặt magic bytes (PNG/JPEG/WEBP chấp nhận, SVG/GIF từ chối).
- Giới hạn 5MB và 4096px.
- Xử lý hoàn toàn trong RAM (không ghi file ra đĩa).
- Kiểm tra 6 quy tắc xác định của clause_risks.
"""

import io
import unittest
from unittest.mock import patch, MagicMock
from PIL import Image
from fastapi.testclient import TestClient

from backend.main import app
from backend.ai.gemini_gateway import gateway
from backend.engines.clause_risks import evaluate_clause_risks
from backend.ai.schemas import ExtractedField, RawImageQuoteExtraction, RawPaymentItem

client = TestClient(app)


class TestClauseRisks(unittest.TestCase):
    def test_all_deterministic_rules_triggered_when_missing(self):
        """Khi báo giá trống các điều khoản, cả 4 quy tắc Không thấy đề cập... phải kích hoạt."""
        raw_text = "Báo giá sản phẩm hộp quà"
        fields = {
            "quantity": ExtractedField(field_name="quantity", value=1000),
            "base_unit_price_vnd": ExtractedField(field_name="base_unit_price_vnd", value=50000),
            "quote_valid_until_day": ExtractedField(field_name="quote_valid_until_day", value=2), # <= 3
            "payment_schedule": ExtractedField(
                field_name="payment_schedule",
                value=[{"day": 0, "amount_vnd": 50000000, "label": "Đặt cọc 100%"}],
            ),
        }
        risks = evaluate_clause_risks(raw_text, fields)
        codes = [r.code for r in risks]
        self.assertIn("VAT_NOT_MENTIONED", codes)
        self.assertIn("SHIPPING_NOT_MENTIONED", codes)
        self.assertIn("NO_LATE_DELIVERY_PENALTY", codes)
        self.assertIn("NO_WARRANTY_OR_RETURN", codes)
        self.assertIn("FULL_PREPAYMENT_DAY0", codes)
        self.assertIn("SHORT_VALIDITY", codes)

        # Kiểm tra văn phong 'Không thấy đề cập...'
        vat_risk = next(r for r in risks if r.code == "VAT_NOT_MENTIONED")
        self.assertTrue(vat_risk.message.startswith("Không thấy đề cập"))
        self.assertEqual(vat_risk.severity, "warning")

        day0_risk = next(r for r in risks if r.code == "FULL_PREPAYMENT_DAY0")
        self.assertEqual(day0_risk.severity, "high")

    def test_rules_cleared_when_terms_present(self):
        """Khi có đủ từ khóa và trường thuế/phí, các rủi ro tương ứng không bị kích hoạt."""
        raw_text = (
            "Báo giá đã bao gồm thuế VAT 8%, hóa đơn GTGT đầy đủ.\n"
            "Chi phí vận chuyển giao hàng tận kho nội thành.\n"
            "Điều khoản phạt trễ hạn giao hàng 0.5%/ngày.\n"
            "Chính sách bảo hành và đổi trả hàng lỗi 1 đổi 1 trong 30 ngày.\n"
            "Hiệu lực báo giá: 15 ngày."
        )
        fields = {
            "quantity": ExtractedField(field_name="quantity", value=1000),
            "base_unit_price_vnd": ExtractedField(field_name="base_unit_price_vnd", value=50000),
            "quote_valid_until_day": ExtractedField(field_name="quote_valid_until_day", value=15),
            "tax_vnd": ExtractedField(field_name="tax_vnd", value=4000000),
            "shipping_fee_vnd": ExtractedField(field_name="shipping_fee_vnd", value=2000000),
            "payment_schedule": ExtractedField(
                field_name="payment_schedule",
                value=[
                    {"day": 0, "amount_vnd": 20000000, "label": "Đợt 1"},
                    {"day": 14, "amount_vnd": 30000000, "label": "Đợt 2"},
                ],
            ),
        }
        risks = evaluate_clause_risks(raw_text, fields)
        codes = [r.code for r in risks]
        self.assertNotIn("VAT_NOT_MENTIONED", codes)
        self.assertNotIn("SHIPPING_NOT_MENTIONED", codes)
        self.assertNotIn("NO_LATE_DELIVERY_PENALTY", codes)
        self.assertNotIn("NO_WARRANTY_OR_RETURN", codes)
        self.assertNotIn("FULL_PREPAYMENT_DAY0", codes)
        self.assertNotIn("SHORT_VALIDITY", codes)

    def test_ai_risks_capped_at_five(self):
        """Ghi chú AI tối đa 5 mục có bằng chứng."""
        ai_notes = [f"Ghi chú rủi ro số {i}" for i in range(1, 10)]
        risks = evaluate_clause_risks("Báo giá", {}, ai_risk_notes=ai_notes)
        ai_risks = [r for r in risks if r.source == "ai"]
        self.assertEqual(len(ai_risks), 5)


class TestQuoteImageExtraction(unittest.TestCase):
    def _create_test_image(self, fmt="PNG", size=(200, 200)):
        buf = io.BytesIO()
        img = Image.new("RGB", size, color=(255, 255, 255))
        img.save(buf, format=fmt)
        return buf.getvalue()

    def test_reject_svg_and_xml(self):
        """Từ chối tệp SVG / XML với mã 400."""
        svg_content = b"<svg width='100' height='100'><circle cx='50' cy='50' r='40'/></svg>"
        resp = client.post(
            "/api/quotes/extract-image",
            files={"file": ("fake.svg", svg_content, "image/svg+xml")},
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("Định dạng tệp không được hỗ trợ", resp.json()["detail"])

    def test_reject_gif(self):
        """Từ chối GIF với mã 400."""
        gif_content = b"GIF89a\x01\x00\x01\x00\x80\x00\x00\xff\xff\xff\x00\x00\x00!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;"
        resp = client.post(
            "/api/quotes/extract-image",
            files={"file": ("fake.gif", gif_content, "image/gif")},
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("Định dạng tệp không được hỗ trợ", resp.json()["detail"])

    def test_reject_oversized_file_5mb(self):
        """Từ chối tệp > 5MB với mã 400."""
        big_content = b"\x89PNG\r\n\x1a\n" + b"\x00" * (5 * 1024 * 1024 + 10)
        resp = client.post(
            "/api/quotes/extract-image",
            files={"file": ("oversized.png", big_content, "image/png")},
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("vượt quá 5MB", resp.json()["detail"])

    def test_gemini_unconfigured_returns_503(self):
        """Khi Gemini chưa có key, trả về 503 kèm thông báo tiếng Việt chính xác."""
        png_bytes = self._create_test_image("PNG")
        with patch("backend.main.gateway._client", None), patch("backend.main.gateway.api_key", ""):
            resp = client.post(
                "/api/quotes/extract-image",
                files={"file": ("quote.png", png_bytes, "image/png")},
            )
            self.assertEqual(resp.status_code, 503)
            self.assertEqual(resp.json()["detail"], "Đọc ảnh cần Gemini; hãy dán văn bản")

    def test_successful_mocked_image_extraction(self):
        """Trích xuất thành công khi mock Gemini Multimodal, trả về đầy đủ fields và clause_risks."""
        png_bytes = self._create_test_image("PNG")
        mock_raw = RawImageQuoteExtraction(
            sku="BOX-MOCK-01",
            product_name="Hộp carton in logo",
            quantity=1000,
            unit="hộp",
            moq=1000,
            base_unit_price_vnd=65000,
            quote_valid_until_day=14,
            payment_schedule=[
                RawPaymentItem(day=0, amount_vnd=35000000, label="Đợt 1"),
                RawPaymentItem(day=14, amount_vnd=30000000, label="Đợt 2"),
            ],
            has_vat_clause=False,
            has_shipping_clause=False,
            has_penalty_clause=False,
            has_warranty_clause=False,
            ai_risk_notes=["Báo giá không ghi rõ quy cách sóng hộp"],
        )

        with patch("backend.main.gateway.api_key", "test-key"), \
             patch("backend.main.gateway._client", MagicMock()), \
             patch.object(gateway, "generate_structured_multimodal", return_value=mock_raw):
            resp = client.post(
                "/api/quotes/extract-image",
                files={"file": ("test_quote.png", png_bytes, "image/png")},
            )
            self.assertEqual(resp.status_code, 200)
            data = resp.json()
            fields = data["fields"]
            self.assertEqual(fields["sku"]["value"], "BOX-MOCK-01")
            self.assertEqual(fields["quantity"]["value"], 1000)
            self.assertEqual(fields["base_unit_price_vnd"]["value"], 65000)
            self.assertFalse(fields["sku"]["confirmed"])
            self.assertFalse(fields["quantity"]["confirmed"])
            self.assertTrue(data["cross_check"]["is_consistent"])
            
            # Kiểm tra clause_risks
            risk_codes = [r["code"] for r in data["clause_risks"]]
            self.assertIn("VAT_NOT_MENTIONED", risk_codes)
            self.assertIn("SHIPPING_NOT_MENTIONED", risk_codes)
            self.assertTrue(any(r["source"] == "ai" for r in data["clause_risks"]))

    def test_missing_image_quote_terms_are_not_fabricated(self):
        png_bytes = self._create_test_image("PNG")
        mock_raw = RawImageQuoteExtraction(
            product_name="Hộp carton",
            quantity=1000,
            unit=None,
            base_unit_price_vnd=65000,
            payment_schedule=[
                RawPaymentItem(day=0, amount_vnd=65000000, label="Thanh toán"),
            ],
        )

        with patch("backend.main.gateway.api_key", "test-key"), \
             patch("backend.main.gateway._client", MagicMock()), \
             patch.object(gateway, "generate_structured_multimodal", return_value=mock_raw):
            response = client.post(
                "/api/quotes/extract-image",
                files={"file": ("quote.png", png_bytes, "image/png")},
            )

        self.assertEqual(response.status_code, 200)
        data = response.json()
        fields = data["fields"]
        self.assertNotIn("sku", fields)
        self.assertNotIn("unit", fields)
        self.assertNotIn("moq", fields)
        self.assertNotIn("quote_valid_until_day", fields)
        self.assertEqual(fields["quantity"]["source_snippet"], "1,000")
        self.assertIn("sku", data["missing_required_fields"])
        self.assertIn("moq", data["missing_required_fields"])
        self.assertIn("quote_valid_until_day", data["missing_required_fields"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
