"""
Router API chính cho VIETBIZ GENESIS.
"""

from fastapi import APIRouter, HTTPException, Depends
from backend.app.core.config import settings
from backend.app.models.schemas import (
    SystemHealthResponse,
    MarketSearchRequest,
    MarketSearchResponse,
    EvidenceCitation,
    NicheCandidateInput,
    NicheScoreResponse,
    QuoteExtractionRequest,
    QuoteExtractionResponse,
    MorphosEvaluationRequest,
    MorphosEvaluationResponse,
    CopilotChatRequest,
    CopilotChatResponse,
)
from backend.app.services.gemini_adapter import gemini_adapter
from backend.app.services.data_hub_service import data_hub
from backend.app.services.quote_service import extract_quote_fields_rule_based
from backend.app.engine.niche_screener import score_niche_candidate
from backend.app.engine.morphos import evaluate_morphos

api_router = APIRouter()


@api_router.get("/health", response_model=SystemHealthResponse)
def get_health_status():
    """Kiểm tra sức khỏe hệ thống, trạng thái API Key (che mờ) và hạn mức chi phí."""
    return SystemHealthResponse(
        status="ok",
        app_version=settings.app_version,
        gemini_provider_status=gemini_adapter.provider_status,
        model_id=gemini_adapter.model_id,
        key_masked=settings.get_masked_key(),
        spending_cap_usd=settings.workspace_spending_cap_usd,
        current_spent_usd=round(gemini_adapter.current_spent_usd, 4),
        message="Hệ thống vận hành bình thường. API Key được bảo vệ hoàn toàn phía backend.",
    )


@api_router.post("/health/verify-gemini")
def verify_gemini_connection():
    """Chủ động gửi probe kiểm tra thực tế kết nối và quota tới Gemini API."""
    return gemini_adapter.verify_connection()


@api_router.post("/market/search", response_model=MarketSearchResponse)
def search_market_evidence(req: MarketSearchRequest):
    """Truy xuất bằng chứng thị trường có nguồn từ Data Hub hoặc Google Search Grounding."""
    records = data_hub.search(
        workspace_id=req.workspace_id,
        query=req.query,
        version_id=req.version_id,
    )
    citations = [
        EvidenceCitation(
            source_id=r.record_id,
            title=r.topic,
            url=r.source_url,
            access_date=r.source_date,
            snippet=f"{r.metric}: {r.value} {r.unit}",
            claim_supported=r.topic,
        ) for r in records
    ]
    return MarketSearchResponse(
        query=req.query,
        matched_count=len(records),
        web_grounding_used=req.enable_web_grounding,
        records=records,
        citations=citations,
        tool_trace=f"data_hub.search(workspace='{req.workspace_id}', query='{req.query}') -> {len(records)} records",
    )


@api_router.post("/niche/screen", response_model=NicheScoreResponse)
def screen_niche(candidate: NicheCandidateInput):
    """Chức năng A: Chấm điểm ngách theo khung 4 tiêu chí. Chỉ chuyển SKU và Tên sang B."""
    return score_niche_candidate(candidate)


@api_router.post("/quotes/extract", response_model=QuoteExtractionResponse)
def extract_quote(req: QuoteExtractionRequest):
    """
    Trích xuất trường báo giá kèm đoạn trích nguồn (source_snippet).
    Mọi trường trả về đều mang cờ confirmed=False (Human-in-the-loop).
    """
    return extract_quote_fields_rule_based(
        raw_text=req.raw_text,
        document_name=req.document_name,
    )


@api_router.post("/morphos/evaluate", response_model=MorphosEvaluationResponse)
def evaluate_purchase_plan(plan: MorphosEvaluationRequest):
    """
    Động cơ MORPHOS: Tính toán dòng tiền và kiểm tra khả thi trên số nguyên VND.
    Chỉ tiếp nhận các trường đã được người dùng xác nhận (confirmed=True).
    """
    return evaluate_morphos(plan)


@api_router.post("/copilot/chat", response_model=CopilotChatResponse)
def copilot_chat(req: CopilotChatRequest):
    """Trợ lý hội thoại Copilot tuân thủ quy tắc 5 bước của System Prompt."""
    messages_payload = [{"role": m.role.value, "content": m.content} for m in req.messages]
    result = gemini_adapter.run_copilot_turn(
        messages=messages_payload,
        workspace_id=req.workspace_id,
        enable_web_grounding=req.enable_web_grounding,
    )
    return CopilotChatResponse(
        reply=result["reply"],
        data_status=result["data_status"],
        tools_executed=result["tools_executed"],
        citations=result["citations"],
        model_id=result["model_id"],
    )
