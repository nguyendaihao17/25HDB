"""
tests/test_chat_and_integrity_enhancements.py — Kiểm thử toàn diện tính toàn vẹn dữ liệu Chatbox và Đồng bộ Server.

Bao gồm:
1. (a) Chat 15 lượt liên tiếp không lỗi (status 200, phản hồi hợp lệ).
2. (b) Ca mô phỏng có vốn X thì chat giải thích đúng vốn X (không tự điền 50 triệu ngầm).
       Khi thiếu bối cảnh tài chính, backend thông báo chưa thiết lập, không tự điền 50tr/10tr.
3. (c) Kho rỗng thì biểu đồ ở trạng thái trống (data: [], không có Xưởng A/B 42tr/38.5tr mẫu).
4. Rate-limit trên /api/chat được áp dụng đúng (30 req / 60s).
5. Bộ giải counterfactual không bị lỗi kiểu dữ liệu (AttributeError) khi tính toán khuyến nghị.
"""

import unittest
from fastapi.testclient import TestClient

from backend.main import app, _generate_chat_expert_response, sanitize_copilot_reply
from backend.ai.gemini_gateway import gateway
from backend.engines.morphos_engine_b import evaluate_morphos_plan, MorphosInput
from backend.engines.counterfactual_solver import compute_counterfactual_adjustments
from backend.middleware import RATE_LIMIT_RULES, reset_rate_limit_store

client = TestClient(app)


