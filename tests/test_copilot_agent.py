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


def test_extended_copilot_tools_survival_margin_quotes_and_cfo():
    context = {
        "initial_cash_vnd": 30_000_000,
        "min_reserve_vnd": 5_000_000,
        "target_retail_price_vnd": 180_000,
        "platform_settlement_delay_days": 14,
        "fixed_costs": [
            {"day": 10, "amount_vnd": 12_000_000, "label": "Thuê kho", "recurs_monthly": True}
        ],
        "purchase_outflows": [
            {"day": 5, "amount_vnd": 20_000_000, "label": "Thanh toán xưởng"}
        ],
        "expected_inflows": [
            {"day": 12, "amount_vnd": 25_000_000, "description": "Đối soát Shopee", "is_realized": True}
        ],
        "confirmed_quotes": [
            {
                "quote_id": "Q-SUP-1",
                "supplier_name": "Xưởng A",
                "sku": "BOX-E1",
                "quantity": 500,
                "unit": "hộp",
                "moq": 500,
                "base_unit_price_vnd": 65_000,
                "payment_schedule": [{"day": 0, "amount_vnd": 32_500_000}],
            },
            {
                "quote_id": "Q-SUP-2",
                "supplier_name": "Xưởng B",
                "sku": "BOX-E1",
                "quantity": 500,
                "unit": "hộp",
                "moq": 500,
                "base_unit_price_vnd": 62_000,
                "payment_schedule": [
                    {"day": 0, "amount_vnd": 15_500_000},
                    {"day": 15, "amount_vnd": 15_500_000},
                ],
            },
        ],
    }

    # 1. evaluate_survival_levers
    levers_res = execute_copilot_tool("evaluate_survival_levers", {}, context)
    assert levers_res.success is True
    assert levers_res.ui_card_type == "lever_card"
    assert any(lv["lever_id"] == "LEVER_COMBO_SURVIVAL" for lv in levers_res.data["levers"])

    # 2. calculate_true_margin (uses target_retail_price_vnd + confirmed_quote COGS + workspace fixed_costs)
    margin_res = execute_copilot_tool("calculate_true_margin", {"tax_rate_pct": 1.5}, context)
    assert margin_res.success is True
    assert margin_res.ui_card_type == "margin_card"
    assert margin_res.data["fixed_overhead_used_vnd"] == 12_000_000
    assert margin_res.data["tax_per_order_vnd"] == 2_700

    # Refuses when both price and cogs are missing
    missing_margin = execute_copilot_tool("calculate_true_margin", {}, {})
    assert missing_margin.success is False

    # 3. compare_confirmed_quotes
    comp_res = execute_copilot_tool("compare_confirmed_quotes", {}, context)
    assert comp_res.success is True
    assert comp_res.ui_card_type == "quote_comparison_card"
    assert len(comp_res.data["items"]) == 2

    # 4. analyze_cfo_health
    cfo_res = execute_copilot_tool("analyze_cfo_health", {}, context)
    assert cfo_res.success is True
    assert cfo_res.ui_card_type == "cfo_health_card"
    assert cfo_res.data["upcoming_due_30d_vnd"] == 32_000_000


def test_copilot_analyze_market_workbench_tool():
    missing_res = execute_copilot_tool("analyze_market_workbench", {}, {})
    assert missing_res.success is False
    assert missing_res.ui_card_type is None

    mw_context = {
        "market_workbench": {
            "has_data": True,
            "kpis": {
                "total_gmv": 250_000_000,
                "total_orders": 1_200,
                "aov": 208_333,
                "cagr_pct": 18.5,
                "strategic_takeaways": ["Sàn dẫn đầu là Shopee (60%)."],
            },
            "concentration": {"cr4_pct": 62.4, "hhi": 1850, "seller_count": 6},
            "top_products": [
                {
                    "product_name": "Bình giữ nhiệt Inox 316",
                    "bcg_label": "Ngôi sao tăng trưởng",
                    "recommended_max_cogs": 85_000,
                }
            ],
            "platforms": [{"platform": "Shopee", "share_pct": 60.0}],
        }
    }
    res = execute_copilot_tool("analyze_market_workbench", {}, mw_context)
    assert res.success is True
    assert res.ui_card_type == "market_workbench_card"
    assert "250,000,000 VND" in res.summary_for_user
    assert "Bình giữ nhiệt Inox 316" in res.summary_for_user


def test_copilot_query_market_quant_screener_tool():
    mw_context = {
        "market_workbench": {
            "has_data": True,
            "concentration": {"cr4_pct": 55.0, "saturation_warning": False},
            "traffic_mix": {"total_creators": 80, "avg_affiliate_commission_pct": 10.0},
            "top_products": [
                {
                    "product_id": "THERM-316",
                    "product_name": "Bình giữ nhiệt Inox 316",
                    "platform": "TikTok Shop",
                    "category": "Gia dụng",
                    "seller_name": "EcoLife VN",
                    "traffic_channel": "video",
                    "creator_count": 58,
                    "avg_price": 190_000,
                    "recommended_max_cogs": 92_000,
                    "growth_pct": 51.1,
                    "gmv_total": 285_000_000,
                    "bcg_quadrant": "STAR",
                    "growth_driver": "PREMIUMIZATION",
                    "risk_adjusted_score": 88,
                },
                {
                    "product_id": "LAMP-DESK",
                    "product_name": "Đèn học LED chống cận",
                    "platform": "Shopee",
                    "category": "Gia dụng",
                    "seller_name": "HomeTech",
                    "traffic_channel": "search",
                    "creator_count": 23,
                    "avg_price": 328_000,
                    "recommended_max_cogs": 164_000,
                    "growth_pct": 21.7,
                    "gmv_total": 204_000_000,
                    "bcg_quadrant": "RISING_NICHE",
                    "growth_driver": "DEMAND_PULL",
                    "risk_adjusted_score": 76,
                },
            ],
        }
    }
    res = execute_copilot_tool(
        "query_market_quant_screener",
        {"platform": "TikTok Shop", "min_growth_pct": 30, "max_cogs_vnd": 100_000},
        mw_context,
    )
    assert res.success is True
    assert res.ui_card_type == "market_quant_screener_card"
    assert res.data["matched_count"] == 1
    assert res.data["matched_products"][0]["product_id"] == "THERM-316"
    assert "Bình giữ nhiệt Inox 316" in res.summary_for_user
