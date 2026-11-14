"""
backend/mcp_server/server.py — MCP Server chính thức cho VIETBIZ GENESIS qua FastMCP.
Cung cấp các công cụ trong Allowlist: Chỉ đọc & tính toán xác định.
Tuân thủ ranh giới: AI đọc & giải thích — Mã nguồn tính toán — Doanh nghiệp xác nhận.
"""

from typing import Dict, Any, List, Optional
from fastmcp import FastMCP

from backend.rag.hybrid_retriever import hybrid_search
from backend.engines.market_screener_a import score_niche_candidate
from backend.engines.morphos_engine_b import (
    MorphosInput,
    PriceTier,
    evaluate_morphos_plan,
)
from backend.engines.counterfactual_solver import (
    compute_counterfactual_adjustments,
    solve_morphos_counterfactuals,
)
from backend.engines.quote_validator import compute_quote_hash
from backend.database.db_manager import db
from backend.ai.schemas import NicheCandidateInput

mcp = FastMCP("VietBiz-Genesis-MCP-Server")


# ============================================================================
# 1. TRUY XUẤT BẰNG CHỨNG HYBRID RAG
# ============================================================================

@mcp.tool()
def search_market_rag(
    query: str,
    version_id: str = "v1.0-production",
    top_k: int = 5,
) -> Dict[str, Any]:
    """
    Truy xuất bằng chứng thị trường, khách hàng và ngành hàng từ Data Hub bằng Hybrid RAG (FTS5 BM25 + Gemini Vector Embeddings).
    Luôn trả về đoạn nguồn nguyên văn (verbatim_quote), nguồn tham chiếu, kỳ dữ liệu và nhãn phân loại (actual/assumption/synthetic).
    """
    chunks = hybrid_search(workspace_id="default", query=query, version_id=version_id, top_k=top_k)

    records = []
    for c in chunks:
        records.append({
            "chunk_id": c.get("chunk_id", ""),
            "verbatim_quote": c.get("content", ""),
            "source_ref": c.get("filename", "Data Hub Document"),
            "page_number": c.get("page_number", 1),
            "period": c.get("period", ""),
            "data_label": c.get("data_label", "assumption"),
            "provenance": c.get("provenance", "user_upload"),
            "rrf_score": c.get("rrf_score", 0.0),
            "bm25_rank": c.get("bm25_rank"),
            "vector_rank": c.get("vector_rank"),
        })

    return {
        "query": query,
        "version_id": version_id,
        "total_results": len(records),
        "records": records,
    }


# ============================================================================
# 2. ĐỘNG CƠ MORPHOS & BỘ GIẢI PHẢN THỰC (COUNTERFACTUAL SOLVER)
# ============================================================================