class TestChatAndIntegrityEnhancements(unittest.TestCase):
    def setUp(self):
        # Reset rate limit records để tránh ảnh hưởng giữa các test
        reset_rate_limit_store()

    def tearDown(self):
        reset_rate_limit_store()

    def test_internal_action_markers_are_removed_without_losing_markdown_or_latex(self):
        reply = "Kết quả **an toàn** [ui_actions] navigate_workspace() và navigate_workspace $x^2$."

        cleaned = sanitize_copilot_reply(reply)

        self.assertNotIn("[ui_actions]", cleaned)
        self.assertNotIn("navigate_workspace", cleaned)
        self.assertIn("**an toàn**", cleaned)
        self.assertIn("$x^2$", cleaned)

    def test_a_chat_15_consecutive_turns_without_error(self):
        """(a) Chat 15 lượt liên tiếp không lỗi."""
        history = []
        for turn_idx in range(1, 16):
            user_msg = f"Lượt hỏi thứ {turn_idx}: Tư vấn cho tôi về quản trị rủi ro dòng tiền và đàm phán thanh toán"
            messages = history + [{"role": "user", "content": user_msg}]
            # Giữ tối đa 20 tin nhắn như ràng buộc của API
            if len(messages) > 20:
                messages = messages[-20:]

            payload = {
                "messages": messages,
                "context": {
                    "sku": "SKU-TEST-15TURNS",
                    "product_name": "Sản phẩm thử nghiệm 15 lượt",
                    "current_step": "step3"
                }
            }
            res = client.post("/api/chat", json=payload)
            self.assertEqual(res.status_code, 200, f"Lượt {turn_idx} trả về status {res.status_code}: {res.text}")
            data = res.json()
            self.assertIn("reply", data)
            self.assertTrue(len(data["reply"]) > 0, f"Lượt {turn_idx} có phản hồi rỗng")
            self.assertIn("status", data)

            # Cập nhật lịch sử hội thoại cho lượt tiếp theo
            history.append({"role": "user", "content": user_msg})
            history.append({"role": "assistant", "content": data["reply"][:500]})

    def test_b_scenario_with_capital_x_explains_exact_x_not_50m(self):
        """(b) Ca mô phỏng có vốn X thì chat giải thích đúng vốn X (không biến thành 50 triệu)."""
        capital_x = 35_000_000
        reserve_y = 7_000_000

        # Tình huống 1: Gửi context có initial_cash_vnd = 35,000,000
        payload = {
            "messages": [
                {"role": "user", "content": "Phân tích khả năng dòng tiền với số vốn hiện tại"}
            ],
            "context": {
                "sku": "SKU-CAPITAL-X",
                "product_name": "Sản phẩm test vốn X",
                "initial_cash_vnd": capital_x,
                "min_reserve_vnd": reserve_y,
                "current_step": "step3"
            }
        }
        res = client.post("/api/chat", json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        reply = data["reply"]

        # Phản hồi phải nhắc đến vốn X = 35,000,000 VND và KHÔNG tự điền 50,000,000 VND
        self.assertIn("35,000,000", reply, "Phản hồi không hiển thị đúng mức vốn X (35,000,000 VND)")
        self.assertNotIn("50,000,000", reply, "Phản hồi tự động điền giá trị ngầm 50,000,000 VND")

        # Tình huống 2: Hoàn toàn không có bối cảnh tài chính
        payload_no_context = {
            "messages": [
                {"role": "user", "content": "Tư vấn tình hình tài chính cho tôi"}
            ],
            "context": {
                "sku": "SKU-NO-CONTEXT",
                "current_step": "step1"
            }
        }
        res_no_ctx = client.post("/api/chat", json=payload_no_context)
        self.assertEqual(res_no_ctx.status_code, 200)
        reply_no_ctx = res_no_ctx.json()["reply"]
        # Phải nêu rõ chưa thiết lập bối cảnh tài chính, không tự chế 50tr
        self.assertIn("Chưa thiết lập", reply_no_ctx)
        self.assertNotIn("50,000,000", reply_no_ctx)

    def test_c_empty_repository_chart_in_empty_state(self):
        """(c) Kho rỗng thì biểu đồ ở trạng thái trống, không vẽ số mẫu 42tr / 38.5tr."""
        # Gọi trực tiếp qua API chat với yêu cầu vẽ biểu đồ khi kho rỗng
        payload = {
            "messages": [
                {"role": "user", "content": "Vẽ cho tôi biểu đồ chi phí các nhà cung cấp"}
            ],
            "context": {
                "current_step": "step2"
            }
        }
        # Tắt client live để kiểm tra luồng tạo biểu đồ từ server engine
        original_client = gateway._client
        try:
            gateway._client = None
            res = client.post("/api/chat", json=payload)
            self.assertEqual(res.status_code, 200)
            data = res.json()
            reply = data["reply"]

            # Kiểm tra biểu đồ không chứa số liệu xưởng mẫu bịa đặt
            self.assertNotIn("42000000", reply)
            self.assertNotIn("38500000", reply)
            self.assertNotIn("Xưởng A (Mẫu)", reply)
            self.assertNotIn("Xưởng B (Mẫu)", reply)

            # Chart spec nếu có phải có data rỗng và hướng dẫn tiếp theo
            chart_spec = data.get("chart_spec")
            if chart_spec:
                self.assertEqual(len(chart_spec.get("data", [])), 0)
                self.assertIn("trống", chart_spec.get("description", "").lower())

            # Text phản hồi cũng phải nêu rõ kho rỗng và hướng dẫn bước tiếp theo
            self.assertIn("trống", reply.lower())
            self.assertTrue("bước 2" in reply.lower() or "báo giá" in reply.lower())
        finally:
            gateway._client = original_client

    def test_rate_limit_applied_to_api_chat(self):
        """Rate limit trên /api/chat được áp dụng đúng quy tắc (30 req / 60s)."""
        self.assertIn("/api/chat", RATE_LIMIT_RULES)
        limit, window = RATE_LIMIT_RULES["/api/chat"]
        self.assertEqual(limit, 30)
        self.assertEqual(window, 60)

        # Gửi liên tiếp 30 requests hợp lệ
        payload = {
            "messages": [{"role": "user", "content": "Kiểm tra giới hạn tần suất"}]
        }
        for i in range(limit):
            r = client.post("/api/chat", json=payload)
            self.assertEqual(r.status_code, 200, f"Request {i+1} bị lỗi {r.status_code}")

        # Request thứ 31 phải bị chặn 429
        r_blocked = client.post("/api/chat", json=payload)
        self.assertEqual(r_blocked.status_code, 429)
        self.assertIn("Rate limit exceeded", r_blocked.json().get("detail", ""))

    def test_counterfactual_solver_type_safety(self):
        """Bộ giải counterfactual nhận eval_res dict mà không bị AttributeError."""
        plan = MorphosInput(
            sku="SKU-CF-SAFETY",
            product_name="Sản phẩm kiểm thử an toàn kiểu",
            quantity=1000,
            unit="hộp",
            moq=1000,
            base_unit_price_vnd=50000,
            shipping_fee_vnd=2000000,
            tax_vnd=5000000,
            quote_valid_until_day=30,
            initial_cash_vnd=10000000,
            min_reserve_vnd=5000000,
            payment_schedule=[(0, 57000000, "Thanh toán 100%")],
            expected_inflows=[(30, 60000000, "Bán hàng", True)],
            all_required_fields_confirmed=True,
        )
        eval_res = evaluate_morphos_plan(plan)
        self.assertEqual(eval_res["status"], "REJECTED")
        self.assertTrue(len(eval_res["negative_milestones"]) > 0)

        # Gọi hàm compute_counterfactual_adjustments với dict eval_res
        cf_res = compute_counterfactual_adjustments(plan, eval_res)
        self.assertIsNotNone(cf_res)
        self.assertTrue(len(cf_res.recommended_adjustments) > 0)


if __name__ == "__main__":
    unittest.main()
