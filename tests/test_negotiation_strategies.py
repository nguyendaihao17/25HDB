"""
tests/test_negotiation_strategies.py — Kiểm thử Cố Vấn Đàm Phán 3 Chiến Thuật.
Kiểm tra:
1. Sinh đúng 3 chiến thuật: CASHFLOW_FIRST, DISCOUNT_TRADE, SPLIT_SHIPMENT.
2. Server tự tính toán lại MORPHOS + solver, không tin dữ liệu client.
3. Ràng buộc bảo mật (Privacy): Tuyệt đối không để lộ initial_cash_vnd, min_reserve_vnd, expected_inflows hay trạng thái REJECTED.
4. Ràng buộc số học (Number Verification): Tất cả các số trong tin nhắn phải nằm trong tập số cho phép.
5. Kiểm chứng khả thi (verification.status_after, verification.min_balance_after_vnd).
"""

import unittest
from unittest.mock import MagicMock
from fastapi.testclient import TestClient

from backend.main import app
from backend.engines.morphos_engine_b import (
    MorphosInput,
    STATUS_CONDITIONAL,
    STATUS_REJECTED,
)
from backend.engines.negotiation_advisor import (
    generate_negotiation_strategies,
    compute_split_shipment,
    _extract_numbers_from_text,
)

client = TestClient(app)