@mcp.tool()
def evaluate_confirmed_morphos_plan(
    quote_id: str,
    sku: str,
    quantity: int,
    moq: int,
    unit_price_vnd: int,
    quote_valid_until_day: int,
    initial_cash_vnd: int,
    payment_schedule: List[Dict[str, Any]],
    expected_inflows: List[Dict[str, Any]] = [],
    spot_total_price_vnd: int = 0,
    shipping_fee_vnd: int = 0,
    tax_vnd: int = 0,
    other_cost_vnd: int = 0,
) -> Dict[str, Any]:
    """
    Chạy động cơ tính toán dòng tiền xác định MORPHOS trên đơn vị VND nguyên đồng và giải bài toán ngược (Counterfactual Solver).
    QUY TẮC BẮT BUỘC: Kiểm tra quote_id và snapshot hash trực tiếp trong DB. Nếu thiếu hoặc sai lệch -> DATA_INCOMPLETE.
    """
    if not quote_id or not str(quote_id).strip():
        return {
            "status": "DATA_INCOMPLETE",
            "reason": "Thiếu mã báo giá (quote_id). Bắt buộc người dùng phải xác nhận qua hệ thống trước khi đánh giá MORPHOS.",
            "missing_fields": ["quote_id"],
        }

    snapshot = db.get_confirmed_quote(quote_id)
    if not snapshot:
        return {
            "status": "DATA_INCOMPLETE",
            "reason": f"Không tìm thấy snapshot xác nhận cho quote_id '{quote_id}' trong DB.",
            "missing_fields": ["quote_id hợp lệ đã lưu snapshot"],
        }

    saved_payload = {}
    try:
        saved_payload = json.loads(snapshot.get("confirmed_payload_json", "{}"))
    except Exception:
        pass

    ship_vnd = int(saved_payload.get("shipping_fee_vnd", shipping_fee_vnd))
    t_vnd = int(saved_payload.get("tax_vnd", tax_vnd))
    oth_vnd = int(saved_payload.get("other_cost_vnd", other_cost_vnd))
    saved_spot_vnd = int(saved_payload.get("spot_total_price_vnd", 0))

    current_hash = compute_quote_hash({
        "sku": sku,
        "quantity": quantity,
        "moq": moq,
        "base_unit_price_vnd": unit_price_vnd,
        "shipping_fee_vnd": ship_vnd,
        "tax_vnd": t_vnd,
        "other_cost_vnd": oth_vnd,
        "spot_total_price_vnd": saved_spot_vnd,
        "quote_valid_until_day": quote_valid_until_day,
        "payment_schedule": payment_schedule,
    })
    if current_hash != snapshot["content_hash"]:
        return {
            "status": "DATA_INCOMPLETE",
            "reason": "Nội dung báo giá đã bị thay đổi so với bản snapshot đã xác nhận trong DB (sai lệch hash).",
            "missing_fields": ["Báo giá toàn vẹn"],
        }

    # Chuẩn hóa lịch thanh toán
    parsed_schedule = []
    for idx, item in enumerate(payment_schedule):
        d = int(item.get("day", 0))
        amt = int(item.get("amount_vnd", item.get("amount", 0)))
        lbl = item.get("label", f"Đợt {idx + 1}")
        parsed_schedule.append((d, amt, lbl))

    # Chuẩn hóa dòng tiền thu dự kiến
    parsed_inflows = []
    for idx, item in enumerate(expected_inflows):
        d = int(item.get("day", 0))
        amt = int(item.get("amount_vnd", item.get("amount", 0)))
        lbl = item.get("label", f"Khoản thu {idx + 1}")
        uncertain = bool(item.get("is_uncertain", True))
        parsed_inflows.append((d, amt, lbl, uncertain))

    plan = MorphosInput(
        sku=sku,
        product_name=sku,
        quantity=quantity,
        unit="hộp",
        moq=moq,
        base_unit_price_vnd=unit_price_vnd,
        quote_valid_until_day=quote_valid_until_day,
        initial_cash_vnd=initial_cash_vnd,
        min_reserve_vnd=0,
        payment_schedule=parsed_schedule,
        expected_inflows=parsed_inflows,
        all_required_fields_confirmed=True,
        shipping_fee_vnd=ship_vnd,
        tax_vnd=t_vnd,
        other_cost_vnd=oth_vnd,
        spot_total_price_vnd=spot_total_price_vnd if spot_total_price_vnd > 0 else None,
    )

    morphos_result = evaluate_morphos_plan(plan)
    counterfactual = compute_counterfactual_adjustments(plan, morphos_result)

    return {
        "status": morphos_result["status"],
        "sku": sku,
        "quantity": quantity,
        "moq": moq,
        "unit_price_vnd": unit_price_vnd,
        "merchandise_subtotal_vnd": morphos_result.get("merchandise_subtotal_vnd"),
        "total_scheduled_payment_vnd": morphos_result.get("total_scheduled_payment_vnd"),
        "ending_cash_balance_vnd": morphos_result.get("ending_cash_balance_vnd"),
        "violations": morphos_result.get("violations", []),
        "conditional_notes": morphos_result.get("conditional_notes", []),
        "negative_milestones": morphos_result.get("negative_milestones", []),
        "implicit_capital_analysis": morphos_result.get("implicit_capital_analysis"),
        "counterfactual_adjustments": {
            "solver_status": counterfactual.solver_status,
            "adjustments_count": counterfactual.adjustments_count,
            "recommended_adjustments": counterfactual.recommended_adjustments,
            "max_day0_payment_vnd": counterfactual.max_day0_payment_vnd,
            "earliest_safe_batch2_day": counterfactual.earliest_safe_batch2_day,
            "min_required_inflow_vnd": counterfactual.min_required_inflow_vnd,
            "max_affordable_qty": counterfactual.max_affordable_qty,
            "notes": counterfactual.notes,
        },
    }


