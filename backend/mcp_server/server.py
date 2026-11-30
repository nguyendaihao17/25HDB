"""
backend/mcp_server/server.py — MCP Server chính thức cho VIETBIZ GENESIS qua FastMCP.
Cung cấp các công cụ trong Allowlist: Chỉ đọc & tính toán xác định.
Tuân thủ ranh giới: AI đọc & giải thích — Mã nguồn tính toán — Doanh nghiệp xác nhận.
"""

from typing import Dict, Any, List, Optional
import json
import os
from fastapi import HTTPException
from fastmcp import FastMCP

from backend.auth import auth_required, get_workspace_principal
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
from backend.engines.morphos_input_builder import build_morphos_input
from backend.database.db_manager import db, get_confirmed_quote
from backend.ai.schemas import NicheCandidateInput

mcp = FastMCP("VietBiz-Genesis-MCP-Server")


def _resolve_mcp_workspace(
    auth_token: Optional[str] = None,
    requested_workspace_id: Optional[str] = None,
) -> str:
    """
    Resolve and verify the workspace for an MCP tool call.
    When auth is required, a valid Bearer/JWT token is mandatory and determines
    the allowed workspace; untrusted caller-supplied workspace IDs cannot bypass it.
    """
    clean_requested = (
        str(requested_workspace_id).strip()
        if requested_workspace_id is not None and str(requested_workspace_id).strip()
        else None
    )
    if auth_required():
        token = (auth_token or os.getenv("MCP_AUTH_TOKEN", "")).strip()
        if not token:
            raise PermissionError(
                "MCP tool call requires a valid authentication token when auth is enabled."
            )
        bearer = token if token.startswith("Bearer ") else f"Bearer {token}"
        try:
            principal = get_workspace_principal(
                authorization=bearer,
                x_workspace_id=clean_requested,
            )
        except HTTPException as exc:
            raise PermissionError(str(exc.detail)) from exc
        return principal.workspace_id

    return clean_requested or (os.getenv("MCP_WORKSPACE_ID", "default").strip() or "default")


# ============================================================================
# 1. TRUY XUẤT BẰNG CHỨNG HYBRID RAG
# ============================================================================

