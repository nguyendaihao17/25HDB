import unittest

from backend.market_analytics import (
    _compute_damped_forecast_fan,
    _date_range_is_aligned,
    _growth_if_valid,
    _periods_are_consecutive,
)


class TestMarketAnalyticsReliability(unittest.TestCase):
    def test_growth_is_withheld_for_small_baselines_and_outliers(self):
        self.assertIsNone(_growth_if_valid(9_999, 20_000, "gmv"))
        self.assertIsNone(_growth_if_valid(10_000, 70_000, "gmv"))
        self.assertEqual(_growth_if_valid(10_000, 0, "gmv"), -100.0)
        self.assertEqual(_growth_if_valid(10_000, 15_000, "gmv"), 50.0)

    def test_gap_in_periods_is_not_treated_as_consecutive(self):
        self.assertTrue(_periods_are_consecutive(
            ["2026-01", "2026-02", "2026-03"],
            "month",
        ))
        self.assertFalse(_periods_are_consecutive(
            ["2026-01", "2026-03", "2026-04"],
            "month",
        ))

    def test_partial_date_ranges_are_not_compared_as_full_months(self):
        self.assertTrue(_date_range_is_aligned("2026-01-01", "2026-02-28", "month"))
        self.assertFalse(_date_range_is_aligned("2026-01-15", "2026-02-28", "month"))
        self.assertFalse(_date_range_is_aligned("2026-01-01", "2026-02-15", "month"))

    def test_forecast_requires_six_periods_and_uses_next_period(self):
        five_periods = [
            (f"2026-0{month}", float(month * 10_000))
            for month in range(1, 6)
        ]
        self.assertEqual(_compute_damped_forecast_fan(five_periods, "month"), (None, None, []))

        six_periods = [
            (f"2026-0{month}", float(month * 10_000))
            for month in range(1, 7)
        ]
        projected, _, fan = _compute_damped_forecast_fan(six_periods, "month")
        self.assertIsNotNone(projected)
        self.assertEqual(fan[0]["period_start"], "2026-07")


if __name__ == "__main__":
    unittest.main()