# ============================================================================
# 3. CHỨC NĂNG A: SÀNG LỌC NGÁCH 4 TIÊU CHÍ (ALLOWLIST)
# ============================================================================

@mcp.tool()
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


# ============================================================================
# ALIAS FUNCTIONS CHO CẦU NỐI IN-PROCESS
# ============================================================================

def search_market_evidence(query: str, workspace_id: str = "default") -> Dict[str, Any]:
    return search_market_rag(query=query, top_k=5)


def run_confirmed_morphos_simulation(plan_data: Dict[str, Any]) -> Dict[str, Any]:
    return evaluate_confirmed_morphos_plan(
        quote_id=plan_data.get("quote_id", ""),
        sku=plan_data.get("sku", ""),
        quantity=plan_data.get("quantity", 0),
        moq=plan_data.get("moq", 0),
        unit_price_vnd=plan_data.get("base_unit_price_vnd", plan_data.get("unit_price_vnd", 0)),
        quote_valid_until_day=plan_data.get("quote_valid_until_day", 0),
        initial_cash_vnd=plan_data.get("initial_cash_vnd", 0),
        payment_schedule=plan_data.get("payment_schedule", []),
        expected_inflows=plan_data.get("expected_inflows", []),
        spot_total_price_vnd=plan_data.get("spot_total_price_vnd", 0),
        shipping_fee_vnd=plan_data.get("shipping_fee_vnd", plan_data.get("shipping_vnd", 0)),
        tax_vnd=plan_data.get("tax_vnd", plan_data.get("vat_vnd", 0)),
        other_cost_vnd=plan_data.get("other_cost_vnd", plan_data.get("other_fees_vnd", 0)),
    )


@mcp.tool()
def compute_counterfactual_adjustments_tool(
    plan_data: Dict[str, Any],
    morphos_result: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Tính toán 4 đòn bẩy điều chỉnh phản thực (Counterfactual Levers: ADJ-01 đến ADJ-04)
    để giải bài toán ngược định lượng khi phương án bị từ chối hoặc thâm hụt tiền mặt.
    """
    if morphos_result is not None:
        return solve_morphos_counterfactuals(
            quantity=plan_data.get("quantity", 0),
            moq=plan_data.get("moq", 0),
            unit_price_vnd=plan_data.get("base_unit_price_vnd", plan_data.get("unit_price_vnd", 0)),
            initial_cash_vnd=plan_data.get("initial_cash_vnd", 0),
            min_reserve_vnd=plan_data.get("min_reserve_vnd", 0),
            payment_schedule=plan_data.get("payment_schedule", []),
            expected_inflows=plan_data.get("expected_inflows", []),
            morphos_result=morphos_result,
            spot_total_price_vnd=plan_data.get("spot_total_price_vnd", 0),
            bank_rate_annual=plan_data.get("short_term_loan_rate_annual", 0.15),
        )

    res = evaluate_confirmed_morphos_plan(
        quote_id=plan_data.get("quote_id", ""),
        sku=plan_data.get("sku", ""),
        quantity=plan_data.get("quantity", 0),
        moq=plan_data.get("moq", 0),
        unit_price_vnd=plan_data.get("base_unit_price_vnd", plan_data.get("unit_price_vnd", 0)),
        quote_valid_until_day=plan_data.get("quote_valid_until_day", 0),
        initial_cash_vnd=plan_data.get("initial_cash_vnd", 0),
        payment_schedule=plan_data.get("payment_schedule", []),
        expected_inflows=plan_data.get("expected_inflows", []),
        spot_total_price_vnd=plan_data.get("spot_total_price_vnd", 0),
        shipping_fee_vnd=plan_data.get("shipping_fee_vnd", plan_data.get("shipping_vnd", 0)),
        tax_vnd=plan_data.get("tax_vnd", plan_data.get("vat_vnd", 0)),
        other_cost_vnd=plan_data.get("other_cost_vnd", plan_data.get("other_fees_vnd", 0)),
    )
    return res.get("counterfactual_adjustments", {})


if __name__ == "__main__":
    mcp.run()
