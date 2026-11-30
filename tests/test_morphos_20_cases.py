"""
tests/test_morphos_20_cases.py — Bộ kiểm thử 20 tình huống đối chứng chuẩn MORPHOS.
Bao gồm toàn bộ 20 tình huống chuẩn hóa Mục 4.4, 4.5 và đối soát số dư tiền mặt nguyên đồng.
"""

import unittest
from backend.engines.morphos_engine_b import (
    MorphosInput,
    PriceTier,
    evaluate_morphos_plan,
    generate_markdown_report,
    STATUS_CONDITIONAL,
    STATUS_DATA_INCOMPLETE,
    STATUS_REJECTED,
)


from backend.engines.benchmark_cases import get_20_cases


class TestMorphos20BenchmarkCases(unittest.TestCase):
    def test_all_20_benchmark_cases(self):
        cases = get_20_cases()
        self.assertEqual(len(cases), 20, "Phải đủ 20 ca kiểm thử đối chứng")
        
        for case in cases:
            if not case["input"].unconfirmed_field_names and case["case_id"] != "TC-19":
                case["input"].all_required_fields_confirmed = True
            with self.subTest(case_id=case["case_id"]):
                res = evaluate_morphos_plan(case["input"])
                self.assertEqual(
                    res["status"],
                    case["expected_status"],
                    f"Sai trạng thái tại {case['case_id']}: {case['title']}",
                )
                self.assertEqual(
                    res.get("ending_cash_balance_vnd"),
                    case["expected_ending_cash_vnd"],
                    f"Sai số dư cuối kỳ tại {case['case_id']}: {case['title']}",
                )
                self.assertEqual(
                    len(res.get("negative_milestones", [])),
                    case["expected_deficit_count"],
                    f"Sai số mốc thâm hụt tại {case['case_id']}: {case['title']}",
                )
                md = generate_markdown_report(res)
                self.assertIn("VIETBIZ GENESIS", md)

    def test_implicit_capital_cost_exact_formula(self):
        """Kiểm chứng công thức chi phí vốn ngầm 364 & 365 ngày ở Mục 4.4."""
        plan = MorphosInput(
            sku="BOX-CARTON-01",
            product_name="Hộp bao bì đóng gói",
            quantity=1000,
            unit="hộp",
            moq=1000,
            base_unit_price_vnd=65_000,
            quote_valid_until_day=7,
            initial_cash_vnd=40_000_000,
            payment_schedule=[
                (0, 35_000_000, "Thanh toán đợt 1"),
                (14, 30_000_000, "Thanh toán đợt 2"),
            ],
            expected_inflows=[
                (10, 35_000_000, "Nhận tiền đơn cũ", True),
            ],
            spot_total_price_vnd=60_000_000,
            short_term_loan_rate_annual=0.15,
            all_required_fields_confirmed=True,
        )
        res = evaluate_morphos_plan(plan)
        self.assertEqual(res["status"], STATUS_CONDITIONAL)
        imp = res["implicit_capital_analysis"]
        self.assertIsNotNone(imp)
        self.assertEqual(imp["extra_cost_vnd"], 5_000_000)
        self.assertEqual(imp["extra_cost_pct_vs_spot"], 8.33)
        self.assertEqual(imp["retained_principal_vnd"], 25_000_000)
        self.assertEqual(imp["implicit_period_cost_pct"], 20.0)
        self.assertEqual(imp["annualized_simple_rate_364_pct"], 520.0)
        self.assertEqual(imp["annualized_simple_rate_365_pct"], 521.43)
        self.assertTrue(115_000 <= imp["estimated_bank_loan_interest_vnd"] <= 115_100)

    def test_morphos_evaluate_data_incomplete_no_500(self):
        """Khi thiếu dữ liệu hoặc chưa xác nhận -> HTTP 200 + DATA_INCOMPLETE (không bị 500 format string)."""
        from fastapi.testclient import TestClient
        from backend.main import app
        client = TestClient(app)

        # Gửi request rỗng / thiếu trường
        res = client.post("/api/morphos/evaluate", json={"sku": "BOX-INCOMPLETE"})
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["status"], "DATA_INCOMPLETE")
        self.assertGreater(len(data["missing_fields"]), 0)

    def test_morphos_schedule_mismatch_rejected(self):
        """Lịch trả 1.000đ cho lô 65 triệu -> Bị REJECTED vì lệch tổng tiền thanh toán."""
        plan = MorphosInput(
            sku="BOX-MISMATCH",
            product_name="Hộp carton",
            quantity=1000,
            unit="hộp",
            moq=1000,
            base_unit_price_vnd=65_000,
            quote_valid_until_day=14,
            initial_cash_vnd=100_000_000,
            payment_schedule=[(0, 1_000, "Thanh toán tượng trưng")],  # 1.000đ vs 65.000.000đ
            all_required_fields_confirmed=True,
        )
        res = evaluate_morphos_plan(plan)
        self.assertEqual(res["status"], STATUS_REJECTED)
        self.assertTrue(any("lệch tổng" in v.lower() for v in res["violations"]))

    def test_server_hitl_confirmation_flow(self):
        """Quy trình HITL: confirm quote lưu snapshot -> evaluate thành công; sai hash -> DATA_INCOMPLETE."""
        from fastapi.testclient import TestClient
        from backend.main import app
        client = TestClient(app)

        quote_payload = {
            "quote_id": "Q-HITL-TEST-99",
            "sku": "BOX-HITL",
            "product_name": "Hộp HITL",
            "quantity": 1000,
            "unit": "hộp",
            "moq": 1000,
            "base_unit_price_vnd": 65_000,
            "quote_valid_until_day": 14,
            "payment_schedule": [
                {"day": 0, "amount_vnd": 35_000_000, "label": "Đợt 1"},
                {"day": 14, "amount_vnd": 30_000_000, "label": "Đợt 2"},
            ],
        }

        # 1. Xác nhận qua /api/quotes/confirm
        res_conf = client.post("/api/quotes/confirm", json=quote_payload)
        self.assertEqual(res_conf.status_code, 200)
        conf_data = res_conf.json()
        self.assertEqual(conf_data["status"], "CONFIRMED")
        self.assertTrue(len(conf_data["content_hash"]) > 10)

        # 2. Gọi evaluate với đúng quote_id đã xác nhận
        eval_payload = dict(quote_payload)
        eval_payload["initial_cash_vnd"] = 40_000_000
        eval_payload["expected_inflows"] = [{"day": 10, "amount_vnd": 35_000_000, "label": "Thu nợ", "is_uncertain": True}]
        res_eval = client.post("/api/morphos/evaluate", json=eval_payload)
        self.assertEqual(res_eval.status_code, 200)
        eval_data = res_eval.json()
        self.assertEqual(eval_data["status"], "CONDITIONAL")

        # 3. Gọi evaluate với quote_id chưa từng xác nhận -> DATA_INCOMPLETE
        eval_unconfirmed = dict(eval_payload)
        eval_unconfirmed["quote_id"] = "Q-UNCONFIRMED-UNKNOWN"
        res_unconf = client.post("/api/morphos/evaluate", json=eval_unconfirmed)
        self.assertEqual(res_unconf.status_code, 200)
        self.assertEqual(res_unconf.json()["status"], "DATA_INCOMPLETE")

    def test_niche_negative_moq_rejected_422(self):
        """Niche candidate có MOQ âm (-1000) phải bị từ chối với HTTP 422."""
        from fastapi.testclient import TestClient
        from backend.main import app
        client = TestClient(app)

        payload = {
            "sku": "NICHE-BAD-MOQ",
            "name": "Sản phẩm lỗi",
            "category": "Bao bì",
            "region": "Hà Nội",
            "moq": -1000,
            "unit_price_vnd": 10000,
        }
        res = client.post("/api/niche/score", json=payload)
        self.assertEqual(res.status_code, 422)

    def test_shipping_and_tax_reduce_ending_cash_balance(self):
        """Kiểm chứng shipping_fee_vnd và tax_vnd tự động tạo outflow và làm giảm ending_cash_balance_vnd."""
        plan = MorphosInput(
            sku="BOX-CARTON-FEE-TEST",
            product_name="Hộp bao bì kiểm tra phí",
            quantity=1000,
            unit="hộp",
            moq=500,
            base_unit_price_vnd=60_000,
            shipping_fee_vnd=5_000_000,
            tax_vnd=6_000_000,
            other_cost_vnd=1_000_000,
            quote_valid_until_day=10,
            acceptance_day=0,
            initial_cash_vnd=100_000_000,
            payment_schedule=[
                (0, 30_000_000, "Cọc đợt 1"),
                (14, 30_000_000, "Thanh toán đợt 2"),
            ],
            expected_inflows=[],
            short_term_loan_rate_annual=0.08,
            all_required_fields_confirmed=True,
        )
        res = evaluate_morphos_plan(plan)
        # Tổng chi = 60tr tiền hàng + 5tr ship + 6tr thuế + 1tr phí = 72.000.000 VND
        self.assertEqual(res["total_modeled_cost_vnd"], 72_000_000)
        # Số dư cuối kỳ = 100tr vốn - 72tr tổng chi = 28.000.000 VND
        self.assertEqual(res["ending_cash_balance_vnd"], 28_000_000)

        # Kiểm tra timeline có ghi nhận đầy đủ các sự kiện dòng tiền
        day0_events = [ev for ev in res["cashflow_timeline"] if ev["day"] == 0]
        descriptions = [ev["description"] for ev in day0_events]
        self.assertIn("Phí vận chuyển", descriptions)
        self.assertIn("Thuế VAT", descriptions)
        self.assertIn("Chi phí khác", descriptions)

    def test_multi_engine_benchmark_suite_endpoints(self):
        """Kiểm chứng endpoint công khai /api/morphos/benchmarks (20 ca) và /api/benchmarks/suite (30 ca đa động cơ)."""
        from fastapi.testclient import TestClient
        from backend.main import app

        client = TestClient(app)

        morphos_res = client.get("/api/morphos/benchmarks?run=true")
        self.assertEqual(morphos_res.status_code, 200)
        morphos_items = morphos_res.json()
        self.assertEqual(len(morphos_items), 20)
        self.assertTrue(all(item.get("passed") is True for item in morphos_items))

        suite_res = client.get("/api/benchmarks/suite?run=true")
        self.assertEqual(suite_res.status_code, 200)
        suite = suite_res.json()
        self.assertEqual(suite["total_cases"], 30)
        self.assertEqual(suite["passed_count"], 30)
        self.assertEqual(suite["failed_count"], 0)
        groups = {c.get("engine_group") for c in suite["cases"]}
        self.assertEqual(groups, {"morphos", "survival", "margin_ccc", "tracking"})
        for case in suite["cases"]:
            self.assertTrue(case.get("input_summary"), f"{case['case_id']} thiếu input_summary")
            self.assertTrue(case.get("diagnostics"), f"{case['case_id']} thiếu diagnostics")


if __name__ == "__main__":
    unittest.main(verbosity=2)
