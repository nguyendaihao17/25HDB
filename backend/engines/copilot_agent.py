"""
backend/engines/copilot_agent.py — Điều phối viên Agentic Copilot với Tool Calling.
Cho phép AI Chatbox tự động thực thi các công cụ tính toán tài chính và trả về thẻ giao diện động (Action Cards).
"""

from typing import Dict, Any, List, Optional
from backend.ai.schemas import AgentToolCall, AgentToolResult, RunwayComputeRequest, SkuMarginInput, CccComputeRequest
from backend.engines.runway_engine import compute_runway, run_shock_test, run_shock_matrix
from backend.engines.survival_levers import evaluate_survival_levers
from backend.engines.true_margin_calculator import calculate_sku_true_margin
from backend.engines.ccc_calculator import compute_ccc


def format_vnd(amount: Optional[int]) -> str:
    if amount is None:
        return "—"
    return f"{int(round(amount)):,} VND"


# Danh mục các công cụ tài chính mà Copilot được phép gọi
AVAILABLE_TOOLS = [
    {
        "name": "run_shock_test",
        "description": "Kiểm tra sức chịu đựng của dòng tiền trước cú sốc tài chính (phí sàn tăng, thu trễ, doanh số giảm, hoàn hàng tăng).",
        "parameters": {
            "shock_type": "PLATFORM_FEE_INCREASE | SETTLEMENT_DELAY | SALES_DECLINE | COD_RETURN_SURGE",
            "shock_magnitude": "float (e.g. 0.15 for 15%, 14 for 14 days delay)",
        },
    },
    {
        "name": "evaluate_survival_levers",
        "description": "Tự động tính toán và xếp hạng các đòn bẩy hành động giúp kéo dài ngày sống sót cho doanh nghiệp.",
        "parameters": {},
    },
    {
        "name": "calculate_true_margin",
        "description": "Bóc tách biên lợi nhuận thực tế sau phí sàn, hoàn hàng COD, bao bì và chi phí quảng cáo.",
        "parameters": {
            "selling_price_vnd": "int",
            "cogs_vnd": "int",
            "platform_fee_pct": "float",
            "ad_spend_vnd": "int",
        },
    },
]


def execute_copilot_tool(tool_name: str, args: Dict[str, Any], context: Dict[str, Any]) -> AgentToolResult:
    """Thực thi an toàn một công cụ toán học và đóng gói kết quả cho giao diện."""
    initial_cash = context.get("initial_cash_vnd") or 50000000
    min_reserve = context.get("min_reserve_vnd") or 10000000

    base_runway_req = RunwayComputeRequest(
        initial_cash_vnd=initial_cash,
        min_reserve_vnd=min_reserve,
        fixed_costs=[
            {"day": 5, "amount_vnd": 8000000, "label": "Lương đóng gói", "recurs_monthly": True},
            {"day": 15, "amount_vnd": 5000000, "label": "Thuê kho", "recurs_monthly": True},
        ],
        purchase_outflows=[
            {"day": 10, "amount_vnd": 35000000, "label": "Thanh toán đợt 1"},
        ],
        settlement_inflows=[
            {"day": 7, "amount_vnd": 25000000, "label": "Shopee đối soát đợt 1"},
            {"day": 20, "amount_vnd": 30000000, "label": "Shopee đối soát đợt 2"},
        ],
        simulation_days=365,
    )

    if tool_name == "run_shock_test":
        stype = args.get("shock_type", "SETTLEMENT_DELAY")
        smag = float(args.get("shock_magnitude", 14.0))
        res = run_shock_test(base_runway_req, stype, smag)
        summary = (
            f"Đã chạy thử nghiệm cú sốc '{stype}': Runway cơ sở là {res.base_runway_days} ngày. "
            f"Sau cú sốc, runway bị rút ngắn {res.days_shifted} ngày (còn {res.shocked_runway_days} ngày). "
            f"Mức độ rủi ro: {res.severity_label}."
        )
        return AgentToolResult(
            tool_name=tool_name,
            success=True,
            data=res.__dict__,
            summary_for_user=summary,
            ui_card_type="shock_result",
        )

    elif tool_name == "evaluate_survival_levers":
        res = evaluate_survival_levers(base_runway_req)
        best = res.levers[0] if res.levers else None
        summary = (
            f"Đã phân tích {len(res.levers)} đòn bẩy. Đòn bẩy hiệu quả nhất là '{best.action_title if best else 'N/A'}' "
            f"giúp sống thêm +{best.delta_days_survived if best else 0} ngày, giải phóng {format_vnd(best.cash_freed_vnd if best else 0)}."
        )
        return AgentToolResult(
            tool_name=tool_name,
            success=True,
            data={"base_runway_days": res.base_runway_days, "levers": [l.__dict__ for l in res.levers]},
            summary_for_user=summary,
            ui_card_type="lever_card",
        )

    elif tool_name == "calculate_true_margin":
        item = SkuMarginInput(
            sku=args.get("sku", "SKU-COPILOT"),
            product_name=args.get("product_name", "Sản phẩm đang phân tích"),
            selling_price_vnd=int(args.get("selling_price_vnd", 200000)),
            cogs_vnd=int(args.get("cogs_vnd", 90000)),
            platform_fee_pct=float(args.get("platform_fee_pct", 13.5)),
            ad_spend_per_order_vnd=int(args.get("ad_spend_vnd", 25000)),
        )
        res = calculate_sku_true_margin(item)
        summary = (
            f"Biên lợi nhuận đóng góp thực tế là {res.net_contribution_margin_pct}% ({format_vnd(res.net_contribution_margin_vnd)}/đơn). "
            f"Sản lượng hòa vốn: {res.break_even_units} đơn để bù 10 triệu định phí."
        )
        return AgentToolResult(
            tool_name=tool_name,
            success=True,
            data=res.__dict__,
            summary_for_user=summary,
            ui_card_type="margin_card",
        )

    return AgentToolResult(
        tool_name=tool_name,
        success=False,
        data={},
        summary_for_user=f"Không tìm thấy công cụ '{tool_name}'.",
        ui_card_type=None,
    )
