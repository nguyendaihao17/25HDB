import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.ai.gemini_gateway import gateway
from backend.database.db_manager import db
from backend.main import app


client = TestClient(app)


class TestChatHistory(unittest.TestCase):
    def setUp(self):
        db.clear_advisor_chat_history("default")

    def tearDown(self):
        db.clear_advisor_chat_history("default")
        db.clear_advisor_chat_history("workspace-other")

    def test_chat_turn_is_persisted_and_can_be_cleared(self):
        with patch.object(gateway, "_client", None), patch(
            "backend.main._generate_chat_expert_response",
            return_value="Câu trả lời kiểm thử.",
        ):
            chat_response = client.post(
                "/api/chat",
                json={
                    "messages": [{"role": "user", "content": "Kiểm tra lịch sử chat"}],
                    "context": {"current_step": "step2", "product_name": "Sản phẩm thử"},
                },
            )

        self.assertEqual(chat_response.status_code, 200, chat_response.text)
        history_response = client.get("/api/chat/history")
        self.assertEqual(history_response.status_code, 200)
        self.assertEqual(history_response.headers["cache-control"], "no-store")
        turns = history_response.json()["turns"]
        self.assertEqual(len(turns), 1)
        self.assertEqual(turns[0]["question"], "Kiểm tra lịch sử chat")
        self.assertEqual(turns[0]["context"]["current_step"], "step2")
        self.assertEqual(turns[0]["reply"]["reply"], "Câu trả lời kiểm thử.")

        clear_response = client.delete("/api/chat/history")
        self.assertEqual(clear_response.status_code, 200, clear_response.text)
        self.assertTrue(clear_response.json()["cleared"])
        self.assertEqual(client.get("/api/chat/history").json()["turns"], [])

    def test_history_queries_are_scoped_to_workspace(self):
        db.save_advisor_chat_turn(
            workspace_id="workspace-other",
            question="Không thuộc workspace hiện tại",
            context={},
            reply={"reply": "Nội dung riêng", "model_id": "test", "status": "SUCCESS"},
        )

        response = client.get("/api/chat/history")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["turns"], [])


if __name__ == "__main__":
    unittest.main()
