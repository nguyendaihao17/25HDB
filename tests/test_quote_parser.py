"""
tests/test_quote_parser.py — Kiểm thử toàn diện Parser báo giá (Phase 1 / B2, B3, B11).
"""

import time
import unittest
from fastapi.testclient import TestClient

from tests.api_client import TEST_ADMIN_TOKEN
from backend.main import app
from backend.engines.quote_validator import (
    parse_vnd_int,
    parse_vietnamese_currency_vnd,
    extract_quote_fields_rule_based,
    convert_raw_quote_to_fields,
    cross_validate_quote,
)
from backend.ai.schemas import RawImageQuoteExtraction

client = TestClient(app)


class TestQuoteParser(unittest.TestCase):
    def test_parse_vnd_int_variations(self):
        """Hàm parse_vnd_int xử lý 1.000, 1,000, 65.000.000 và từ chối các định dạng mơ hồ/rỗng."""
        self.assertEqual(parse_vnd_int("1.000"), 1000)
        self.assertEqual(parse_vnd_int("1,000"), 1000)
        self.assertEqual(parse_vnd_int("65.000.000"), 65000000)
        self.assertEqual(parse_vnd_int("65,000,000"), 65000000)
        self.assertEqual(parse_vnd_int("65000"), 65000)

        # Từ chối chuỗi rỗng, dấu chấm đơn lẻ hoặc thập phân mơ hồ
        self.assertIsNone(parse_vnd_int(""))
        self.assertIsNone(parse_vnd_int("."))
        self.assertIsNone(parse_vnd_int("   "))
        self.assertIsNone(parse_vnd_int("12.34"))
        self.assertIsNone(parse_vnd_int("12,5"))
        self.assertIsNone(parse_vnd_int("65,000.00"))

    def test_standard_quote_extracts_days_0_and_14(self):
        """Định dạng chuẩn ra đúng ngày 0 và 14 (ngày lấy trọn chữ số, không cụt 1 ký tự)."""
        raw = (
            "Mã SP: BOX-CARTON-E01\n"
            "Sản phẩm: Hộp carton sóng E\n"
            "Số lượng đặt: 1.000 hộp\n"
            "MOQ: 1.000\n"
            "Đơn giá: 65.000 VND\n"
            "Hiệu lực báo giá: Ngày 14\n"
            "Đợt 1 (Ngày 0): 35.000.000 VND đặt cọc\n"
            "Đợt 2: Ngày 14 thanh toán 30.000.000 VND\n"
            "Giá 60.000.000 VND nếu trả ngay\n"
        )
        res = extract_quote_fields_rule_based(raw)
        self.assertEqual(res.fields["quote_valid_until_day"].value, 14)
        sched = res.fields["payment_schedule"].value
        self.assertEqual(len(sched), 2)
        self.assertEqual(sched[0]["day"], 0)
        self.assertEqual(sched[0]["amount_vnd"], 35000000)
        self.assertEqual(sched[1]["day"], 14)
        self.assertEqual(sched[1]["amount_vnd"], 30000000)

    def test_spot_price_line_does_not_become_unit_price(self):
        """Dòng 'Giá 60.000.000 VND nếu trả ngay' không thành đơn giá mà tách thành spot_total_price_vnd."""
        raw = (
            "Mã SP: BOX-01\n"
            "Sản phẩm: Hộp quà\n"
            "Số lượng đặt: 1,000 hộp\n"
            "MOQ: 1000\n"
            "Đơn giá: 65.000 VND\n"
            "Hiệu lực: Ngày 14\n"
            "Đợt 1 (Ngày 0): 35.000.000 VND\n"
            "Đợt 2 (Ngày 14): 30.000.000 VND\n"
            "Giá 60.000.000 VND nếu trả ngay\n"
        )
        res = extract_quote_fields_rule_based(raw)
        self.assertEqual(res.fields["base_unit_price_vnd"].value, 65000)
        self.assertIn("spot_total_price_vnd", res.fields)
        self.assertEqual(res.fields["spot_total_price_vnd"].value, 60000000)

    def test_malformed_quantity_marks_missing_not_500(self):
        """'Số lượng đặt: .' -> trường thiếu (missing_required_fields), không gây lỗi 500."""
        raw = (
            "Mã SP: BOX-01\n"
            "Số lượng đặt: .\n"
            "Đơn giá: 65.000 VND\n"
        )
        res = extract_quote_fields_rule_based(raw)
        self.assertNotIn("quantity", res.fields)
        self.assertIn("quantity", res.missing_required_fields)

        # Test qua endpoint REST API
        resp = client.post("/api/quotes/extract", json={"raw_text": raw})
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertIn("quantity", data["missing_required_fields"])

    def test_pathological_4kb_text_processes_in_less_than_half_second(self):
        """Chuỗi bệnh lý 4KB xử lý < 0.5s (chống ReDoS)."""
        # Tạo chuỗi 4KB gồm nhiều dòng phức tạp không khớp hoặc lặp lại
        pathological_line = "Đợt 1 : : : Ngày ????????????????? 9999999999999999999999999 VND VND VND ??? \n"
        raw_4kb = pathological_line * (4096 // len(pathological_line) + 2)
        raw_4kb = raw_4kb[:4096]

        t0 = time.perf_counter()
        res = extract_quote_fields_rule_based(raw_4kb)
        elapsed = time.perf_counter() - t0

        self.assertLess(elapsed, 0.5, f"Quá trình xử lý mất {elapsed:.4f}s, vượt quá 0.5s")

    def test_audit_actor_is_rule_parser(self):
        """Kiểm tra actor khi gọi /api/quotes/extract được ghi nhận là RULE_PARSER."""
        raw = "Mã SP: BOX-TEST\nĐơn giá: 50.000 VND\n"
        resp = client.post("/api/quotes/extract", json={"raw_text": raw})
        self.assertEqual(resp.status_code, 200)

        # Lấy sự kiện audit mới nhất
        audit_res = client.get("/api/audit/events?limit=5", headers={"X-Admin-Token": TEST_ADMIN_TOKEN})
        self.assertEqual(audit_res.status_code, 200)
        events = audit_res.json()
        latest_extract = next((e for e in events if e.get("action_type") == "EXTRACT_QUOTE_FIELDS"), None)
        self.assertIsNotNone(latest_extract)
        self.assertEqual(latest_extract.get("actor"), "RULE_PARSER")

    def test_zalo_informal_quote_extraction(self):
        """Bóc tách câu báo giá tự do kiểu Zalo: 1000 hộp, 65k/cái, cọc 35tr, 30tr sau 14 ngày."""
        raw_zalo = "bên em báo 1000 hộp carton sóng E giá 65k/cái, cọc 35tr ngày 0, còn lại 30tr trả sau 14 ngày"
        resp = client.post("/api/quotes/extract", json={"raw_text": raw_zalo, "document_name": "Tin nhắn Zalo xưởng"})
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        fields = data["fields"]

        # Kiểm tra các trường cốt lõi
        self.assertIn("quantity", fields)
        self.assertEqual(fields["quantity"]["value"], 1000)
        self.assertIn("base_unit_price_vnd", fields)
        self.assertEqual(fields["base_unit_price_vnd"]["value"], 65000)
        self.assertIn("payment_schedule", fields)
        sched = fields["payment_schedule"]["value"]
        self.assertEqual(len(sched), 2)
        self.assertEqual(sched[0]["day"], 0)
        self.assertEqual(sched[0]["amount_vnd"], 35000000)
        self.assertEqual(sched[1]["day"], 14)
        self.assertEqual(sched[1]["amount_vnd"], 30000000)

        # Mọi trường AI trích xuất BẮT BUỘC có confirmed=False
        for f_name, f_obj in fields.items():
            self.assertFalse(f_obj["confirmed"], f"Trường {f_name} phải có confirmed=False")

        # Kiểm tra chéo số học: 1000 x 65k = 65tr; cọc 35tr + 30tr = 65tr
        cross = data.get("cross_check")
        self.assertIsNotNone(cross)
        self.assertTrue(cross["is_consistent"])
        self.assertEqual(cross["discrepancy_vnd"], 0)
        self.assertNotIn("sku", fields)
        self.assertNotIn("moq", fields)
        self.assertNotIn("quote_valid_until_day", fields)
        self.assertIn("sku", data["missing_required_fields"])
        self.assertIn("moq", data["missing_required_fields"])
        self.assertIn("quote_valid_until_day", data["missing_required_fields"])

    def test_text_extraction_does_not_invent_sku_moq_or_expiry(self):
        raw = "1000 hộp carton giá 65k/cái"
        result = extract_quote_fields_rule_based(raw)

        self.assertNotIn("sku", result.fields)
        self.assertNotIn("moq", result.fields)
        self.assertNotIn("quote_valid_until_day", result.fields)
        self.assertIn("unit", result.fields)
        self.assertIn("sku", result.missing_required_fields)
        self.assertIn("moq", result.missing_required_fields)
        self.assertIn("quote_valid_until_day", result.missing_required_fields)

    def test_image_extraction_conversion_keeps_unspecified_fields_empty(self):
        raw = RawImageQuoteExtraction(
            product_name="Hộp carton",
            quantity=1000,
            base_unit_price_vnd=65000,
        )
        fields = convert_raw_quote_to_fields(raw)

        self.assertNotIn("sku", fields)
        self.assertNotIn("moq", fields)
        self.assertNotIn("quote_valid_until_day", fields)
        self.assertNotIn("unit", fields)
        self.assertEqual(fields["quantity"].source_snippet, "1,000")

    def test_quote_confirmation_requires_explicit_validity(self):
        payload = {
            "quote_id": "QUOTE-MISSING-VALIDITY",
            "sku": "BOX-01",
            "quantity": 1000,
            "moq": 1000,
            "base_unit_price_vnd": 65000,
            "payment_schedule": [{"day": 0, "amount_vnd": 65000000}],
        }

        response = client.post("/api/quotes/confirm", json=payload)

        self.assertEqual(response.status_code, 422)

    def test_parse_vietnamese_currency_slang_deterministic(self):
        """Tiền lóng Việt Nam ('lít' = 100k, 'cành'/'k' = 1k, 'củ'/'tr' = 1M) phải quy đổi chính xác."""
        self.assertEqual(parse_vietnamese_currency_vnd("1 lít"), 100_000)
        self.assertEqual(parse_vietnamese_currency_vnd("2,5 lít"), 250_000)
        self.assertEqual(parse_vietnamese_currency_vnd("50 cành"), 50_000)
        self.assertEqual(parse_vietnamese_currency_vnd("65k"), 65_000)
        self.assertEqual(parse_vietnamese_currency_vnd("1,5tr"), 1_500_000)
        self.assertEqual(parse_vietnamese_currency_vnd("30 củ"), 30_000_000)
        self.assertEqual(parse_vietnamese_currency_vnd("1.2 tỷ"), 1_200_000_000)
        self.assertEqual(parse_vietnamese_currency_vnd("65.000 VND"), 65_000)
        self.assertIsNone(parse_vietnamese_currency_vnd(""))
        self.assertIsNone(parse_vietnamese_currency_vnd("12.34"))

    def test_zalo_slang_lit_and_cu_extraction(self):
        """Báo giá có 'lít' và 'củ' phải ra 200.000 đ/sp và 35.000.000 đ cọc, không bị lệch 100 lần."""
        raw = "báo 300 hộp carton giá 2 lít/cái, cọc 35 củ ngày 0, còn lại 25tr trả sau 14 ngày"
        res = extract_quote_fields_rule_based(raw)
        self.assertEqual(res.fields["base_unit_price_vnd"].value, 200_000)
        sched = res.fields["payment_schedule"].value
        self.assertEqual(sched[0]["amount_vnd"], 35_000_000)
        self.assertEqual(sched[1]["amount_vnd"], 25_000_000)


if __name__ == "__main__":
    unittest.main()
