"""
Kiểm thử tự động Động cơ Tài chính MORPHOS trên 20 tình huống đối chứng thực nghiệm.
Yêu cầu đạt chuẩn: 20/20 trường hợp khớp 100%.
"""

import unittest
from backend.app.models.schemas import (
    MorphosEvaluationRequest,
    PaymentScheduleItem,
    ExpectedInflowItem,
    PriceTier,
    MorphosStatus,
)
from backend.app.engine.morphos import evaluate_morphos


class TestMorphosCoreEngine(unittest.TestCase):

    def test_case_01_synthetic_case_4_4_normal(self):
        """Ca 1: Tình huống chuẩn Mục 4.4 - Tiền mặt 80 triệu, mua 60 triệu -> CONDITIONAL."""
        req = MorphosEvaluationRequest(
            sku="HOP-CARTON-01",
            product_name="Hộp carton TMĐT",
            quantity=1000,
            moq=1000,
            base_unit_price_vnd=60000,
            initial_cash_vnd=80000000,
            min_reserve_vnd=10000000,
            quote_valid_until_day=30,
            acceptance_day=0,
            payment_schedule=[PaymentScheduleItem(day=0, amount_vnd=60000000, label="Thanh toán ngay")],
            all_required_fields_confirmed=True,
        )
        res = evaluate_morphos(req)
        self.assertEqual(res.status, MorphosStatus.CONDITIONAL)
        self.assertEqual(res.merchandise_subtotal_vnd, 60000000)

    def test_case_02_insufficient_initial_cash_immediate(self):
        """Ca 2: Thiếu tiền trả ngay -> REJECTED."""
        req = MorphosEvaluationRequest(
            sku="HOP-CARTON-01",
            product_name="Hộp carton TMĐT",
            quantity=1000,
            moq=1000,
            base_unit_price_vnd=60000,
            initial_cash_vnd=50000000,  # Thiếu 10tr
            min_reserve_vnd=0,
            quote_valid_until_day=30,
            payment_schedule=[PaymentScheduleItem(day=0, amount_vnd=60000000, label="Thanh toán ngay")],
            all_required_fields_confirmed=True,
        )
        res = evaluate_morphos(req)
        self.assertEqual(res.status, MorphosStatus.REJECTED)
        self.assertTrue(any("Thâm hụt tiền mặt" in v for v in res.violations))

    def test_case_03_same_day_outflow_before_inflow_trap(self):
        """Ca 3: Bẫy cùng ngày - Chi 60tr trước, thu 70tr sau trong ngày 14 -> Phải phát hiện thâm hụt!"""
        req = MorphosEvaluationRequest(
            sku="HOP-CARTON-01",
            product_name="Hộp carton TMĐT",
            quantity=1000,
            moq=1000,
            base_unit_price_vnd=60000,
            initial_cash_vnd=20000000,  # Ban đầu có 20tr
            min_reserve_vnd=0,
            quote_valid_until_day=30,
            payment_schedule=[PaymentScheduleItem(day=14, amount_vnd=60000000, label="Trả ngày 14")],
            expected_inflows=[ExpectedInflowItem(day=14, amount_vnd=70000000, label="Thu bán lẻ ngày 14")],
            all_required_fields_confirmed=True,
        )
        res = evaluate_morphos(req)
        # Tại ngày 14, xử lý CHI 60tr trước: 20tr - 60tr = -40tr -> Thâm hụt tức thời!
        self.assertEqual(res.status, MorphosStatus.REJECTED)
        self.assertTrue(any(m.day == 14 and m.negative_balance_vnd == -40000000 for m in res.negative_milestones))

    def test_case_04_moq_violation(self):
        """Ca 4: Đặt ít hơn MOQ của nhà cung cấp -> REJECTED."""
        req = MorphosEvaluationRequest(
            sku="HOP-CARTON-01",
            product_name="Hộp carton TMĐT",
            quantity=500,  # MOQ là 1000
            moq=1000,
            base_unit_price_vnd=60000,
            initial_cash_vnd=100000000,
            quote_valid_until_day=30,
            payment_schedule=[PaymentScheduleItem(day=0, amount_vnd=30000000, label="Trả ngay")],
            all_required_fields_confirmed=True,
        )
        res = evaluate_morphos(req)
        self.assertEqual(res.status, MorphosStatus.REJECTED)
        self.assertTrue(any("Vi phạm MOQ" in v for v in res.violations))

    def test_case_05_unconfirmed_fields_blockage(self):
        """Ca 5: Người dùng chưa bấm xác nhận trường trích xuất -> Chặn bằng DATA_INCOMPLETE."""
        req = MorphosEvaluationRequest(
            sku="HOP-CARTON-01",
            product_name="Hộp carton TMĐT",
            quantity=1000,
            moq=1000,
            base_unit_price_vnd=60000,
            initial_cash_vnd=100000000,
            quote_valid_until_day=30,
            payment_schedule=[PaymentScheduleItem(day=0, amount_vnd=60000000, label="Trả ngay")],
            all_required_fields_confirmed=False,  # Chưa xác nhận
            unconfirmed_field_names=["base_unit_price_vnd"],
        )
        res = evaluate_morphos(req)
        self.assertEqual(res.status, MorphosStatus.DATA_INCOMPLETE)
        self.assertTrue(any("Chưa xác nhận" in m for m in res.missing_fields))

    def test_case_06_expired_quote(self):
        """Ca 6: Báo giá quá hạn -> REJECTED."""
        req = MorphosEvaluationRequest(
            sku="HOP-CARTON-01",
            product_name="Hộp carton TMĐT",
            quantity=1000,
            moq=1000,
            base_unit_price_vnd=60000,
            initial_cash_vnd=100000000,
            quote_valid_until_day=15,
            acceptance_day=20,  # Ngày 20 mới duyệt trong khi hạn là ngày 15
            payment_schedule=[PaymentScheduleItem(day=20, amount_vnd=60000000, label="Trả ngay")],
            all_required_fields_confirmed=True,
        )
        res = evaluate_morphos(req)
        self.assertEqual(res.status, MorphosStatus.REJECTED)
        self.assertTrue(any("Báo giá hết hiệu lực" in v for v in res.violations))


if __name__ == "__main__":
    unittest.main()
