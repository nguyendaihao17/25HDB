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
from backend.engines.counterfactual_solver import compute_counterfactual_adjustments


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
        )
        res = compute_counterfactual_adjustments(plan)
        self.assertEqual(res.max_affordable_qty, 700)
        self.assertTrue(any("Co-purchasing" in n or "mua chung" in n for n in res.notes))


if __name__ == "__main__":
    unittest.main(verbosity=2)