class TestNegotiationStrategies(unittest.TestCase):
    def setUp(self):
        # Thiết lập một phương án mẫu gặp khó khăn về dòng tiền tại Ngày 14
        self.plan = MorphosInput(
            sku="BOX-TEST-01",
            product_name="Hộp carton in thương hiệu",
            quantity=1000,
            unit="hộp",
            moq=1000,
            base_unit_price_vnd=65000,
            quote_valid_until_day=14,
            initial_cash_vnd=40000000,
            min_reserve_vnd=5000000,
            # Chi 35tr ở ngày 0 (còn 5tr). Ngày 14 chi 30tr -> thâm hụt 25tr
            payment_schedule=[
                (0, 35000000, "Đợt 1"),
                (14, 30000000, "Đợt 2"),
            ],
            # Khoản thu 35tr về muộn ở Ngày 17
            expected_inflows=[(17, 35000000, "Khoản thu khách hàng", True)],
            all_required_fields_confirmed=True,
            spot_total_price_vnd=60000000,
        )

    def test_three_strategies_generated(self):
        """Sinh đủ 3 chiến thuật đàm phán chuẩn."""
        resp = generate_negotiation_strategies(self.plan)
        strat_ids = [s.strategy_id for s in resp.strategies]
        self.assertEqual(len(resp.strategies), 3)
        self.assertIn("CASHFLOW_FIRST", strat_ids)
        self.assertIn("DISCOUNT_TRADE", strat_ids)
        self.assertIn("SPLIT_SHIPMENT", strat_ids)

    def test_cashflow_first_delays_to_safe_day(self):
        """CASHFLOW_FIRST đề xuất lùi ngày thanh toán Đợt 2 sang Ngày 18 (an toàn sau khoản thu Ngày 17) và khả thi."""
        resp = generate_negotiation_strategies(self.plan)
        t1 = next(s for s in resp.strategies if s.strategy_id == "CASHFLOW_FIRST")
        self.assertTrue(t1.feasible)
        self.assertEqual(t1.params["proposed_day"], 18)
        self.assertIn("Ngày 18", t1.message_body)
        self.assertEqual(t1.verification.status_after, STATUS_CONDITIONAL)
        self.assertGreaterEqual(t1.verification.min_balance_after_vnd, 5000000)

    def test_discount_trade_uses_spot_price(self):
        """DISCOUNT_TRADE đề xuất thanh toán giá ngay 60tr thay vì 65tr."""
        resp = generate_negotiation_strategies(self.plan)
        t2 = next(s for s in resp.strategies if s.strategy_id == "DISCOUNT_TRADE")
        self.assertEqual(t2.params["spot_total_price_vnd"], 60000000)
        self.assertEqual(t2.params["saving_vnd"], 5000000)
        self.assertIn("60,000,000", t2.message_body)
        # Vốn chỉ có 40tr -> Không thể thanh toán ngay 60tr -> infeasible được giải thích rõ
        self.assertFalse(t2.feasible)
        self.assertIsNotNone(t2.infeasible_reason)

    def test_split_shipment_splits_quantities_and_amounts(self):
        """SPLIT_SHIPMENT chia đều 2 lô 500 hộp (32.5tr) giao Ngày 0 và Ngày 18."""
        resp = generate_negotiation_strategies(self.plan)
        t3 = next(s for s in resp.strategies if s.strategy_id == "SPLIT_SHIPMENT")
        self.assertTrue(t3.feasible)
        self.assertEqual(t3.params["qty_batch1"], 500)
        self.assertEqual(t3.params["amt_batch1"], 32500000)
        self.assertEqual(t3.params["split_day"], 18)
        self.assertIn("500", t3.message_body)
        self.assertIn("32,500,000", t3.message_body)

    def test_privacy_invariant_strictly_enforced(self):
        """Tuyệt đối không để lộ vốn ban đầu, dự trữ tối thiểu, dòng thu hay trạng thái REJECTED."""
        resp = generate_negotiation_strategies(self.plan)
        for s in resp.strategies:
            body = s.message_body.lower()
            # 1. Không chứa số tiền mặt ban đầu (40tr)
            self.assertNotIn("40.000.000", body)
            self.assertNotIn("40,000,000", body)
            self.assertNotIn("40000000", body)
            # 2. Không chứa số dự trữ tối thiểu (5tr)
            # Lưu ý 5tr có thể trùng khoản tiết kiệm saving_vnd của discount, nhưng không được nhắc là 'dự trữ' hay 'min_reserve'
            self.assertNotIn("dự trữ tối thiểu", body)
            self.assertNotIn("số dư khả dụng", body)
            self.assertNotIn("thâm hụt dòng tiền", body)
            self.assertNotIn("không đủ tiền", body)
            self.assertNotIn("rejected", body)
            self.assertNotIn("conditional", body)
            self.assertNotIn("morphos", body)

    def test_gemini_hallucinated_numbers_triggers_template_fallback(self):
        """Nếu Gemini bịa thêm số lạ không nằm trong tập số cho phép, hệ thống tự động fallback về template an toàn."""
        # Mock gateway trả về tin nhắn chứa số bịa '999999999'
        mock_gateway = MagicMock()
        mock_gateway.client = True
        mock_gateway.api_key = "test-key"
        mock_gateway.generate_text.return_value = "Xin chào nhà cung cấp, chúng tôi muốn trả 999999999 VND."

        resp = generate_negotiation_strategies(self.plan, gateway=mock_gateway)
        t1 = next(s for s in resp.strategies if s.strategy_id == "CASHFLOW_FIRST")
        # Phải từ chối tin nhắn bịa số và dùng template gốc
        self.assertNotIn("999999999", t1.message_body)
        self.assertIn("Đợt 2 từ Ngày 14 sang Ngày 18", t1.message_body)

    def test_cash_gap_is_from_morphos_and_numbers_are_masked_from_gemini(self):
        mock_gateway = MagicMock()
        mock_gateway.client = True
        mock_gateway.api_key = "test-key"
        received_prompts = []

        def return_masked_prompt(*, prompt, **_kwargs):
            received_prompts.append(prompt)
            return prompt

        mock_gateway.generate_text.side_effect = return_masked_prompt
        resp = generate_negotiation_strategies(self.plan, gateway=mock_gateway)
        cashflow_first = next(s for s in resp.strategies if s.strategy_id == "CASHFLOW_FIRST")

        self.assertIn("Ngày 14", cashflow_first.message_body)
        self.assertIn("-25,000,000 VND", cashflow_first.message_body)
        self.assertIn("30,000,000 VND", cashflow_first.message_body)
        self.assertEqual(cashflow_first.draft_source, "gemini")
        self.assertTrue(received_prompts)
        self.assertTrue(all("30,000,000" not in prompt and "-25,000,000" not in prompt for prompt in received_prompts))
        self.assertTrue(all("<<FACT_" in prompt for prompt in received_prompts))


if __name__ == "__main__":
    unittest.main(verbosity=2)
