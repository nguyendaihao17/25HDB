"""
tests/test_stress_matrix.py — Kiểm thử Ma Trận Ứng Suất & Điểm Gãy Thanh Khoản.
Kiểm tra:
1. Đủ 12 ô kịch bản: Tỷ lệ thu {100%, 80%, 60%, 40%} x Độ trễ {0, 7, 14} ngày.
2. Kiểm chứng tính đơn điệu (Monotonicity):
   - Tỷ lệ thu cao hơn -> min_balance_vnd >= min_balance_vnd ở tỷ lệ thu thấp hơn.
   - Độ trễ thấp hơn -> min_balance_vnd >= min_balance_vnd ở độ trễ cao hơn.
3. Độ chính xác của điểm gãy thanh khoản: min_safe_realization_pct_by_delay và max_safe_delay_days_at_100.
4. Endpoint REST API POST /api/morphos/stress-matrix.
"""

import unittest
from fastapi.testclient import TestClient

from backend.main import app
from backend.engines.morphos_engine_b import MorphosInput
from backend.engines.stress_matrix import (
    compute_stress_matrix,
    find_min_safe_realization_pct,
    find_max_safe_delay_days,
)

client = TestClient(app)


class TestStressMatrix(unittest.TestCase):
    def setUp(self):
        # Phương án mẫu:
        # Vốn 40tr, dự trữ 5tr.
        # Đợt 1 (Ngày 0): 35tr (còn 5tr).
        # Đợt 2 (Ngày 14): 30tr (cần thêm 25tr).
        # Khoản thu dự kiến: 35tr tại Ngày 10 (mặc định trễ 0 ngày -> về Ngày 10, trước Ngày 14).
        self.plan = MorphosInput(
            sku="BOX-STRESS-01",
            product_name="Hộp carton kiểm tra ứng suất",
            quantity=1000,
            unit="hộp",
            moq=1000,
            base_unit_price_vnd=65000,
            quote_valid_until_day=14,
            initial_cash_vnd=40000000,
            min_reserve_vnd=5000000,
            payment_schedule=[
                (0, 35000000, "Đợt 1"),
                (14, 30000000, "Đợt 2"),
            ],
            expected_inflows=[(10, 35000000, "Thu tiền khách hàng", True)],
            all_required_fields_confirmed=True,
        )

    def test_grid_has_twelve_cells(self):
        """Ma trận phải có đủ đúng 12 ô kịch bản."""
        resp = compute_stress_matrix(self.plan)
        self.assertEqual(len(resp.grid), 12)
        pairs = {(c.delay_days, c.realization_pct) for c in resp.grid}
        expected_pairs = {
            (d, r) for d in [0, 7, 14] for r in [100, 80, 60, 40]
        }
        self.assertEqual(pairs, expected_pairs)

    def test_monotonicity_realization_rate(self):
        """Tính đơn điệu theo tỷ lệ thu: với cùng độ trễ, tỷ lệ thu cao hơn cho số dư >= tỷ lệ thu thấp hơn."""
        resp = compute_stress_matrix(self.plan)
        by_delay = {}
        for c in resp.grid:
            by_delay.setdefault(c.delay_days, []).append(c)

        for d, cells in by_delay.items():
            # Sắp xếp theo tỷ lệ thu tăng dần
            cells.sort(key=lambda x: x.realization_pct)
            for i in range(len(cells) - 1):
                lower_rate = cells[i]
                higher_rate = cells[i + 1]
                self.assertLessEqual(
                    lower_rate.min_balance_vnd,
                    higher_rate.min_balance_vnd,
                    f"Vi phạm đơn điệu tại delay={d}: {lower_rate.realization_pct}% ({lower_rate.min_balance_vnd}) > {higher_rate.realization_pct}% ({higher_rate.min_balance_vnd})"
                )

    def test_monotonicity_inflow_delay(self):
        """Tính đơn điệu theo độ trễ: với cùng tỷ lệ thu, độ trễ nhỏ hơn cho số dư >= độ trễ lớn hơn."""
        resp = compute_stress_matrix(self.plan)
        by_rate = {}
        for c in resp.grid:
            by_rate.setdefault(c.realization_pct, []).append(c)

        for r, cells in by_rate.items():
            # Sắp xếp theo độ trễ tăng dần
            cells.sort(key=lambda x: x.delay_days)
            for i in range(len(cells) - 1):
                less_delay = cells[i]
                more_delay = cells[i + 1]
                self.assertGreaterEqual(
                    less_delay.min_balance_vnd,
                    more_delay.min_balance_vnd,
                    f"Vi phạm đơn điệu tại rate={r}%: delay={less_delay.delay_days} ({less_delay.min_balance_vnd}) < delay={more_delay.delay_days} ({more_delay.min_balance_vnd})"
                )

    def test_breaking_point_values(self):
        """Kiểm tra tính toán điểm gãy: tại trễ 0 ngày cần tối thiểu bao nhiêu % thu để giữ dự trữ 5tr."""
        # Thiếu 30tr ở Ngày 14, tiền ban đầu còn lại sau Ngày 0 là 5tr (bằng đúng min_reserve).
        # Do đó cần thu hồi đủ 30tr để giữ số dư >= 5tr: 30tr / 35tr = 85.7% -> làm tròn lên là 86%.
        min_safe_0 = find_min_safe_realization_pct(self.plan, delay_days=0)
        self.assertIsNotNone(min_safe_0)
        self.assertIn(min_safe_0, [85, 86])

        # Tại độ trễ 7 ngày: Khoản thu về Ngày 10 + 7 = Ngày 17 (sau Ngày 14).
        # Tại Ngày 14 tiền chưa về -> Thâm hụt bất kể tỷ lệ thu là bao nhiêu!
        min_safe_7 = find_min_safe_realization_pct(self.plan, delay_days=7)
        self.assertIsNone(min_safe_7)

        # Số ngày trễ tối đa chịu được ở mức thu 100%:
        # Khoản thu về Ngày 10. Đợt 2 chi Ngày 14.
        # Nếu trễ <= 3 ngày (về Ngày 13) -> OK (trước Ngày 14).
        # Nếu trễ 4 ngày (về Ngày 14): chi trước thu sau -> REJECTED!
        # Do đó max_safe_delay là 3 ngày!
        max_safe = find_max_safe_delay_days(self.plan, realization_pct=100)
        self.assertEqual(max_safe, 3)

    def test_stress_matrix_rest_endpoint(self):
        """Endpoint REST API trả về 200 và cấu trúc chuẩn."""
        payload = {
            "sku": "BOX-STRESS-API",
            "product_name": "Hộp carton API",
            "quantity": 1000,
            "unit": "hộp",
            "moq": 1000,
            "base_unit_price_vnd": 65000,
            "quote_valid_until_day": 14,
            "initial_cash_vnd": 40000000,
            "min_reserve_vnd": 5000000,
            "payment_schedule": [
                {"day": 0, "amount_vnd": 35000000, "label": "Đợt 1"},
                {"day": 14, "amount_vnd": 30000000, "label": "Đợt 2"},
            ],
            "expected_inflows": [
                {"day": 10, "amount_vnd": 35000000, "label": "Thu khách", "is_uncertain": True}
            ],
            "all_required_fields_confirmed": True,
        }
        resp = client.post("/api/morphos/stress-matrix", json=payload)
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(len(data["grid"]), 12)
        self.assertIn("breaking_point", data)
        self.assertIn("max_safe_delay_days_at_100", data["breaking_point"])
        self.assertEqual(data["breaking_point"]["max_safe_delay_days_at_100"], 3)


if __name__ == "__main__":
    unittest.main(verbosity=2)
