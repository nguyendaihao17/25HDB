"""
tests/test_counterfactual.py — Kiểm thử Bộ Giải Phản Thực (Counterfactual Solver).
Kiểm tra độ chính xác của 4 đòn bẩy:
1. max_day0_payment
2. earliest_safe_batch2_day
3. min_required_inflow
4. max_affordable_qty
"""

import unittest
from backend.engines.morphos_engine_b import (
    MorphosInput,
    evaluate_morphos_plan,
    STATUS_REJECTED,
)
from backend.engines.counterfactual_solver import (
    compute_counterfactual_adjustments,
    solve_morphos_counterfactuals,
)


class TestCounterfactualSolver(unittest.TestCase):
    def test_lever_1_max_day0_payment(self):
        """Vốn 40tr, dự trữ an toàn 5tr -> Đợt 1 trả tối đa 35tr."""
        plan = MorphosInput(
            sku="SKU-01",
            product_name="Hộp quà",
            quantity=1000,
            moq=1000,
            base_unit_price_vnd=60_000,
            quote_valid_until_day=10,
            initial_cash_vnd=40_000_000,
            min_reserve_vnd=5_000_000,
            payment_schedule=[(0, 50_000_000, "Đợt 1")],
            all_required_fields_confirmed=True,
        )
        res = compute_counterfactual_adjustments(plan)
        self.assertEqual(res.max_day0_payment_vnd, 35_000_000)

    def test_lever_2_earliest_safe_batch2_day(self):
        """
        Đợt 1 chi 35tr (vốn 40tr -> còn 5tr).
        Đợt 2 cần 30tr ở ngày 14 (thiếu 25tr).
        Có khoản thu 35tr về ngày 17.
        -> Ngày sớm nhất trả an toàn đợt 2 là ngày 17.
        """
        plan = MorphosInput(
            sku="SKU-01",
            product_name="Hộp quà",
            quantity=1000,
            moq=1000,
            base_unit_price_vnd=65_000,
            quote_valid_until_day=10,
            initial_cash_vnd=40_000_000,
            payment_schedule=[(0, 35_000_000, "Đợt 1"), (14, 30_000_000, "Đợt 2")],
            expected_inflows=[(17, 35_000_000, "Khoản thu về trễ", True)],
            all_required_fields_confirmed=True,
        )
        res = compute_counterfactual_adjustments(plan)
        self.assertEqual(res.earliest_safe_batch2_day, 17)

    def test_lever_3_min_required_inflow(self):
        """
        Vốn 40tr, chi 60tr ngay ngày 0 -> thâm hụt 20tr.
        -> Cần bù đắp tối thiểu 20tr.
        """
        plan = MorphosInput(
            sku="SKU-01",
            product_name="Hộp quà",
            quantity=1000,
            moq=1000,
            base_unit_price_vnd=60_000,
            quote_valid_until_day=10,
            initial_cash_vnd=40_000_000,
            payment_schedule=[(0, 60_000_000, "Thanh toán")],
            all_required_fields_confirmed=True,
        )
        res = compute_counterfactual_adjustments(plan)
        self.assertEqual(res.min_required_inflow_vnd, 20_000_000)

    def test_lever_4_max_affordable_qty(self):
        """
        Vốn 40tr, min_reserve 5tr -> Ngân sách 35tr.
        Đơn giá 50.000 VND -> Tự mua tối đa 700 hộp (thấp hơn MOQ 1.000 -> gợi ý gom đơn).
        """
        plan = MorphosInput(
            sku="SKU-01",
            product_name="Hộp quà",
            quantity=1000,
            moq=1000,
            base_unit_price_vnd=50_000,
            quote_valid_until_day=10,
            initial_cash_vnd=40_000_000,
            min_reserve_vnd=5_000_000,
            payment_schedule=[(0, 50_000_000, "Thanh toán")],
            all_required_fields_confirmed=True,
        )
        res = compute_counterfactual_adjustments(plan)
        self.assertEqual(res.max_affordable_qty, 700)
        self.assertTrue(any("Co-purchasing" in n or "mua chung" in n for n in res.notes))


    def test_solve_morphos_counterfactuals_all_four_options(self):
        """
        Kiểm tra trực tiếp hàm solve_morphos_counterfactuals với đủ 4 đòn bẩy:
        ADJ-01: RESTRUCTURE_PAYMENT_SCHEDULE
        ADJ-02: ACCELERATE_RECEIVABLES
        ADJ-03: ADJUST_ORDER_QTY_OR_MOQ
        ADJ-04: SWITCH_TO_SPOT_OR_RENEGOTIATE_SURCHARGE
        """
        morphos_result = {
            "status": "REJECTED",
            "negative_milestones": [
                {"day": 0, "balance_after_vnd": -20_000_000, "description": "Thanh toán đợt 1"}
            ],
            "implicit_capital_analysis": {
                "spot_total_price_vnd": 50_000_000,
                "installment_total_price_vnd": 55_000_000,
                "extra_cost_vnd": 5_000_000,
                "retained_principal_vnd": 30_000_000,
                "deferral_days": 30,
                "annualized_simple_rate_364_pct": 202.22,
                "shortfall_at_day0_for_spot_vnd": 10_000_000,
                "net_saving_if_borrow_and_pay_spot_vnd": 3_500_000,
            },
        }

        expected_inflows = [
            {"day": 15, "amount_vnd": 30_000_000, "label": "Doanh thu bán sỉ"}
        ]

        res = solve_morphos_counterfactuals(
            quantity=1000,
            moq=1000,
            unit_price_vnd=50_000,
            initial_cash_vnd=40_000_000,
            min_reserve_vnd=5_000_000,
            payment_schedule=[{"day": 0, "amount_vnd": 60_000_000, "label": "Đợt 1"}],
            expected_inflows=expected_inflows,
            morphos_result=morphos_result,
            spot_total_price_vnd=50_000_000,
            bank_rate_annual=0.15,
        )

        self.assertEqual(res["solver_status"], "SOLVED")
        self.assertEqual(res["adjustments_count"], 4)
        adjustments = res["recommended_adjustments"]

        # 1. ADJ-01
        adj01 = next(a for a in adjustments if a["option_id"] == "ADJ-01")
        self.assertEqual(adj01["lever"], "RESTRUCTURE_PAYMENT_SCHEDULE")
        self.assertEqual(adj01["required_reduction_vnd"], 25_000_000)
        self.assertEqual(adj01["recommended_payment_day"], 15)

        # 2. ADJ-02
        adj02 = next(a for a in adjustments if a["option_id"] == "ADJ-02")
        self.assertEqual(adj02["lever"], "ACCELERATE_RECEIVABLES")
        self.assertEqual(adj02["min_required_inflow_vnd"], 25_000_000)
        self.assertAlmostEqual(adj02["min_required_inflow_pct"], 83.33, places=2)

        # 3. ADJ-03
        adj03 = next(a for a in adjustments if a["option_id"] == "ADJ-03")
        self.assertEqual(adj03["lever"], "ADJUST_ORDER_QTY_OR_MOQ")
        self.assertEqual(adj03["max_affordable_qty"], 700)
        self.assertEqual(adj03["current_moq"], 1000)

        # 4. ADJ-04
        adj04 = next(a for a in adjustments if a["option_id"] == "ADJ-04")
        self.assertEqual(adj04["lever"], "SWITCH_TO_SPOT_OR_RENEGOTIATE_SURCHARGE")
        self.assertEqual(adj04["net_saving_with_short_term_loan_vnd"], 3_500_000)
        self.assertGreater(adj04["max_fair_installment_total_vnd"], 50_000_000)

    def test_counterfactual_data_incomplete_returns_not_applicable(self):
        """Khi phương án chưa đầy đủ/chưa xác nhận (DATA_INCOMPLETE) -> solver_status là NOT_APPLICABLE."""
        plan = MorphosInput(
            sku="SKU-UNCONFIRMED",
            product_name="Hộp quà",
            quantity=1000,
            moq=1000,
            base_unit_price_vnd=50_000,
            all_required_fields_confirmed=False,
        )
        res = compute_counterfactual_adjustments(plan)
        self.assertEqual(res.solver_status, "NOT_APPLICABLE")
        self.assertEqual(res.adjustments_count, 0)

    def test_adj01_insufficient_inflow_returns_clear_message(self):
        """Khi các dòng thu không đủ bù đắp thâm hụt -> ADJ-01 trả về 'không đủ khoản thu' và None cho ngày."""
        morphos_result = {
            "status": "REJECTED",
            "negative_milestones": [
                {"day": 0, "balance_after_vnd": -25_000_000, "description": "Thanh toán đợt 1"}
            ],
        }
        res = solve_morphos_counterfactuals(
            quantity=1000,
            moq=1000,
            unit_price_vnd=50_000,
            initial_cash_vnd=10_000_000,
            min_reserve_vnd=5_000_000,
            payment_schedule=[{"day": 0, "amount_vnd": 35_000_000}],
            expected_inflows=[{"day": 10, "amount_vnd": 5_000_000}],  # Chỉ có 5tr, thiếu 30tr
            morphos_result=morphos_result,
        )
        adj01 = next(a for a in res["recommended_adjustments"] if a["option_id"] == "ADJ-01")
        self.assertIsNone(adj01["recommended_payment_day"])
        self.assertIn("không đủ khoản thu", adj01["description_vi"].lower())


if __name__ == "__main__":
    unittest.main(verbosity=2)
