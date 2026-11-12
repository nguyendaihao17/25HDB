"""
backend/main.py — FastAPI Application chính cho VIETBIZ GENESIS.
Cung cấp toàn bộ REST API, RAG Upload/Query, Trích xuất báo giá, MORPHOS và MCP status.
"""

import os
import json
import logging
from typing import Dict, Any, List, Optional
from fastapi import FastAPI, UploadFile, File, Form, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse

from backend.config import resolve_safe_model_id, redact_api_key, get_masked_key, DB_PATH
from backend.database.db_manager import db
from backend.ai.gemini_gateway import gateway
from backend.ai.prompts import VIETBIZ_GENESIS_SYSTEM_PROMPT, QUOTE_EXTRACTION_PROMPT, MARKET_SYNTHESIS_PROMPT
from backend.ai.schemas import (
    SystemHealthResponse,
    HealthState,
    RAGUploadResponse,
    RAGQueryRequest,
    RAGQueryResponse,
    RAGChunkMatch,
    EvidenceCitation,
    QuoteExtractionRequest,
    QuoteExtractionResponse,
    QuoteCrossCheckResult,
    NicheCandidateInput,
    NicheScoreResponse,
    MorphosEvaluationRequest,
    MorphosEvaluationResponse,
    PriceTier as SchemaPriceTier,
    CounterfactualResult,
    ExtractionTelemetryRequest,
)
from backend.rag.document_ingestor import ingest_document
from backend.rag.gemini_embedder import get_embedding_fn
from backend.rag.hybrid_retriever import hybrid_search
from backend.engines.market_screener_a import score_niche_candidate
from backend.engines.quote_validator import (
    extract_quote_fields_rule_based,
    cross_validate_quote,
)
from backend.engines.morphos_engine_b import (
    MorphosInput,
    PriceTier,
    evaluate_morphos_plan,
    generate_markdown_report,
)
from backend.engines.counterfactual_solver import compute_counterfactual_adjustments
from backend.mcp_server.mcp_client_bridge import mcp_bridge

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("vietbiz.api")

