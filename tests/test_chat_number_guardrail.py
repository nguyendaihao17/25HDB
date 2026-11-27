import unittest

from backend.ai.schemas import ChartSpec, ChatMessage, ChatResponse
from backend.main import _apply_chat_number_guardrail


class TestChatNumberGuardrail(unittest.TestCase):
    def test_blocks_unverified_financial_numbers(self):
        response = ChatResponse(
            reply="Biên lợi nhuận có thể tăng 17%.",
            model_id="test-model",
            status="SUCCESS_GEMINI_LIVE",
        )

        guarded = _apply_chat_number_guardrail(
            response,
            [ChatMessage(role="user", content="Phân tích biên lợi nhuận giúp tôi.")],
            {},
        )

        self.assertEqual(guarded.status, "BLOCKED_BY_NUMBER_GUARDRAIL")
        self.assertNotIn("17", guarded.reply)

    def test_accepts_numbers_present_in_server_context(self):
        response = ChatResponse(
            reply="Vốn đầu kỳ là 35,000,000 VND. Bước 1 là đối chiếu báo giá.",
            model_id="test-model",
            status="SUCCESS_GEMINI_LIVE",
        )

        guarded = _apply_chat_number_guardrail(
            response,
            [ChatMessage(role="user", content="Giải thích bối cảnh tài chính.")],
            {},
            trusted_context="Vốn đầu kỳ: 35.000.000 VND",
        )

        self.assertEqual(guarded.status, "SUCCESS_GEMINI_LIVE")
        self.assertIn("35,000,000 VND", guarded.reply)

    def test_blocks_unverified_numbers_in_chart_data(self):
        response = ChatResponse(
            reply="Biểu đồ so sánh chi phí.",
            model_id="test-model",
            status="SUCCESS_GEMINI_LIVE",
            chart_spec=ChartSpec(
                chart_type="bar",
                title="Chi phí dự kiến",
                x_key="name",
                y_keys=[{"key": "cost", "name": "Chi phí"}],
                data=[{"name": "Nhà cung cấp A", "cost": 87_000_000}],
                unit="VND",
            ),
        )

        guarded = _apply_chat_number_guardrail(
            response,
            [ChatMessage(role="user", content="So sánh nhà cung cấp.")],
            {},
        )

        self.assertEqual(guarded.status, "BLOCKED_BY_NUMBER_GUARDRAIL")
        self.assertIsNone(guarded.chart_spec)


if __name__ == "__main__":
    unittest.main()
