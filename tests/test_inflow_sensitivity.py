import unittest
from unittest.mock import patch

import backend.engines.inflow_sensitivity as sensitivity
from backend.engines.inflow_sensitivity import analyze_inflow_sensitivity
from backend.engines.morphos_engine_b import MorphosInput


def make_plan():
    return MorphosInput(
        sku="TEST-CASHFLOW",
        product_name="Kịch bản kiểm thử",
        quantity=1,
        unit="sản phẩm",
        moq=1,
        base_unit_price_vnd=35_000_000,
        quote_valid_until_day=30,
        initial_cash_vnd=30_000_000,
        min_reserve_vnd=5_000_000,
        payment_schedule=[
            (0, 20_000_000, "Đợt 1"),
            (5, 15_000_000, "Đợt 2"),
        ],
        expected_inflows=[
            (2, 10_000_000, "Thu khách sỉ", True),
            (3, 5_000_000, "Đối soát sàn", False),
        ],
        shipping_fee_vnd=0,
        tax_vnd=0,
        other_cost_vnd=0,
        all_required_fields_confirmed=True,
    )


class TestInflowSensitivity(unittest.TestCase):
    def test_reports_maximum_safe_delay_for_each_inflow_independently(self):
        result = analyze_inflow_sensitivity(make_plan(), max_delay_days=10)

        self.assertTrue(result.baseline_cash_safe)
        self.assertEqual(len(result.items), 2)
        self.assertEqual(result.items[0].inflow_index, 0)
        self.assertEqual(result.items[0].max_safe_delay_days, 2)
        self.assertEqual(result.items[0].first_failing_delay_days, 3)
        self.assertEqual(result.items[0].first_failure_day, 5)
        self.assertEqual(result.items[0].shortfall_vnd, 5_000_000)
        self.assertEqual(result.items[1].max_safe_delay_days, 10)
        self.assertTrue(result.items[1].limit_reached)

    def test_incomplete_baseline_does_not_claim_a_safe_delay(self):
        plan = make_plan()
        plan.all_required_fields_confirmed = False

        result = analyze_inflow_sensitivity(plan, max_delay_days=10)

        self.assertFalse(result.can_analyze)
        self.assertFalse(result.baseline_cash_safe)
        self.assertTrue(all(item.max_safe_delay_days == 0 for item in result.items))

    def test_finds_breakpoint_without_scanning_every_day(self):
        engine = sensitivity.evaluate_morphos_plan
        with patch.object(sensitivity, "evaluate_morphos_plan", wraps=engine) as evaluate:
            result = analyze_inflow_sensitivity(make_plan(), max_delay_days=10)

        self.assertEqual(result.items[0].first_failing_delay_days, 3)
        self.assertLessEqual(evaluate.call_count, 8)


if __name__ == "__main__":
    unittest.main()