app = FastAPI(
    title="VIETBIZ GENESIS API",
    version="0.3.0",
    description=(
        "Trợ lý AI phân tích cơ hội kinh doanh cho doanh nghiệp TMĐT Việt Nam. "
        "Nguyên tắc: AI đọc & giải thích — Mã nguồn tính toán — Doanh nghiệp xác nhận."
    ),
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================================
# 1. AI HEALTH CHECK (4 TRẠNG THÁI CHUẨN)
# ============================================================================

@app.get("/api/ai/health", response_model=Dict[str, Any])
def get_ai_health(verify: bool = Query(default=False, description="Xác minh kết nối thực tế tới Gemini")):
    """Kiểm tra trạng thái kết nối Gemini theo đúng 4 trạng thái."""
    health = gateway.check_health(verify_live=verify)
    return health


# ============================================================================
# 2. MCP SERVER STATUS
# ============================================================================

@app.get("/api/mcp/status")
def get_mcp_status():
    """Kiểm tra trạng thái máy chủ MCP và danh mục Allowlist."""
    return mcp_bridge.get_status()


# ============================================================================
# 3. RAG — TẢI LÊN & TRUY VẤN TÀI LIỆU
# ============================================================================

@app.post("/api/rag/upload", response_model=RAGUploadResponse)
async def upload_rag_document(
    file: UploadFile = File(...),
    workspace_id: str = Form(default="default"),
):
    """
    Tiếp nhận tệp tài liệu (.pdf có chữ, .xlsx, .csv, .txt, .md),
    chia đoạn (chunking), tính embedding và lưu chỉ mục vào SQLite FTS5.
    """
    try:
        content_bytes = await file.read()
        embedding_fn = get_embedding_fn()

        result = ingest_document(
            db_manager=db,
            workspace_id=workspace_id,
            filename=file.filename or "unknown",
            content_bytes=content_bytes,
            embedding_fn=embedding_fn,
        )
        return RAGUploadResponse(**result)
    except Exception as exc:
        logger.error(f"Upload error: {exc}")
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/rag/query", response_model=RAGQueryResponse)
def query_rag(request: RAGQueryRequest):
    """
    Truy vấn thông tin bằng Hybrid RAG (BM25 + Cosine Vector + RRF Fusion).
    Tổng hợp phản hồi theo cấu trúc 5 bước chuẩn của VIETBIZ GENESIS.
    """
    chunks = hybrid_search(
        workspace_id=request.workspace_id,
        query=request.query,
        top_k=request.top_k,
    )

    chunk_matches = [
        RAGChunkMatch(
            chunk_id=c["chunk_id"],
            document_id=c["document_id"],
            filename=c["filename"],
            page_number=c["page_number"],
            content=c["content"],
            bm25_rank=c.get("bm25_rank"),
            vector_rank=c.get("vector_rank"),
            rrf_score=c["rrf_score"],
        )
        for c in chunks
    ]

    citations = [
        EvidenceCitation(
            source_id=f"REF-{idx+1}",
            title=f"{c['filename']} (Trang {c['page_number']})",
            url=f"local://workspace/{request.workspace_id}/doc/{c['document_id']}#page={c['page_number']}",
            access_date="2026-11-12",
            snippet=c["content"][:150] + "..." if len(c["content"]) > 150 else c["content"],
            claim_supported="Bằng chứng trích xuất từ tài liệu người dùng đã tải lên",
        )
        for idx, c in enumerate(chunks)
    ]

    # Nếu không có tài liệu nào
    if not chunks:
        synthesis = (
            "**1. Kết luận sơ bộ:**\n"
            f"Chưa tìm thấy bằng chứng liên quan trực tiếp đến '{request.query}' trong workspace.\n\n"
            "**2. Trạng thái dữ liệu:**\n"
            "DATA_INCOMPLETE (Không tự suy diễn khi thiếu tài liệu nguồn).\n\n"
            "**3. Bằng chứng chính và nguồn:**\n"
            "- Chưa có đoạn trích nào trong Data Hub.\n\n"
            "**4. Phản chứng, hạn chế & giả định:**\n"
            "- Cần kiểm tra xem tệp báo giá hoặc hợp đồng đã được nạp thành công chưa.\n\n"
            "**5. Việc cần xác minh tiếp theo:**\n"
            "1. Tải lên tệp báo giá hoặc dữ liệu nhà cung cấp (PDF có chữ, XLSX, CSV, TXT).\n"
            "2. Đặt câu hỏi chi tiết hơn gắn với mã sản phẩm (SKU)."
        )
        return RAGQueryResponse(
            query=request.query,
            workspace_id=request.workspace_id,
            chunks=[],
            synthesis=synthesis,
            data_status="DATA_INCOMPLETE",
            citations=[],
            model_id=gateway.model_id,
        )

    # Nếu có Gemini kết nối thành công → Sinh câu trả lời có grounding
    if gateway.check_health(verify_live=False).get("state") in ("KEY_CONFIGURED_UNVERIFIED", "CONNECTION_VERIFIED") and gateway._client:
        try:
            context_text = "\n\n".join(
                f"[REF-{idx+1}] ({c['filename']}, Trang {c['page_number']}):\n{c['content']}"
                for idx, c in enumerate(chunks)
            )
            prompt = (
                f"Câu hỏi của người dùng: {request.query}\n\n"
                f"Ngữ cảnh bằng chứng được truy xuất:\n{context_text}\n\n"
                "Hãy phân tích và trả lời tuân thủ nghiêm ngặt cấu trúc 5 bước, gắn đúng mã [REF-x] cạnh các số liệu."
            )
            resp = gateway._client.models.generate_content(
                model=gateway.model_id,
                contents=prompt,
                config={
                    "system_instruction": VIETBIZ_GENESIS_SYSTEM_PROMPT,
                    "temperature": 0.2,
                },
            )
            synthesis = resp.text
        except Exception as e:
            logger.warning(f"Gemini call error in RAG query: {redact_api_key(str(e))}")
            synthesis = _build_deterministic_synthesis(request.query, citations)
    else:
        synthesis = _build_deterministic_synthesis(request.query, citations)

    return RAGQueryResponse(
        query=request.query,
        workspace_id=request.workspace_id,
        chunks=chunk_matches,
        synthesis=synthesis,
        data_status="CONDITIONAL",
        citations=citations,
        model_id=gateway.model_id,
    )


def _build_deterministic_synthesis(query: str, citations: List[EvidenceCitation]) -> str:
    """Xây dựng câu trả lời xác định khi chưa có kết nối Gemini trực tiếp."""
    lines = [
        "**1. Kết luận sơ bộ:**",
        f"Đã truy xuất {len(citations)} đoạn bằng chứng từ các tài liệu trong kho dữ liệu nội bộ.",
        "",
        "**2. Trạng thái dữ liệu:**",
        "CONDITIONAL (Dữ liệu dựa trên tài liệu tải lên; người dùng cần xác nhận độ cập nhật).",
        "",
        "**3. Bằng chứng chính và nguồn:**",
    ]
    for c in citations:
        lines.append(f"- [{c.source_id}] **{c.title}**: \"{c.snippet}\"")
    lines.extend([
        "",
        "**4. Phản chứng, hạn chế & giả định:**",
        "- Các điều khoản giá và MOQ có thể biến động theo thời điểm xác nhận đơn hàng.",
        "",
        "**5. Việc cần xác minh tiếp theo:**",
        "1. Xác nhận lại báo giá chính thức với nhà cung cấp.",
        "2. Nạp các trường đã xác nhận vào MORPHOS để kiểm tra dòng tiền chi tiết.",
    ])
    return "\n".join(lines)


# ============================================================================
# 4. TRÍCH XUẤT BÁO GIÁ & KIỂM TRA ĐỐI CHIẾU SỐ HỌC
# ============================================================================

@app.post("/api/quotes/extract", response_model=QuoteExtractionResponse)
def extract_quote(request: QuoteExtractionRequest):
    """
    Trích xuất các trường từ báo giá (rule-based + regex).
    Bao gồm kiểm tra chéo QuoteCrossValidator giữa tiền hàng và lịch thanh toán.
    Mọi trường trích xuất đều có confirmed=False.
    """
    result = extract_quote_fields_rule_based(request.raw_text)
    result.document_name = request.document_name
    db.log_audit_event(
        actor="GEMINI_AI",
        action_type="EXTRACT_QUOTE_FIELDS",
        payload_summary=f"Trích xuất {len(result.fields)} trường từ tài liệu {request.document_name}",
    )
    return result


@app.post("/api/quotes/cross-validate", response_model=QuoteCrossCheckResult)
def validate_quote_math(
    quantity: int = Query(...),
    unit_price_vnd: int = Query(...),
    payment_schedule_json: str = Query(..., description="JSON string list of {amount_vnd}"),
):
    """Kiểm tra chéo tính nhất quán số học giữa tổng tiền hàng và lịch thanh toán."""
    try:
        schedule = json.loads(payment_schedule_json)
        return cross_validate_quote(quantity, unit_price_vnd, schedule)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Lỗi tham số: {exc}")


# ============================================================================
# 5. CHỨC NĂNG A: SÀNG LỌC NGÁCH 4 TIÊU CHÍ
# ============================================================================

@app.post("/api/niche/score", response_model=NicheScoreResponse)
def score_niche(candidate: NicheCandidateInput):
    """Chấm điểm ngách theo 4 tiêu chí (Nhu cầu, Cạnh tranh, Năng lực, Vốn)."""
    return score_niche_candidate(candidate)


# ============================================================================
# 6. ĐỘNG CƠ MORPHOS: KIỂM TRA DÒNG TIỀN VÀ RÀO CẢN
# ============================================================================

@app.post("/api/morphos/evaluate", response_model=MorphosEvaluationResponse)
def evaluate_morphos(plan_req: MorphosEvaluationRequest):
    """
    Chạy toàn bộ phép kiểm tra tài chính xác định MORPHOS trên VND nguyên đồng.
    Trả về đúng 1 trong 3 trạng thái: DATA_INCOMPLETE, REJECTED, CONDITIONAL.
    """
    tiers = [
        PriceTier(min_qty=t.min_qty, max_qty=t.max_qty, unit_price_vnd=t.unit_price_vnd)
        for t in plan_req.price_tiers
    ]
    plan = MorphosInput(
        sku=plan_req.sku,
        product_name=plan_req.product_name,
        quantity=plan_req.quantity,
        unit=plan_req.unit,
        moq=plan_req.moq,
        base_unit_price_vnd=plan_req.base_unit_price_vnd,
        price_tiers=tiers,
        quote_valid_until_day=plan_req.quote_valid_until_day,
        acceptance_day=plan_req.acceptance_day,
        initial_cash_vnd=plan_req.initial_cash_vnd,
        min_reserve_vnd=plan_req.min_reserve_vnd,
        payment_schedule=[(item.day, item.amount_vnd, item.label) for item in plan_req.payment_schedule],
        expected_inflows=[(item.day, item.amount_vnd, item.label, item.is_uncertain) for item in plan_req.expected_inflows],
        inflow_realization_rate=plan_req.inflow_realization_rate,
        inflow_delay_days=plan_req.inflow_delay_days,
        shipping_fee_vnd=plan_req.shipping_fee_vnd,
        tax_vnd=plan_req.tax_vnd,
        other_cost_vnd=plan_req.other_cost_vnd,
        all_required_fields_confirmed=plan_req.all_required_fields_confirmed,
        unconfirmed_field_names=plan_req.unconfirmed_field_names,
        spot_total_price_vnd=plan_req.spot_total_price_vnd,
        spot_payment_day=plan_req.spot_payment_day,
        short_term_loan_rate_annual=plan_req.short_term_loan_rate_annual,
    )
    res_dict = evaluate_morphos_plan(plan)
    db.log_audit_event(
        actor="MORPHOS_ENGINE",
        action_type="EVALUATE_PLAN",
        payload_summary=f"Đánh giá phương án SKU '{plan.sku}' -> {res_dict['status']} (Tổng tiền hàng: {res_dict.get('merchandise_subtotal_vnd'):,} VND)",
    )
    
    # Chuyển đổi timeline và milestones sang cấu trúc Pydantic
    timeline_objects = []
    for step in res_dict.get("cashflow_timeline", []):
        timeline_objects.append({
            "day": step["day"],
            "opening_balance_vnd": step.get("balance_after_vnd", 0) - step.get("delta_vnd", 0),
            "total_outflow_vnd": abs(step.get("delta_vnd", 0)) if step.get("delta_vnd", 0) < 0 else 0,
            "total_inflow_vnd": step.get("delta_vnd", 0) if step.get("delta_vnd", 0) > 0 else 0,
            "closing_balance_vnd": step.get("balance_after_vnd", 0),
            "outflow_details": [step.get("description", "")] if step.get("delta_vnd", 0) < 0 else [],
            "inflow_details": [step.get("description", "")] if step.get("delta_vnd", 0) > 0 else [],
            "is_negative": step.get("is_deficit", False),
        })

    negative_objects = []
    for m in res_dict.get("negative_milestones", []):
        bal = m.get("balance_after_vnd", 0)
        shortfall = max(0, plan_req.min_reserve_vnd - bal)
        negative_objects.append({
            "day": m.get("day", 0),
            "negative_balance_vnd": bal,
            "shortfall_vnd": shortfall,
            "cause": m.get("description", "Thâm hụt tiền mặt tức thời"),
        })

    implicit_obj = None
    if res_dict.get("implicit_capital_analysis"):
        ica = res_dict["implicit_capital_analysis"]
        implicit_obj = {
            "trade_credit_implied_annual_rate_pct": ica["annualized_simple_rate_365_pct"],
            "bank_annual_rate_pct": ica["assumed_bank_loan_rate_annual_pct"],
            "deferred_is_more_expensive_than_bank": ica["annualized_simple_rate_365_pct"] > ica["assumed_bank_loan_rate_annual_pct"],
            "summary": (
                f"Lãi suất tín dụng thương mại quy đổi: {ica['annualized_simple_rate_365_pct']:.2f}%/năm "
                f"so với lãi suất vay ngắn hạn tham chiếu {ica['assumed_bank_loan_rate_annual_pct']:.2f}%/năm."
            ),
        }

    return MorphosEvaluationResponse(
        status=res_dict["status"],
        sku=res_dict["sku"],
        product_name=res_dict["product_name"],
        missing_fields=res_dict.get("missing_fields", []),
        violations=res_dict.get("violations", []),
        conditional_notes=res_dict.get("conditional_notes", []),
        merchandise_subtotal_vnd=res_dict.get("merchandise_subtotal_vnd"),
        total_scheduled_payment_vnd=res_dict.get("total_scheduled_payment_vnd"),
        cashflow_timeline=timeline_objects,
        negative_milestones=negative_objects,
        implicit_capital_analysis=implicit_obj,
    )


# ============================================================================
# 7. BỘ GIẢI PHẢN THỰC: 4 ĐÒN BẨY ĐIỀU CHỈNH
# ============================================================================

@app.post("/api/morphos/counterfactual", response_model=CounterfactualResult)
def get_counterfactual_adjustments(plan_req: MorphosEvaluationRequest):
    """
    Tính toán 4 đòn bẩy điều chỉnh cụ thể để hóa giải các rào cản tài chính:
    1. max_day0_payment
    2. earliest_safe_batch2_day
    3. min_required_inflow
    4. max_affordable_qty
    """
    tiers = [
        PriceTier(min_qty=t.min_qty, max_qty=t.max_qty, unit_price_vnd=t.unit_price_vnd)
        for t in plan_req.price_tiers
    ]
    plan = MorphosInput(
        sku=plan_req.sku,
        product_name=plan_req.product_name,
        quantity=plan_req.quantity,
        unit=plan_req.unit,
        moq=plan_req.moq,
        base_unit_price_vnd=plan_req.base_unit_price_vnd,
        price_tiers=tiers,
        quote_valid_until_day=plan_req.quote_valid_until_day,
        acceptance_day=plan_req.acceptance_day,
        initial_cash_vnd=plan_req.initial_cash_vnd,
        min_reserve_vnd=plan_req.min_reserve_vnd,
        payment_schedule=[(item.day, item.amount_vnd, item.label) for item in plan_req.payment_schedule],
        expected_inflows=[(item.day, item.amount_vnd, item.label, item.is_uncertain) for item in plan_req.expected_inflows],
        inflow_realization_rate=plan_req.inflow_realization_rate,
        inflow_delay_days=plan_req.inflow_delay_days,
        shipping_fee_vnd=plan_req.shipping_fee_vnd,
        tax_vnd=plan_req.tax_vnd,
        other_cost_vnd=plan_req.other_cost_vnd,
        all_required_fields_confirmed=plan_req.all_required_fields_confirmed,
        unconfirmed_field_names=plan_req.unconfirmed_field_names,
        spot_total_price_vnd=plan_req.spot_total_price_vnd,
        spot_payment_day=plan_req.spot_payment_day,
        short_term_loan_rate_annual=plan_req.short_term_loan_rate_annual,
    )
    return compute_counterfactual_adjustments(plan)


# ============================================================================
# 8. TELEMETRY & NHẬT KÝ KIỂM TOÁN (AUDIT EVENTS)
# ============================================================================

@app.post("/api/telemetry/extraction")
def log_extraction_telemetry_endpoint(req: ExtractionTelemetryRequest):
    """Ghi nhận telemetry quá trình trích xuất và con người xác nhận."""
    tid = db.log_extraction_telemetry(
        quote_id=req.quote_id,
        model_id=req.model_id,
        ai_suggested_json=req.ai_suggested_json,
        user_confirmed_json=req.user_confirmed_json,
        edited_fields_count=req.edited_fields_count,
        time_to_confirm_ms=req.time_to_confirm_ms,
    )
    db.log_audit_event(
        actor="USER",
        action_type="CONFIRM_QUOTE_FIELDS",
        payload_summary=f"Xác nhận báo giá {req.quote_id} (chỉnh sửa {req.edited_fields_count} trường trong {req.time_to_confirm_ms}ms)",
    )
    return {"status": "SUCCESS", "telemetry_id": tid}


@app.get("/api/telemetry/extraction")
def get_extraction_telemetry_endpoint(limit: int = 50):
    """Lấy danh sách telemetry trích xuất gần nhất."""
    return db.get_extraction_telemetry(limit=limit)


@app.get("/api/audit/events")
def get_audit_events_endpoint(limit: int = 50):
    """Lấy danh sách sự kiện kiểm toán gần nhất."""
    return db.get_audit_events(limit=limit)


# ============================================================================
# 9. PHỤC VỤ GIAO DIỆN WEB SPA
# ============================================================================

dist_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../frontend/dist"))
frontend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../frontend"))

if os.path.exists(dist_dir) and os.path.exists(os.path.join(dist_dir, "index.html")):
    app.mount("/assets", StaticFiles(directory=os.path.join(dist_dir, "assets")), name="assets")

    @app.get("/logo.jpg")
    def serve_logo():
        logo_path = os.path.join(dist_dir, "logo.jpg")
        if os.path.exists(logo_path):
            return FileResponse(logo_path, media_type="image/jpeg")
        return JSONResponse(status_code=404, content={"detail": "Logo not found"})

    @app.get("/")
    def serve_index():
        return FileResponse(os.path.join(dist_dir, "index.html"))
elif os.path.exists(os.path.join(frontend_dir, "standalone.html")):
    @app.get("/")
    def serve_standalone():
        return FileResponse(os.path.join(frontend_dir, "standalone.html"))
