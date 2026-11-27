"""
tests/test_quote_data_integrity.py — Kiểm thử Đơn vị Toàn Vẹn Dữ Liệu Báo Giá (Single Source of Truth):
1. Mã báo giá không tồn tại -> 404 có thông báo rõ ràng, không fallback tạo báo giá so sánh giả mạo.
2. Sửa phí / thuế về 0 trong payload tính toán -> kết quả tính toán không đổi (đọc từ snapshot lưu phía server).
3. Lịch thanh toán [[0]] -> HTTP 422 Unprocessable Entity rõ ràng (không văng 500 hay IndexError).
4. Tách bạch dữ liệu mẫu (source='sample') khỏi danh sách báo giá đã xác nhận thật.
5. Tổng thanh toán được tính toán tất định ở server.
"""

import json
import unittest
from fastapi.testclient import TestClient

from backend.main import app
from backend.database.db_manager import db
from backend.engines.quote_validator import compute_quote_hash

client = TestClient(app)


class TestQuoteDataIntegrity(unittest.TestCase):
    def setUp(self):
        self.ws = "default"
        self.headers = {"X-Workspace-Id": self.ws}

    def test_two_nonexistent_quote_ids_return_404_no_comparison(self):
        """(a) Hai mã không tồn tại -> 404 có thông báo rõ, không có kết quả so sánh giả mạo."""
        payload = {
            "quote_ids": ["NON_EXISTENT_QUOTE_ALPHA", "NON_EXISTENT_QUOTE_BETA"]
        }
        res = client.post("/api/compare/suppliers", json=payload, headers=self.headers)
        self.assertEqual(res.status_code, 404)
        err = res.json()
        self.assertIn("detail", err)
        self.assertIn("không tồn tại", err["detail"].lower())

    def test_one_existent_and_one_nonexistent_quote_id_returns_404(self):
        """Nếu 1 trong các mã so sánh không tồn tại -> cũng phải trả về 404 rõ ràng."""
        # Lưu 1 báo giá hợp lệ vào DB
        valid_quote = {
            "quote_id": "TEST-EXISTENT-01",
            "sku": "SKU-EX-01",
            "product_name": "Sản phẩm A",
            "quantity": 1000,
            "unit": "hộp",
            "moq": 1000,
            "base_unit_price_vnd": 50000,
            "shipping_fee_vnd": 1000000,
            "tax_vnd": 5000000,
            "other_cost_vnd": 0,
            "quote_valid_until_day": 30,
            "payment_schedule": [{"day": 0, "amount_vnd": 56000000, "label": "Đợt 1"}],
        }
        h = compute_quote_hash(valid_quote)
        db.save_confirmed_quote("TEST-EXISTENT-01", h, json.dumps(valid_quote), workspace_id=self.ws)

        res = client.post(
            "/api/compare/suppliers",
            json={"quote_ids": ["TEST-EXISTENT-01", "NON_EXISTENT_QUOTE_GAMMA"]},
            headers=self.headers,
        )
        self.assertEqual(res.status_code, 404)
        self.assertIn("không tồn tại", res.json()["detail"].lower())

    def test_tampering_fee_and_tax_to_zero_leaves_calculation_unchanged(self):
        """(b) Xác nhận xong rồi sửa phí/thuế về 0 trong payload -> kết quả tính không đổi (đọc từ server snapshot)."""
        qid = "TEST-INTEGRITY-QUOTE-02"
        # 1. Xác nhận báo giá có phí ship 5.000.000 đ và thuế VAT 2.000.000 đ
        confirm_payload = {
            "quote_id": qid,
            "sku": "SKU-CARTON-SAFE",
            "product_name": "Thùng Carton Tiêu Chuẩn",
            "quantity": 1000,
            "unit": "thùng",
            "moq": 1000,
            "base_unit_price_vnd": 50000,
            "quote_valid_until_day": 30,
            "shipping_fee_vnd": 5000000,
            "tax_vnd": 2000000,
            "other_cost_vnd": 1000000,
            "payment_schedule": [
                {"day": 0, "amount_vnd": 30000000, "label": "Cọc đợt 1"},
                {"day": 14, "amount_vnd": 28000000, "label": "Đợt 2"},
            ],
            "source": "extracted",
        }
        res_confirm = client.post("/api/quotes/confirm", json=confirm_payload, headers=self.headers)
        self.assertEqual(res_confirm.status_code, 200)

        # 2. Gọi /api/morphos/evaluate với payload đã bị client sửa phí và thuế về 0
        tampered_eval_payload = {
            "quote_id": qid,
            "initial_cash_vnd": 100000000,
            "min_reserve_vnd": 5000000,
            "acceptance_day": 0,
            # Can thiệp sửa toàn bộ phí và thuế về 0 trong request payload
            "shipping_fee_vnd": 0,
            "tax_vnd": 0,
            "other_cost_vnd": 0,
            "expected_inflows": [],
        }
        res_eval = client.post("/api/morphos/evaluate", json=tampered_eval_payload, headers=self.headers)
        self.assertEqual(res_eval.status_code, 200)
        data = res_eval.json()

        # Tổng tiền hàng 50tr + phí ship 5tr + thuế 2tr + khác 1tr = 58tr
        self.assertEqual(data["merchandise_subtotal_vnd"], 50000000)
        # Tổng thanh toán theo lịch trả hàng: 58.000.000 đ
        self.assertEqual(data["total_scheduled_payment_vnd"], 58000000)

        # Kiểm tra dòng tiền: ngày 0 chi trả 30tr + 5tr ship + 2tr thuế + 1tr khác = 38tr
        # (hoặc các đợt theo lịch). Số dư cuối kỳ phải phản ánh đúng tổng chi phí thực tế:
        # Tiền ban đầu: 100tr, tổng outflow theo toàn bộ lịch & chi phí về kho: 58tr -> Số dư cuối: 42tr
        timeline = data.get("cashflow_timeline", [])
        self.assertTrue(len(timeline) > 0)
        ending_balance = timeline[-1]["closing_balance_vnd"]
        self.assertEqual(ending_balance, 42000000)

        # Thử lại với trường hợp client KHÔNG gửi lại bất kỳ điều khoản nào (chỉ gửi quote_id + tiền mặt)
        minimal_payload = {
            "quote_id": qid,
            "initial_cash_vnd": 100000000,
            "min_reserve_vnd": 5000000,
        }
        res_minimal = client.post("/api/morphos/evaluate", json=minimal_payload, headers=self.headers)
        self.assertEqual(res_minimal.status_code, 200)
        min_data = res_minimal.json()
        self.assertEqual(min_data["merchandise_subtotal_vnd"], 50000000)
        self.assertEqual(min_data["total_scheduled_payment_vnd"], 58000000)
        self.assertEqual(min_data["cashflow_timeline"][-1]["closing_balance_vnd"], 42000000)

    def test_payment_schedule_invalid_tuple_returns_422(self):
        """(c) Lịch thanh toán [[0]] hoặc malformed tuple -> 422 rõ ràng, không được IndexError."""
        # 1. Payload gửi [[0]] vào /api/quotes/confirm
        bad_schedule_payload = {
            "quote_id": "TEST-BAD-TUPLE-01",
            "sku": "SKU-BAD-TUPLE",
            "quantity": 1000,
            "moq": 1000,
            "base_unit_price_vnd": 50000,
            "quote_valid_until_day": 30,
            "payment_schedule": [[0]],  # Thiếu phần tử amount
        }
        res = client.post("/api/quotes/confirm", json=bad_schedule_payload, headers=self.headers)
        self.assertEqual(res.status_code, 422)
        err_msg = res.json()["detail"][0]["msg"]
        self.assertIn("Mỗi đợt thanh toán", err_msg)

        # 2. Payload gửi [[]] rỗng
        bad_empty_list = {
            "quote_id": "TEST-BAD-TUPLE-02",
            "sku": "SKU-BAD-TUPLE",
            "quantity": 1000,
            "moq": 1000,
            "base_unit_price_vnd": 50000,
            "quote_valid_until_day": 30,
            "payment_schedule": [[]],
        }
        res2 = client.post("/api/quotes/confirm", json=bad_empty_list, headers=self.headers)
        self.assertEqual(res2.status_code, 422)

        # 3. Lịch thanh toán tuple hợp lệ [[0, 50000000]] -> Parse thành công
        valid_tuple_payload = {
            "quote_id": "TEST-VALID-TUPLE-03",
            "sku": "SKU-VALID-TUPLE",
            "quantity": 1000,
            "moq": 1000,
            "base_unit_price_vnd": 50000,
            "quote_valid_until_day": 30,
            "payment_schedule": [[0, 50000000, "Cọc toàn bộ"]],
        }
        res3 = client.post("/api/quotes/confirm", json=valid_tuple_payload, headers=self.headers)
        self.assertEqual(res3.status_code, 200)

    def test_sample_data_segregation_and_labeling(self):
        """Dữ liệu mẫu tách khỏi danh sách báo giá thật, không tự chèn; có nhãn source='sample'."""
        # 1. Danh sách báo giá đã xác nhận thật không bao giờ tự động chèn các báo giá mẫu
        res_confirmed = client.get("/api/quotes/confirmed", headers=self.headers)
        self.assertEqual(res_confirmed.status_code, 200)
        confirmed_ids = {q["quote_id"] for q in res_confirmed.json()}
        sample_ids = {"QUOTE-NAM-LONG-01", "QUOTE-TIEN-PHAT-02", "QUOTE-THANG-LONG-03"}
        self.assertTrue(sample_ids.isdisjoint(confirmed_ids), "Dữ liệu mẫu không được tự chèn vào confirmed quotes")

        # 2. Endpoint /api/quotes/sample trả về danh sách báo giá mẫu có source='sample'
        res_sample = client.get("/api/quotes/sample", headers=self.headers)
        self.assertEqual(res_sample.status_code, 200)
        samples = res_sample.json()
        self.assertTrue(len(samples) >= 3)
        for s in samples:
            self.assertEqual(s["payload"]["source"], "sample")

    def test_total_payment_calculated_on_server(self):
        """Tổng thanh toán được tính ở server từ tiền hàng + phí ship + thuế + chi phí khác."""
        qid = "TEST-SERVER-TOTAL-01"
        payload = {
            "quote_id": qid,
            "sku": "SKU-TOTAL-CALC",
            "quantity": 2000,
            "moq": 500,
            "base_unit_price_vnd": 40000,  # 80.000.000 đ
            "quote_valid_until_day": 30,
            "shipping_fee_vnd": 3000000,   # + 3.000.000 đ
            "tax_vnd": 8000000,            # + 8.000.000 đ
            "other_cost_vnd": 500000,      # +   500.000 đ
            "payment_schedule": [{"day": 0, "amount_vnd": 91500000}],
            # Không gửi total_payment_vnd
        }
        res = client.post("/api/quotes/confirm", json=payload, headers=self.headers)
        self.assertEqual(res.status_code, 200)

        # Đọc snapshot đã lưu trong DB
        snapshot = db.get_confirmed_quote(qid, self.ws)
        self.assertIsNotNone(snapshot)
        saved = json.loads(snapshot["confirmed_payload_json"])
        # Server phải tự tính 2000 * 40k + 3tr + 8tr + 500k = 91.500.000 đ
        self.assertEqual(saved["total_payment_vnd"], 91500000)
        self.assertEqual(saved["source"], "extracted")
        self.assertIsNotNone(saved["confirmed_at"])


if __name__ == "__main__":
    unittest.main()
