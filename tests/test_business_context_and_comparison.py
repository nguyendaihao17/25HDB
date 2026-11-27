"""
tests/test_business_context_and_comparison.py — Kiểm thử Trụ cột Dữ liệu Thực:
1. Bối cảnh doanh nghiệp (BusinessContext CRUD, validation bounds, workspace isolation).
2. So sánh nhiều NCC (2–5 báo giá, landed cost, MORPHOS evaluation, deterministic ranking).
3. Hiệu quả kinh doanh & Số lượng tối ưu (Unit economics, breakeven, payback, sensitivity -30% velocity / -10% price).
4. Phân tích ngách tùy chỉnh (score_niche_candidate từ dữ liệu thực).
"""

import json
import unittest
from fastapi.testclient import TestClient

from backend.main import app
from backend.database.db_manager import db
from backend.engines.quote_validator import compute_quote_hash

client = TestClient(app)


class TestBusinessContextAndComparison(unittest.TestCase):
    @classmethod
    def tearDownClass(cls):
        db.execute("DELETE FROM business_context WHERE workspace_id = ?", ("default",))

    def setUp(self):
        self.ws = "default"
        self.headers = {"X-Workspace-Id": self.ws}

    def test_business_context_crud_and_validation(self):
        """Kiểm tra CRUD bối cảnh doanh nghiệp và chặn số âm."""
        # 1. Ban đầu chưa có context -> trả về null (None)
        res0 = client.get("/api/business-context", headers=self.headers)
        self.assertEqual(res0.status_code, 200)

        # 2. Chặn số âm: initial_cash_vnd < 0 -> 422
        bad_payload = {
            "initial_cash_vnd": -50000000,
            "min_reserve_vnd": 10000000,
            "expected_inflows": [],
            "short_term_loan_rate_annual": 0.09,
        }
        res_bad = client.post("/api/business-context", json=bad_payload, headers=self.headers)
        self.assertEqual(res_bad.status_code, 422)

        # 3. Lưu context hợp lệ
        valid_payload = {
            "initial_cash_vnd": 60000000,
            "min_reserve_vnd": 10000000,
            "expected_inflows": [
                {"day": 15, "amount_vnd": 25000000, "description": "Thu tiền khách sỉ", "is_realized": True}
            ],
            "fixed_costs": [
                {"day": 5, "amount_vnd": 8000000, "label": "Thuê kho", "recurs_monthly": True}
            ],
            "purchase_outflows": [
                {"day": 10, "amount_vnd": 12000000, "label": "Đặt cọc đơn hàng"}
            ],
            "short_term_loan_rate_annual": 0.085,
            "platform_settlement_delay_days": 7,
            "target_retail_price_vnd": 120000,
        }
        res_save = client.post("/api/business-context", json=valid_payload, headers=self.headers)
        self.assertEqual(res_save.status_code, 200)
        saved = res_save.json()
        self.assertEqual(saved["initial_cash_vnd"], 60000000)
        self.assertEqual(saved["min_reserve_vnd"], 10000000)
        self.assertEqual(len(saved["expected_inflows"]), 1)
        self.assertEqual(saved["fixed_costs"][0]["label"], "Thuê kho")
        self.assertTrue(saved["fixed_costs"][0]["recurs_monthly"])
        self.assertEqual(saved["purchase_outflows"][0]["amount_vnd"], 12000000)
        self.assertEqual(saved["workspace_id"], self.ws)

        # 4. Đọc lại qua GET
        res_get = client.get("/api/business-context", headers=self.headers)
        self.assertEqual(res_get.status_code, 200)
        data = res_get.json()
        self.assertEqual(data["initial_cash_vnd"], 60000000)
        self.assertEqual(data["fixed_costs"][0]["label"], "Thuê kho")
        self.assertEqual(data["purchase_outflows"][0]["label"], "Đặt cọc đơn hàng")

        reminders = client.get("/api/survival/reminders", headers=self.headers)
        self.assertEqual(reminders.status_code, 200)
        self.assertEqual(
            {item["category"] for item in reminders.json()["reminders"]},
            {"FIXED_COST", "SUPPLIER_PAYMENT", "SETTLEMENT"},
        )
        self.assertEqual(reminders.json()["total_upcoming_due_vnd"], 20000000)

    def test_business_context_rejects_outflows_outside_simulation_horizon(self):
        response = client.post(
            "/api/business-context",
            json={
                "initial_cash_vnd": 10000000,
                "min_reserve_vnd": 1000000,
                "fixed_costs": [
                    {"day": 0, "amount_vnd": 1000000, "label": "Chi phí"}
                ],
            },
            headers=self.headers,
        )

        self.assertEqual(response.status_code, 422)

    def test_runway_uses_only_submitted_cashflow_outflows(self):
        response = client.post(
            "/api/runway/compute",
            json={
                "initial_cash_vnd": 20000000,
                "min_reserve_vnd": 5000000,
                "fixed_costs": [
                    {"day": 1, "amount_vnd": 7000000, "label": "Chi vận hành"}
                ],
                "purchase_outflows": [
                    {"day": 3, "amount_vnd": 2000000, "label": "Thanh toán nhà cung cấp"}
                ],
                "settlement_inflows": [
                    {"day": 2, "amount_vnd": 1000000, "label": "Thu đối soát"}
                ],
                "simulation_days": 30,
            },
            headers=self.headers,
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["min_balance_vnd"], 12000000)
        self.assertEqual(response.json()["min_balance_day"], 3)

    def test_supplier_comparison_requires_2_to_5_quotes(self):
        """Yêu cầu từ 2 đến 5 báo giá để so sánh."""
        # < 2 báo giá -> 422
        res1 = client.post("/api/compare/suppliers", json={"quote_ids": ["Q-01"]}, headers=self.headers)
        self.assertEqual(res1.status_code, 422)

        # > 5 báo giá -> 422
        res6 = client.post(
            "/api/compare/suppliers",
            json={"quote_ids": [f"Q-{i}" for i in range(6)]},
            headers=self.headers,
        )
        self.assertEqual(res6.status_code, 422)

    def test_compare_three_confirmed_suppliers(self):
        """So sánh 3 nhà cung cấp, tính giá về kho và xếp hạng tất định."""
        # Chuẩn bị 3 báo giá đã xác nhận trong DB
        quotes = [
            {
                "quote_id": "Q-SUPPLIER-A",
                "supplier_name": "Bao Bì Thăng Long",
                "sku": "BOX-SME-01",
                "quantity": 1000,
                "unit": "hộp",
                "base_unit_price_vnd": 60000,
                "vat_vnd": 6000000,
                "shipping_fee_vnd": 2000000,
                "other_fees_vnd": 0,
                "quote_valid_until_day": 14,
                "payment_schedule": [(0, 30000000, "Đợt 1"), (14, 38000000, "Đợt 2")],
            },
            {
                "quote_id": "Q-SUPPLIER-B",
                "supplier_name": "Bao Bì Á Châu",
                "sku": "BOX-SME-01",
                "quantity": 1000,
                "unit": "hộp",
                "base_unit_price_vnd": 55000,  # Đơn giá rẻ hơn
                "vat_vnd": 5500000,
                "shipping_fee_vnd": 1500000,
                "other_fees_vnd": 0,
                "quote_valid_until_day": 14,
                # Yêu cầu thanh toán 100% Ngày 0 -> 62tr (vượt quá 60tr tiền mặt -> REJECTED)
                "payment_schedule": [(0, 62000000, "Thanh toán 100%")],
            },
            {
                "quote_id": "Q-SUPPLIER-C",
                "supplier_name": "Bao Bì Đại Tín",
                "sku": "BOX-SME-01",
                "quantity": 1000,
                "unit": "hộp",
                "base_unit_price_vnd": 63000,
                "vat_vnd": 6300000,
                "shipping_fee_vnd": 1000000,
                "other_fees_vnd": 0,
                "quote_valid_until_day": 30,
                "payment_schedule": [(0, 20000000, "Đợt 1"), (20, 50300000, "Đợt 2")],
            },
        ]

        # Lưu 3 báo giá vào confirmed_quotes cho workspace
        for q in quotes:
            q_json = json.dumps(q)
            h = compute_quote_hash(q)
            db.save_confirmed_quote(q["quote_id"], h, q_json, workspace_id=self.ws)

        # Lưu bối cảnh tiền mặt 60tr, dự trữ 5tr
        db.save_business_context(self.ws, {
            "initial_cash_vnd": 60000000,
            "min_reserve_vnd": 5000000,
            "expected_inflows": [(10, 20000000, "Thu tiền", True)],
        })

        # Gọi API so sánh
        resp = client.post(
            "/api/compare/suppliers",
            json={"quote_ids": ["Q-SUPPLIER-A", "Q-SUPPLIER-B", "Q-SUPPLIER-C"]},
            headers=self.headers,
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        items = data["items"]
        self.assertEqual(len(items), 3)

        # Kiểm tra tính toán giá về kho
        item_a = next(i for i in items if i["quote_id"] == "Q-SUPPLIER-A")
        # 1000 * 60k = 60tr + 6tr VAT + 2tr ship = 68tr -> 68.000 đ/hộp
        self.assertEqual(item_a["total_landed_cost_vnd"], 68000000)
        self.assertEqual(item_a["landed_cost_per_unit_vnd"], 68000)

        item_b = next(i for i in items if i["quote_id"] == "Q-SUPPLIER-B")
        # Chi 62tr tại ngày 0 trong khi ban đầu chỉ có 60tr -> REJECTED
        self.assertEqual(item_b["morphos_status"], "REJECTED")

        # Kiểm tra xếp hạng tất định:
        # Bị REJECTED phải xếp sau cùng (hạng 3) dù đơn giá danh nghĩa rẻ nhất
        self.assertEqual(item_b["rank"], 3)
        # Q-SUPPLIER-A có giá về kho 68k < Q-SUPPLIER-C (70.3k) -> Hạng 1
        self.assertEqual(data["recommended_quote_id"], "Q-SUPPLIER-A")
        self.assertEqual(items[0]["quote_id"], "Q-SUPPLIER-A")
        self.assertTrue(items[0]["is_recommended"])

    def test_sourcing_optimization_unit_economics_and_sensitivity(self):
        """Tính toán hiệu quả kinh doanh, điểm hòa vốn, phân tích độ nhạy và đề xuất số lượng."""
        # Lưu báo giá đã xác nhận
        quote_sample = {
            "quote_id": "Q-OPT-01",
            "supplier_name": "Xưởng In Sài Gòn",
            "sku": "BOX-OPT-01",
            "quantity": 1000,
            "unit": "hộp",
            "base_unit_price_vnd": 50000,
            "vat_vnd": 5000000,
            "shipping_fee_vnd": 1000000,
            "other_fees_vnd": 0,
            "payment_schedule": [(0, 25000000, "Cọc 50%"), (14, 31000000, "Đợt 2")],
        }
        h = compute_quote_hash(quote_sample)
        db.save_confirmed_quote("Q-OPT-01", h, json.dumps(quote_sample), workspace_id=self.ws)

        # 1. Thiếu dữ liệu bắt buộc (retail_price = 0 hoặc velocity = 0) -> DATA_INCOMPLETE
        bad_req = {
            "quote_id": "Q-OPT-01",
            "retail_price_vnd": 0,
            "sales_velocity_units_per_day": 0,
        }
        res_inc = client.post("/api/sourcing/optimize", json=bad_req, headers=self.headers)
        self.assertEqual(res_inc.status_code, 200)
        self.assertEqual(res_inc.json()["status"], "DATA_INCOMPLETE")
        self.assertTrue(any("retail_price_vnd" in f for f in res_inc.json()["missing_fields"]))

        # 2. Đầu vào đầy đủ: Bán lẻ 100.000 đ/hộp, tốc độ 20 hộp/ngày, phí sàn 10% (10k), chi phí đóng gói 5k/hộp
        valid_req = {
            "quote_id": "Q-OPT-01",
            "retail_price_vnd": 100000,
            "platform_fee_pct": 0.10,
            "operating_cost_per_unit_vnd": 5000,
            "sales_velocity_units_per_day": 20.0,
            "daily_holding_cost_per_unit_vnd": 50,
        }
        res_opt = client.post("/api/sourcing/optimize", json=valid_req, headers=self.headers)
        self.assertEqual(res_opt.status_code, 200)
        data = res_opt.json()

        self.assertEqual(data["status"], "FEASIBLE")
        # Giá về kho: (50tr + 5tr + 1tr) / 1000 = 56.000 đ/hộp
        self.assertEqual(data["landed_cost_per_unit_vnd"], 56000)
        # Lãi gộp/đơn vị: 100.000 - 56.000 (về kho) - 10.000 (sàn 10%) - 5.000 (vận hành) = 29.000 đ
        self.assertEqual(data["unit_gross_margin_vnd"], 29000)
        self.assertEqual(data["gross_margin_pct"], 29.0)

        # Thời gian bán hết lô: 1000 / 20 = 50 ngày
        self.assertEqual(data["days_to_sell_out"], 50)

        # Điểm hòa vốn: Tổng chi 56tr / (100k - 10k sàn - 5k op = 85k net) = 659 hộp
        self.assertGreater(data["breakeven_units"], 500)
        self.assertLess(data["breakeven_units"], 1000)

        # Phân tích độ nhạy: 3 kịch bản BASE, VELOCITY_DOWN_30, PRICE_DOWN_10
        scenarios = {s["name"]: s for s in data["scenarios"]}
        self.assertIn("BASE", scenarios)
        self.assertIn("VELOCITY_DOWN_30", scenarios)
        self.assertIn("PRICE_DOWN_10", scenarios)

        # Kịch bản giảm 30% tốc độ bán (20 -> 14 sp/ngày): Ngày bán hết lô tăng từ 50 lên 72 ngày
        self.assertGreater(scenarios["VELOCITY_DOWN_30"]["days_to_sell_out"], 50)
        # Kịch bản giảm 10% giá bán (100k -> 90k): Lãi gộp/đơn vị giảm
        self.assertLess(scenarios["PRICE_DOWN_10"]["unit_gross_margin_vnd"], 29000)

        # Đề xuất số lượng tối ưu
        self.assertGreater(data["recommended_order_quantity"], 0)
        self.assertIn("ngày bán", data["quantity_recommendation_reason"])

    def test_custom_niche_scoring_deterministic(self):
        """Chấm điểm ngách từ dữ liệu thực người dùng nhập hoặc file CSV."""
        req = {
            "name": "Túi vải Canvas in theo yêu cầu",
            "industry_growth_positive": True,
            "search_trend_non_declining": True,
            "competitor_count": 4,
            "competitor_threshold_defined": True,
            "has_supply_source": True,
            "has_sales_channel": True,
            "moq": 100,
            "unit_price_vnd": 50000,
            "working_capital_vnd": 50000000,
        }
        res = client.post("/api/market/niche-custom", json=req, headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["name"], "Túi vải Canvas in theo yêu cầu")
        # Nhu cầu: +2 (tăng trưởng) + 1 (search trend) = 3
        self.assertEqual(data["scores"]["demand"], 3)
        # Cạnh tranh: 4 đối thủ <= 5 -> 3
        self.assertEqual(data["scores"]["competition"], 3)
        # Năng lực: +2 nguồn cung + 1 kênh bán = 3
        self.assertEqual(data["scores"]["capability"], 3)
        # Vốn: 5tr / 50tr = 10% <= 30% -> 3
        self.assertEqual(data["scores"]["capital"], 3)
        self.assertEqual(data["total_score_out_of_12"], 12)

    def test_sourcing_optimization_with_cod_return_rate(self):
        """Kiểm chứng tỷ lệ hoàn COD và phí hoàn hàng 2 chiều làm giảm biên lợi nhuận và tăng số lượng hòa vốn."""
        quote_payload = {
            "sku": "BOX-COD-TEST",
            "supplier_id": "SUP-COD",
            "supplier_name": "Công ty Bao Bì COD",
            "quantity": 1000,
            "unit": "hộp",
            "moq": 500,
            "base_unit_price_vnd": 50000,
            "vat_vnd": 5000000,
            "shipping_fee_vnd": 1000000,
            "other_fees_vnd": 0,
            "delivery_days": 5,
            "payment_terms": "Thanh toán khi nhận",
            "payment_schedule": [[0, 56000000, "Thanh toán toàn bộ"]],
            "quote_valid_until_day": 30,
        }
        db.save_confirmed_quote(
            "Q-OPT-COD",
            compute_quote_hash(quote_payload),
            json.dumps(quote_payload),
            workspace_id=self.ws,
        )

        # Baseline: cod_return_rate = 0.0
        req_base = {
            "quote_id": "Q-OPT-COD",
            "retail_price_vnd": 100000,
            "platform_fee_pct": 0.10,
            "operating_cost_per_unit_vnd": 5000,
            "sales_velocity_units_per_day": 20.0,
            "daily_holding_cost_per_unit_vnd": 50,
            "cod_return_rate": 0.0,
            "return_shipping_cost_vnd": 0,
        }
        res_base = client.post("/api/sourcing/optimize", json=req_base, headers=self.headers)
        self.assertEqual(res_base.status_code, 200)
        data_base = res_base.json()

        # Với COD return: 15% hoàn hàng, phí ship hoàn 25.000 đ/đơn
        req_cod = {
            "quote_id": "Q-OPT-COD",
            "retail_price_vnd": 100000,
            "platform_fee_pct": 0.10,
            "operating_cost_per_unit_vnd": 5000,
            "sales_velocity_units_per_day": 20.0,
            "daily_holding_cost_per_unit_vnd": 50,
            "cod_return_rate": 0.15,
            "return_shipping_cost_vnd": 25000,
        }
        res_cod = client.post("/api/sourcing/optimize", json=req_cod, headers=self.headers)
        self.assertEqual(res_cod.status_code, 200)
        data_cod = res_cod.json()

        # Landed cost giữ nguyên (56.000 đ)
        self.assertEqual(data_cod["landed_cost_per_unit_vnd"], data_base["landed_cost_per_unit_vnd"])
        # Doanh thu thuần kỳ vọng giảm do hoàn đơn và phí hoàn -> Lãi gộp/đơn vị giảm
        self.assertLess(data_cod["unit_gross_margin_vnd"], data_base["unit_gross_margin_vnd"])
        self.assertLess(data_cod["gross_margin_pct"], data_base["gross_margin_pct"])
        # Điểm hòa vốn (breakeven_units) phải tăng vì biên lãi thuần thu về trên mỗi đơn xuất đi bị giảm
        self.assertGreater(data_cod["breakeven_units"], data_base["breakeven_units"])
        # Kịch bản BASE phản ánh doanh thu thực nhận đã trừ tỷ lệ hoàn
        scenarios_cod = {s["name"]: s for s in data_cod["scenarios"]}
        self.assertEqual(scenarios_cod["BASE"]["total_revenue_vnd"], int(100000 * 1000 * 0.85))


if __name__ == "__main__":
    unittest.main(verbosity=2)
