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


def get_20_cases():
    return [
        {
            "case_id": "TC-01",
            "title": "Mục 4.4 — Trả toàn bộ 60 triệu ở Ngày 0 với vốn sẵn có 40 triệu",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 60_000_000, "Thanh toán toàn bộ Ngày 0")],
                expected_inflows=[],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": -20_000_000,
            "expected_deficit_count": 1,
        },
        {
            "case_id": "TC-02",
            "title": "Mục 4.4 — Trả 2 đợt (35tr Ngày 0, 30tr Ngày 14), thu đơn cũ +35tr trước Ngày 14",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=65_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 35_000_000, "Thanh toán đợt 1"), (14, 30_000_000, "Thanh toán đợt 2")],
                expected_inflows=[(10, 35_000_000, "Nhận tiền đơn hàng cũ", True)],
                spot_total_price_vnd=60_000_000,
            ),
            "expected_status": STATUS_CONDITIONAL,
            "expected_ending_cash_vnd": 10_000_000,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-03",
            "title": "Mục 4.4 — Trả 2 đợt, chỉ thu đúng hạn 80% khoản dự kiến (28 triệu)",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=65_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 35_000_000, "Thanh toán đợt 1"), (14, 30_000_000, "Thanh toán đợt 2")],
                expected_inflows=[(10, 35_000_000, "Nhận tiền đơn hàng cũ", True)],
                inflow_realization_rate=0.80,
                spot_total_price_vnd=60_000_000,
            ),
            "expected_status": STATUS_CONDITIONAL,
            "expected_ending_cash_vnd": 3_000_000,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-04",
            "title": "Mục 4.4 — Trả 2 đợt nhưng khoản thu 35 triệu về muộn sau Ngày 14 (Ngày 17)",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=65_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 35_000_000, "Thanh toán đợt 1"), (14, 30_000_000, "Thanh toán đợt 2")],
                expected_inflows=[(10, 35_000_000, "Nhận tiền đơn hàng cũ", True)],
                inflow_delay_days=7,
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": 10_000_000,
            "expected_deficit_count": 1,
        },
        {
            "case_id": "TC-05",
            "title": "Mục 4.3 — Quy tắc Chi trước Thu sau cùng ngày (Thu +35tr và Chi -30tr cùng Ngày 14)",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=65_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 35_000_000, "Thanh toán đợt 1"), (14, 30_000_000, "Thanh toán đợt 2")],
                expected_inflows=[(14, 35_000_000, "Thu tiền cùng Ngày 14", True)],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": 10_000_000,
            "expected_deficit_count": 1,
        },
        {
            "case_id": "TC-06",
            "title": "Cùng Ngày 14 thu và chi nhưng vốn đầu kỳ 67 triệu (đủ chi trước khi thu)",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=65_000,
                quote_valid_until_day=7, initial_cash_vnd=67_000_000,
                payment_schedule=[(0, 35_000_000, "Thanh toán đợt 1"), (14, 30_000_000, "Thanh toán đợt 2")],
                expected_inflows=[(14, 15_000_000, "Thu tiền cùng Ngày 14", True)],
            ),
            "expected_status": STATUS_CONDITIONAL,
            "expected_ending_cash_vnd": 17_000_000,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-07",
            "title": "Vi phạm MOQ: Đặt 500 hộp trong khi MOQ yêu cầu 1.000 hộp",
            "input": MorphosInput(
                sku="BOX-KRAFT-02", product_name="Hộp Kraft nắp gài",
                quantity=500, unit="hộp", moq=1000, base_unit_price_vnd=50_000,
                quote_valid_until_day=10, initial_cash_vnd=50_000_000,
                payment_schedule=[(0, 25_000_000, "Thanh toán 100%")],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": 25_000_000,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-08",
            "title": "Báo giá hết hiệu lực trước ngày chấp nhận phương án (Ngày 12 > Ngày 7)",
            "input": MorphosInput(
                sku="BOX-KRAFT-02", product_name="Hộp Kraft nắp gài",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=50_000,
                quote_valid_until_day=7, acceptance_day=12, initial_cash_vnd=60_000_000,
                payment_schedule=[(0, 50_000_000, "Thanh toán 100%")],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": 10_000_000,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-09",
            "title": "Bậc giá theo số lượng: Đặt 2.000 hộp hưởng đơn giá bậc 2 (54.000 VND/hộp)",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=2000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                price_tiers=[
                    PriceTier(1000, 1999, 60_000),
                    PriceTier(2000, 4999, 54_000),
                    PriceTier(5000, None, 49_000),
                ],
                quote_valid_until_day=15, initial_cash_vnd=120_000_000,
                payment_schedule=[(0, 108_000_000, "Thanh toán lô 2.000 hộp")],
            ),
            "expected_status": STATUS_CONDITIONAL,
            "expected_ending_cash_vnd": 12_000_000,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-10",
            "title": "Bậc giá 5.000 hộp trả 3 đợt, thiếu tiền tại Đợt 2 (Ngày 15) dù cuối kỳ dương",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=5000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                price_tiers=[PriceTier(5000, None, 49_000)],
                quote_valid_until_day=15, initial_cash_vnd=100_000_000,
                payment_schedule=[
                    (0, 80_000_000, "Đợt 1 Ngày 0"),
                    (15, 85_000_000, "Đợt 2 Ngày 15"),
                    (30, 80_000_000, "Đợt 3 Ngày 30"),
                ],
                expected_inflows=[
                    (10, 50_000_000, "Thu tiền đợt A", True),
                    (25, 120_000_000, "Thu tiền đợt B", True),
                ],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": 25_000_000,
            "expected_deficit_count": 1,
        },
        {
            "case_id": "TC-11",
            "title": "Vi phạm ngưỡng dự trữ tiền mặt tối thiểu (Số dư 5 triệu < Dự trữ tối thiểu 8 triệu)",
            "input": MorphosInput(
                sku="BOX-GIFT-03", product_name="Hộp cứng âm dương quà tặng",
                quantity=500, unit="hộp", moq=500, base_unit_price_vnd=90_000,
                quote_valid_until_day=10, initial_cash_vnd=50_000_000, min_reserve_vnd=8_000_000,
                payment_schedule=[(0, 45_000_000, "Thanh toán Ngày 0")],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": 5_000_000,
            "expected_deficit_count": 1,
        },
        {
            "case_id": "TC-12",
            "title": "Thiếu tiền liên tiếp tại cả 2 mốc thanh toán Ngày 0 và Ngày 14",
            "input": MorphosInput(
                sku="BOX-GIFT-03", product_name="Hộp cứng âm dương quà tặng",
                quantity=1000, unit="hộp", moq=500, base_unit_price_vnd=80_000,
                quote_valid_until_day=10, initial_cash_vnd=20_000_000,
                payment_schedule=[(0, 40_000_000, "Đợt 1"), (14, 40_000_000, "Đợt 2")],
                expected_inflows=[(7, 10_000_000, "Thu nhỏ giữa kỳ", True)],
            ),
            "expected_status": STATUS_REJECTED,
            "expected_ending_cash_vnd": -50_000_000,
            "expected_deficit_count": 2,
        },
        {
            "case_id": "TC-13",
            "title": "Ca biên: Số dư sau từng đợt thanh toán vừa đúng 0 VND (không âm)",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                quote_valid_until_day=7, initial_cash_vnd=30_000_000, min_reserve_vnd=0,
                payment_schedule=[(0, 30_000_000, "Đợt 1"), (14, 30_000_000, "Đợt 2")],
                expected_inflows=[(10, 30_000_000, "Thu tiền Ngày 10", True)],
            ),
            "expected_status": STATUS_CONDITIONAL,
            "expected_ending_cash_vnd": 0,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-14",
            "title": "Thiếu dữ liệu bắt buộc: Bỏ trống trường MOQ",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=None, base_unit_price_vnd=60_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 60_000_000, "Thanh toán Ngày 0")],
            ),
            "expected_status": STATUS_DATA_INCOMPLETE,
            "expected_ending_cash_vnd": None,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-15",
            "title": "Thiếu dữ liệu bắt buộc: Bỏ trống Đơn giá",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=None,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[(0, 60_000_000, "Thanh toán Ngày 0")],
            ),
            "expected_status": STATUS_DATA_INCOMPLETE,
            "expected_ending_cash_vnd": None,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-16",
            "title": "Thiếu dữ liệu bắt buộc: Bỏ trống Lịch thanh toán",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                quote_valid_until_day=7, initial_cash_vnd=40_000_000,
                payment_schedule=[],
            ),
            "expected_status": STATUS_DATA_INCOMPLETE,
            "expected_ending_cash_vnd": None,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-17",
            "title": "Thiếu dữ liệu bắt buộc: Chưa nhập Số dư tiền mặt ban đầu",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                quote_valid_until_day=7, initial_cash_vnd=None,
                payment_schedule=[(0, 60_000_000, "Thanh toán Ngày 0")],
            ),
            "expected_status": STATUS_DATA_INCOMPLETE,
            "expected_ending_cash_vnd": None,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-18",
            "title": "Thiếu dữ liệu bắt buộc: Chưa nhập Thời hạn hiệu lực báo giá",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                quote_valid_until_day=None, initial_cash_vnd=70_000_000,
                payment_schedule=[(0, 60_000_000, "Thanh toán Ngày 0")],
            ),
            "expected_status": STATUS_DATA_INCOMPLETE,
            "expected_ending_cash_vnd": None,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-19",
            "title": "Cơ chế Human-in-the-loop: Người dùng chưa xác nhận trường báo giá do AI trích xuất",
            "input": MorphosInput(
                sku="BOX-CARTON-01", product_name="Hộp bao bì carton đóng gói",
                quantity=1000, unit="hộp", moq=1000, base_unit_price_vnd=60_000,
                quote_valid_until_day=7, initial_cash_vnd=70_000_000,
                payment_schedule=[(0, 60_000_000, "Thanh toán Ngày 0")],
                all_required_fields_confirmed=False,
                unconfirmed_field_names=["base_unit_price_vnd", "payment_schedule"],
            ),
            "expected_status": STATUS_DATA_INCOMPLETE,
            "expected_ending_cash_vnd": None,
            "expected_deficit_count": 0,
        },
        {
            "case_id": "TC-20",
            "title": "Phương án 3 đợt đầy đủ thuế GTGT và phí vận chuyển, dòng tiền dương tại mọi mốc",
            "input": MorphosInput(
                sku="BOX-KRAFT-02", product_name="Hộp Kraft nắp gài",
                quantity=1500, unit="hộp", moq=1000, base_unit_price_vnd=40_000,
                quote_valid_until_day=10, initial_cash_vnd=30_000_000,
                shipping_fee_vnd=1_200_000, tax_vnd=4_800_000,
                payment_schedule=[
                    (0, 20_000_000, "Đợt 1 Ngày 0"),
                    (10, 20_000_000, "Đợt 2 Ngày 10"),
                    (21, 26_000_000, "Đợt 3 + Thuế & Vận chuyển Ngày 21"),
                ],
                expected_inflows=[
                    (7, 15_000_000, "Thu đơn hàng đợt 1", True),
                    (18, 25_000_000, "Thu đơn hàng đợt 2", True),
                ],
                spot_total_price_vnd=63_000_000,
            ),
            "expected_status": STATUS_CONDITIONAL,
            "expected_ending_cash_vnd": 4_000_000,
            "expected_deficit_count": 0,
        },
    ]


class TestMorphos20BenchmarkCases(unittest.TestCase):
    def test_all_20_benchmark_cases(self):
        cases = get_20_cases()
        self.assertEqual(len(cases), 20, "Phải đủ 20 ca kiểm thử đối chứng")
        
        for case in cases:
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


if __name__ == "__main__":
    unittest.main(verbosity=2)
