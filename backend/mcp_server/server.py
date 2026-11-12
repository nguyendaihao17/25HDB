"""
backend/mcp_server/server.py — MCP Server cho VIETBIZ GENESIS.
Tương thích với cả MCP v2.x (MCPServer) và MCP v1.x (FastMCP).
Cung cấp đúng 4 công cụ (Allowlist: Chỉ đọc & tính toán).
"""

from typing import Dict, Any, List, Optional

try:
    from mcp.server.mcpserver import MCPServer
    mcp = MCPServer("VietBizGenesisMCP")
except (ImportError, ModuleNotFoundError):
    try:
        from mcp.server.fastmcp import FastMCP
        mcp = FastMCP("VietBizGenesisMCP")
    except Exception:
        mcp = None

from backend.rag.hybrid_retriever import hybrid_search
from backend.engines.market_screener_a import score_niche_candidate
from backend.engines.morphos_engine_b import (
    MorphosInput,
    PriceTier,
    evaluate_morphos_plan,
)
from backend.engines.counterfactual_solver import compute_counterfactual_adjustments
from backend.ai.schemas import NicheCandidateInput


def _register_tools(server):
    if not server:
        return

    @server.tool()
    def search_market_evidence(query: str, workspace_id: str = "default") -> Dict[str, Any]:
        """
        Tìm kiếm bằng chứng thị trường bằng Hybrid RAG (BM25 FTS5 + Vector Cosine).
        Chỉ trả về các đoạn trích dẫn có căn cứ xác thực từ tài liệu đã nạp.
        """
        chunks = hybrid_search(workspace_id=workspace_id, query=query, top_k=5)
        return {
            "query": query,
            "workspace_id": workspace_id,
            "chunks_found": len(chunks),
            "results": chunks,
        }

    @server.tool()
    def evaluate_niche_4_criteria(candidate_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Chấm điểm ngách thị trường theo khung 4 tiêu chí (Chức năng A):
        1. Nhu cầu (Demand): 0-3
        2. Cạnh tranh (Competition): 0-3
        3. Năng lực (Capability): 0-3
        4. Vốn (Capital tie-up): 0-3
        Tối đa 12 điểm. Nếu thiếu dữ kiện tiêu chí nào sẽ trả về null cho tiêu chí đó.
        """
        candidate = NicheCandidateInput(**candidate_data)
        score_res = score_niche_candidate(candidate)
        return score_res.model_dump()

    @server.tool()
    def run_confirmed_morphos_simulation(plan_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Chạy động cơ tài chính xác định MORPHOS (Chức năng B).
        Đơn vị tính toán: VND nguyên đồng (int).
        Quy tắc cùng ngày: CHI TRƯỚC - THU SAU để kiểm tra thâm hụt tức thời.
        Trả về đúng 1 trong 3 trạng thái: DATA_INCOMPLETE, REJECTED, CONDITIONAL.
        """
        tiers = [
            PriceTier(
                min_qty=t["min_qty"],
                max_qty=t.get("max_qty"),
                unit_price_vnd=t["unit_price_vnd"],
            )
            for t in plan_data.get("price_tiers", [])
        ]
        plan = MorphosInput(
            sku=plan_data.get("sku", ""),
            product_name=plan_data.get("product_name", ""),
            quantity=plan_data.get("quantity"),
            unit=plan_data.get("unit", "hộp"),
            moq=plan_data.get("moq"),
            base_unit_price_vnd=plan_data.get("base_unit_price_vnd"),
            price_tiers=tiers,
            quote_valid_until_day=plan_data.get("quote_valid_until_day"),
            acceptance_day=plan_data.get("acceptance_day", 0),
            initial_cash_vnd=plan_data.get("initial_cash_vnd"),
            min_reserve_vnd=plan_data.get("min_reserve_vnd", 0),
            payment_schedule=[(item["day"], item["amount_vnd"], item["label"]) for item in plan_data.get("payment_schedule", [])],
            expected_inflows=[(item["day"], item["amount_vnd"], item["label"], item.get("is_uncertain", False)) for item in plan_data.get("expected_inflows", [])],
            inflow_realization_rate=plan_data.get("inflow_realization_rate", 1.0),
            inflow_delay_days=plan_data.get("inflow_delay_days", 0),
            shipping_fee_vnd=plan_data.get("shipping_fee_vnd"),
            tax_vnd=plan_data.get("tax_vnd"),
            other_cost_vnd=plan_data.get("other_cost_vnd"),
            all_required_fields_confirmed=plan_data.get("all_required_fields_confirmed", True),
            unconfirmed_field_names=plan_data.get("unconfirmed_field_names", []),
            spot_total_price_vnd=plan_data.get("spot_total_price_vnd"),
            spot_payment_day=plan_data.get("spot_payment_day", 0),
            short_term_loan_rate_annual=plan_data.get("short_term_loan_rate_annual", 0.15),
        )
        return evaluate_morphos_plan(plan)

    @server.tool()
    def compute_counterfactual_adjustments_tool(
        plan_data: Dict[str, Any],
        morphos_result: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Tính toán 4 đòn bẩy điều chỉnh khi MORPHOS kết luận REJECTED hoặc CONDITIONAL.
        """
        tiers = [
            PriceTier(
                min_qty=t["min_qty"],
                max_qty=t.get("max_qty"),
                unit_price_vnd=t["unit_price_vnd"],
            )
            for t in plan_data.get("price_tiers", [])
        ]
        plan = MorphosInput(
            sku=plan_data.get("sku", ""),
            product_name=plan_data.get("product_name", ""),
            quantity=plan_data.get("quantity"),
            unit=plan_data.get("unit", "hộp"),
            moq=plan_data.get("moq"),
            base_unit_price_vnd=plan_data.get("base_unit_price_vnd"),
            price_tiers=tiers,
            quote_valid_until_day=plan_data.get("quote_valid_until_day"),
            acceptance_day=plan_data.get("acceptance_day", 0),
            initial_cash_vnd=plan_data.get("initial_cash_vnd"),
            min_reserve_vnd=plan_data.get("min_reserve_vnd", 0),
            payment_schedule=[(item["day"], item["amount_vnd"], item["label"]) for item in plan_data.get("payment_schedule", [])],
            expected_inflows=[(item["day"], item["amount_vnd"], item["label"], item.get("is_uncertain", False)) for item in plan_data.get("expected_inflows", [])],
            inflow_realization_rate=plan_data.get("inflow_realization_rate", 1.0),
            inflow_delay_days=plan_data.get("inflow_delay_days", 0),
            shipping_fee_vnd=plan_data.get("shipping_fee_vnd"),
            tax_vnd=plan_data.get("tax_vnd"),
            other_cost_vnd=plan_data.get("other_cost_vnd"),
            all_required_fields_confirmed=plan_data.get("all_required_fields_confirmed", True),
            unconfirmed_field_names=plan_data.get("unconfirmed_field_names", []),
            spot_total_price_vnd=plan_data.get("spot_total_price_vnd"),
            spot_payment_day=plan_data.get("spot_payment_day", 0),
            short_term_loan_rate_annual=plan_data.get("short_term_loan_rate_annual", 0.15),
        )
        res = compute_counterfactual_adjustments(plan, morphos_result)
        return res.model_dump()


_register_tools(mcp)


# Raw function exports for direct in-process bridge execution
def search_market_evidence(query: str, workspace_id: str = "default") -> Dict[str, Any]:
    chunks = hybrid_search(workspace_id=workspace_id, query=query, top_k=5)
    return {
        "query": query,
        "workspace_id": workspace_id,
        "chunks_found": len(chunks),
        "results": chunks,
    }


def evaluate_niche_4_criteria(candidate_data: Dict[str, Any]) -> Dict[str, Any]:
    candidate = NicheCandidateInput(**candidate_data)
    score_res = score_niche_candidate(candidate)
    return score_res.model_dump()


def run_confirmed_morphos_simulation(plan_data: Dict[str, Any]) -> Dict[str, Any]:
    tiers = [
        PriceTier(
            min_qty=t["min_qty"],
            max_qty=t.get("max_qty"),
            unit_price_vnd=t["unit_price_vnd"],
        )
        for t in plan_data.get("price_tiers", [])
    ]
    plan = MorphosInput(
        sku=plan_data.get("sku", ""),
        product_name=plan_data.get("product_name", ""),
        quantity=plan_data.get("quantity"),
        unit=plan_data.get("unit", "hộp"),
        moq=plan_data.get("moq"),
        base_unit_price_vnd=plan_data.get("base_unit_price_vnd"),
        price_tiers=tiers,
        quote_valid_until_day=plan_data.get("quote_valid_until_day"),
        acceptance_day=plan_data.get("acceptance_day", 0),
        initial_cash_vnd=plan_data.get("initial_cash_vnd"),
        min_reserve_vnd=plan_data.get("min_reserve_vnd", 0),
        payment_schedule=[(item["day"], item["amount_vnd"], item["label"]) for item in plan_data.get("payment_schedule", [])],
        expected_inflows=[(item["day"], item["amount_vnd"], item["label"], item.get("is_uncertain", False)) for item in plan_data.get("expected_inflows", [])],
        inflow_realization_rate=plan_data.get("inflow_realization_rate", 1.0),
        inflow_delay_days=plan_data.get("inflow_delay_days", 0),
        shipping_fee_vnd=plan_data.get("shipping_fee_vnd"),
        tax_vnd=plan_data.get("tax_vnd"),
        other_cost_vnd=plan_data.get("other_cost_vnd"),
        all_required_fields_confirmed=plan_data.get("all_required_fields_confirmed", True),
        unconfirmed_field_names=plan_data.get("unconfirmed_field_names", []),
        spot_total_price_vnd=plan_data.get("spot_total_price_vnd"),
        spot_payment_day=plan_data.get("spot_payment_day", 0),
        short_term_loan_rate_annual=plan_data.get("short_term_loan_rate_annual", 0.15),
    )
    return evaluate_morphos_plan(plan)


def compute_counterfactual_adjustments_tool(
    plan_data: Dict[str, Any],
    morphos_result: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    tiers = [
        PriceTier(
            min_qty=t["min_qty"],
            max_qty=t.get("max_qty"),
            unit_price_vnd=t["unit_price_vnd"],
        )
        for t in plan_data.get("price_tiers", [])
    ]
    plan = MorphosInput(
        sku=plan_data.get("sku", ""),
        product_name=plan_data.get("product_name", ""),
        quantity=plan_data.get("quantity"),
        unit=plan_data.get("unit", "hộp"),
        moq=plan_data.get("moq"),
        base_unit_price_vnd=plan_data.get("base_unit_price_vnd"),
        price_tiers=tiers,
        quote_valid_until_day=plan_data.get("quote_valid_until_day"),
        acceptance_day=plan_data.get("acceptance_day", 0),
        initial_cash_vnd=plan_data.get("initial_cash_vnd"),
        min_reserve_vnd=plan_data.get("min_reserve_vnd", 0),
        payment_schedule=[(item["day"], item["amount_vnd"], item["label"]) for item in plan_data.get("payment_schedule", [])],
        expected_inflows=[(item["day"], item["amount_vnd"], item["label"], item.get("is_uncertain", False)) for item in plan_data.get("expected_inflows", [])],
        inflow_realization_rate=plan_data.get("inflow_realization_rate", 1.0),
        inflow_delay_days=plan_data.get("inflow_delay_days", 0),
        shipping_fee_vnd=plan_data.get("shipping_fee_vnd"),
        tax_vnd=plan_data.get("tax_vnd"),
        other_cost_vnd=plan_data.get("other_cost_vnd"),
        all_required_fields_confirmed=plan_data.get("all_required_fields_confirmed", True),
        unconfirmed_field_names=plan_data.get("unconfirmed_field_names", []),
        spot_total_price_vnd=plan_data.get("spot_total_price_vnd"),
        spot_payment_day=plan_data.get("spot_payment_day", 0),
        short_term_loan_rate_annual=plan_data.get("short_term_loan_rate_annual", 0.15),
    )
    res = compute_counterfactual_adjustments(plan, morphos_result)
    return res.model_dump()


if __name__ == "__main__":
    if mcp:
        mcp.run()