@mcp.tool()
def search_market_rag(
    query: str,
    version_id: str = "v1.0-production",
    top_k: int = 5,
    workspace_id: Optional[str] = None,
    auth_token: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Truy xuất bằng chứng thị trường, khách hàng và ngành hàng từ Data Hub bằng Hybrid RAG (FTS5 BM25 + Gemini Vector Embeddings).
    Luôn trả về đoạn nguồn nguyên văn (verbatim_quote), nguồn tham chiếu, kỳ dữ liệu và nhãn phân loại (actual/assumption/synthetic).
    """
    resolved_workspace = _resolve_mcp_workspace(auth_token=auth_token, requested_workspace_id=workspace_id)
    chunks = hybrid_search(workspace_id=resolved_workspace, query=query, version_id=version_id, top_k=top_k)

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
    sku: str = "",
    quantity: int = 0,
    moq: int = 0,
    unit_price_vnd: int = 0,
    quote_valid_until_day: int = 30,
    initial_cash_vnd: Optional[int] = None,
    payment_schedule: List[Dict[str, Any]] = [],
    expected_inflows: List[Dict[str, Any]] = [],
    spot_total_price_vnd: int = 0,
    shipping_fee_vnd: int = 0,
    tax_vnd: int = 0,
    other_cost_vnd: int = 0,
    workspace_id: Optional[str] = None,
    auth_token: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Chạy động cơ tính toán dòng tiền xác định MORPHOS trên đơn vị VND nguyên đồng và giải bài toán ngược (Counterfactual Solver).
    QUY TẮC BẮT BUỘC: Yêu cầu quote_id đã xác nhận trong hệ thống.
    Dùng chung hàm dựng đầu vào với API Web; dự trữ tối thiểu lấy theo cấu hình doanh nghiệp, không mặc định 0.
    """
    resolved_workspace = _resolve_mcp_workspace(auth_token=auth_token, requested_workspace_id=workspace_id)

    if not quote_id or not str(quote_id).strip():
        return {
            "status": "DATA_INCOMPLETE",
            "reason": "Thiếu mã báo giá (quote_id). Bắt buộc người dùng phải xác nhận qua hệ thống trước khi đánh giá MORPHOS.",
            "missing_fields": ["quote_id"],
        }

    plan_data = {
        "quote_id": quote_id,
        "sku": sku,
        "quantity": quantity,
        "moq": moq,
        "base_unit_price_vnd": unit_price_vnd,
        "unit_price_vnd": unit_price_vnd,
        "quote_valid_until_day": quote_valid_until_day,
        "initial_cash_vnd": initial_cash_vnd,
        "payment_schedule": payment_schedule,
        "expected_inflows": expected_inflows,
        "spot_total_price_vnd": spot_total_price_vnd,
        "shipping_fee_vnd": shipping_fee_vnd,
        "tax_vnd": tax_vnd,
        "other_cost_vnd": other_cost_vnd,
        "workspace_id": resolved_workspace,
    }

    # Dùng chung hàm dựng đầu vào với API web
    plan = build_morphos_input(plan_data, workspace=resolved_workspace)
    if not plan.all_required_fields_confirmed:
        return {
            "status": "DATA_INCOMPLETE",
            "reason": f"Không tìm thấy snapshot xác nhận cho quote_id '{quote_id}' trong DB.",
            "missing_fields": plan.unconfirmed_field_names,
        }

    # Kiểm tra tính toàn vẹn: nếu bên gọi truyền đơn giá lệch với snapshot đã lưu
    snapshot = db.get_confirmed_quote(quote_id, resolved_workspace)
    if snapshot:
        saved_payload = json.loads(snapshot.get("confirmed_payload_json", "{}"))
        if "base_unit_price_vnd" in saved_payload:
            saved_price = int(saved_payload.get("base_unit_price_vnd", 0))
            if unit_price_vnd > 0 and unit_price_vnd != saved_price:
                return {
                    "status": "DATA_INCOMPLETE",
                    "reason": "Nội dung báo giá đã bị thay đổi so với bản snapshot đã xác nhận trong DB (sai lệch hash).",
                    "missing_fields": ["Báo giá toàn vẹn"],
                }
        elif snapshot.get("content_hash"):
            check_hash = compute_quote_hash({
                "sku": sku,
                "quantity": quantity,
                "moq": moq,
                "base_unit_price_vnd": unit_price_vnd,
                "quote_valid_until_day": quote_valid_until_day,
                "payment_schedule": payment_schedule,
            })
            if check_hash != snapshot["content_hash"]:
                return {
                    "status": "DATA_INCOMPLETE",
                    "reason": "Nội dung báo giá đã bị thay đổi so với bản snapshot đã xác nhận trong DB (sai lệch hash).",
                    "missing_fields": ["Báo giá toàn vẹn"],
                }

    morphos_result = evaluate_morphos_plan(plan)
    counterfactual = compute_counterfactual_adjustments(plan, morphos_result)

    return {
        "status": morphos_result["status"],
        "sku": plan.sku,
        "quantity": plan.quantity,
        "moq": plan.moq,
        "unit_price_vnd": plan.base_unit_price_vnd,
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
def evaluate_niche_4_criteria(
    candidate_data: Dict[str, Any],
    workspace_id: Optional[str] = None,
    auth_token: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Chấm điểm ngách thị trường theo khung 4 tiêu chí (Chức năng A):
    1. Nhu cầu (Demand): 0-3
    2. Cạnh tranh (Competition): 0-3
    3. Năng lực (Capability): 0-3
    4. Vốn (Capital tie-up): 0-3
    Tối đa 12 điểm. Nếu thiếu dữ kiện tiêu chí nào sẽ trả về null cho tiêu chí đó.
    """
    _resolve_mcp_workspace(workspace_id, auth_token)
    candidate = NicheCandidateInput(**candidate_data)
    score_res = score_niche_candidate(candidate)
    return score_res.model_dump()


# ============================================================================
# ALIAS FUNCTIONS CHO CẦU NỐI IN-PROCESS
# ============================================================================

def search_market_evidence(
    query: str,
    workspace_id: Optional[str] = None,
    auth_token: Optional[str] = None,
) -> Dict[str, Any]:
    return search_market_rag(
        query=query,
        top_k=5,
        workspace_id=workspace_id,
        auth_token=auth_token,
    )


def run_confirmed_morphos_simulation(
    plan_data: Dict[str, Any],
    auth_token: Optional[str] = None,
) -> Dict[str, Any]:
    resolved_workspace = _resolve_mcp_workspace(
        auth_token=auth_token,
        requested_workspace_id=plan_data.get("workspace_id"),
    )
    qid = plan_data.get("quote_id", "")
    if not qid or not str(qid).strip():
        return {
            "status": "DATA_INCOMPLETE",
            "reason": "Thiếu mã báo giá đã xác nhận (quote_id).",
            "missing_fields": ["quote_id"],
        }
    return evaluate_confirmed_morphos_plan(
        quote_id=qid,
        sku=plan_data.get("sku", ""),
        quantity=plan_data.get("quantity", 0),
        moq=plan_data.get("moq", 0),
        unit_price_vnd=plan_data.get("base_unit_price_vnd", plan_data.get("unit_price_vnd", 0)),
        quote_valid_until_day=plan_data.get("quote_valid_until_day", 30),
        initial_cash_vnd=plan_data.get("initial_cash_vnd"),
        payment_schedule=plan_data.get("payment_schedule", []),
        expected_inflows=plan_data.get("expected_inflows", []),
        spot_total_price_vnd=plan_data.get("spot_total_price_vnd", 0),
        shipping_fee_vnd=plan_data.get("shipping_fee_vnd", 0),
        tax_vnd=plan_data.get("tax_vnd", 0),
        other_cost_vnd=plan_data.get("other_cost_vnd", 0),
        workspace_id=resolved_workspace,
        auth_token=auth_token,
    )


@mcp.tool()
def compute_counterfactual_adjustments_tool(
    plan_data: Dict[str, Any],
    morphos_result: Optional[Dict[str, Any]] = None,
    auth_token: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Tính toán 4 đòn bẩy điều chỉnh phản thực (Counterfactual Levers: ADJ-01 đến ADJ-04)
    để giải bài toán ngược định lượng khi phương án bị từ chối hoặc thâm hụt tiền mặt.
    BẮT BUỘC: Yêu cầu mã báo giá đã xác nhận (quote_id), không chấp nhận morphos_result do bên gọi tự gửi mà thiếu mã.
    Dùng chung hàm dựng đầu vào với API Web; dự trữ tối thiểu lấy theo cấu hình doanh nghiệp, không mặc định 0.
    """
    workspace = _resolve_mcp_workspace(
        auth_token=auth_token,
        requested_workspace_id=plan_data.get("workspace_id"),
    )
    quote_id = plan_data.get("quote_id")
    if not quote_id or not str(quote_id).strip():
        return {
            "status": "DATA_INCOMPLETE",
            "reason": "Bị từ chối: Nhánh điều chỉnh phản thực bắt buộc phải có mã báo giá đã xác nhận (quote_id). Không chấp nhận morphos_result tự gửi mà thiếu mã.",
            "missing_fields": ["quote_id"],
        }

    plan = build_morphos_input(plan_data, workspace=workspace)
    if not plan.all_required_fields_confirmed:
        return {
            "status": "DATA_INCOMPLETE",
            "reason": f"Không tìm thấy snapshot xác nhận cho quote_id '{quote_id}' trong DB.",
            "missing_fields": plan.unconfirmed_field_names,
        }

    calc_morphos_result = evaluate_morphos_plan(plan)
    counterfactual = compute_counterfactual_adjustments(plan, calc_morphos_result)
    return {
        "status": calc_morphos_result["status"],
        "quote_id": quote_id,
        "solver_status": counterfactual.solver_status,
        "adjustments_count": counterfactual.adjustments_count,
        "recommended_adjustments": counterfactual.recommended_adjustments,
        "max_day0_payment_vnd": counterfactual.max_day0_payment_vnd,
        "earliest_safe_batch2_day": counterfactual.earliest_safe_batch2_day,
        "min_required_inflow_vnd": counterfactual.min_required_inflow_vnd,
        "max_affordable_qty": counterfactual.max_affordable_qty,
        "notes": counterfactual.notes,
    }


if __name__ == "__main__":
    mcp.run()
