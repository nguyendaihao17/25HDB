from unittest.mock import MagicMock, patch

from backend.ai.gemini_gateway import gateway
from backend.ai.schemas import ChatMessage, ChatRequest
from backend.database.db_manager import db
from backend.engines.copilot_agent import (
    CopilotToolPlan,
    execute_copilot_tool,
    plan_copilot_tool,
)
from backend.main import handle_chat_message


def test_runway_tool_uses_workspace_inputs_without_sample_defaults():
    context = {
        "initial_cash_vnd": 1_000_000,
        "min_reserve_vnd": 200_000,
        "fixed_costs": [
            {"day": 10, "amount_vnd": 500_000, "label": "Chi phí kho", "recurs_monthly": False}
        ],
        "purchase_outflows": [],
        "expected_inflows": [
            {"day": 5, "amount_vnd": 300_000, "description": "Đối soát", "is_realized": True}
        ],
    }

    result = execute_copilot_tool("analyze_runway", {}, context)

    assert result.success is True
    assert result.data["basis"]["initial_cash_vnd"] == 1_000_000
    assert result.data["basis"]["fixed_costs"] == context["fixed_costs"]
    assert result.data["basis"]["settlement_inflows"][0]["amount_vnd"] == 300_000


def test_runway_tool_refuses_to_fill_missing_workspace_inputs():
    result = execute_copilot_tool("analyze_runway", {}, {})

    assert result.success is False
    assert result.data == {}
    assert "Chưa đủ dữ liệu" in result.summary_for_user
    assert "50,000,000" not in result.summary_for_user


def test_shock_tool_requires_explicit_magnitude():
    context = {
        "initial_cash_vnd": 1_000_000,
        "min_reserve_vnd": 0,
        "fixed_costs": [{"day": 10, "amount_vnd": 100_000, "label": "Chi", "recurs_monthly": False}],
        "purchase_outflows": [],
        "expected_inflows": [],
    }

    result = execute_copilot_tool(
        "run_shock_test",
        {"shock_type": "SETTLEMENT_DELAY"},
        context,
    )

    assert result.success is False
    assert "mức độ cụ thể" in result.summary_for_user


def test_tool_planner_uses_structured_model_output():
    expected = CopilotToolPlan(tool_name="analyze_runway")

    class FakeGateway:
        def generate_structured(self, **kwargs):
            assert kwargs["response_schema"] is CopilotToolPlan
            assert "conversation" in kwargs["user_prompt"]
            return expected

    result = plan_copilot_tool(
        FakeGateway(),
        [{"role": "user", "content": "Phân tích runway của tôi"}],
    )

    assert result.tool_name == "analyze_runway"


def test_chat_executes_model_selected_tool_with_saved_workspace_data():
    original_context = db.get_business_context("default")
    db.save_business_context(
        workspace_id="default",
        context={
            "initial_cash_vnd": 1_000_000,
            "min_reserve_vnd": 200_000,
            "fixed_costs": [
                {"day": 10, "amount_vnd": 500_000, "label": "Chi phí kho", "recurs_monthly": False}
            ],
            "purchase_outflows": [],
            "expected_inflows": [
                {"day": 5, "amount_vnd": 300_000, "description": "Đối soát", "is_realized": True}
            ],
        },
    )
    try:
        fake_client = MagicMock()
        with patch.object(gateway, "_client", fake_client), \
             patch.object(gateway, "api_key", "test-key"), \
             patch(
                 "backend.main.plan_copilot_tool",
                 return_value=CopilotToolPlan(tool_name="analyze_runway"),
             ), \
             patch.object(
                 gateway,
                 "generate_chat_text",
                 return_value="Phân tích từ dòng tiền đã lưu.",
             ) as mock_chat:
            response = handle_chat_message(
                ChatRequest(
                    messages=[
                        ChatMessage(role="user", content="Phân tích runway của tôi")
                    ]
                ),
                workspace="default",
            )

        assert response.tool_result is not None
        assert response.tool_result.success is True
        assert response.tool_result.data["basis"]["initial_cash_vnd"] == 1_000_000
        assert "<ket_qua_cong_cu_may_chu>" in mock_chat.call_args.kwargs["messages"][-1]["content"]
    finally:
        if original_context is None:
            db.execute("DELETE FROM business_context WHERE workspace_id = ?", ("default",))
        else:
            db.save_business_context("default", original_context)
