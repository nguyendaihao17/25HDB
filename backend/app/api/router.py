"""
Router API chính cho VIETBIZ GENESIS.
Cung cấp đầy đủ các cổng giao tiếp chuẩn hóa:
- /health & /mcp/status: Kiểm tra sức khỏe, trạng thái key (che mờ) và MCP.
- /documents/upload & /documents: Quản lý nạp tài liệu TXT, CSV, PDF có lớp chữ.
- /rag/query: Truy xuất tài liệu nội bộ và sinh câu trả lời có trích dẫn thật.
- /analytics/charts/{chart_id}: Cung cấp dữ liệu biểu đồ xác định từ backend.
- /market/search: Nghiên cứu thị trường có đối chứng.
- /niche/screen: Chức năng A sàng lọc ngách 4 tiêu chí.
- /quotes/extract: Trích xuất báo giá dạng đề xuất (confirmed=False).
- /morphos/evaluate: Động cơ dòng tiền MORPHOS (VND nguyên đồng).
- /copilot/chat: Trợ lý hội thoại tổng hợp.
"""

from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Query
from typing import Optional, List
from backend.app.core.config import settings
from backend.app.models.schemas import (
    SystemHealthResponse,
    MCPStatusResponse,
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
    RAGUploadResponse,
    RAGDocumentItem,
    RAGQueryRequest,
    RAGQueryResponse,
    RAGChunkMatch,
    ChartResponse,
)
from backend.app.services.gemini_adapter import gemini_adapter
from backend.app.services.data_hub_service import data_hub
from backend.app.services.quote_service import extract_quote_fields_rule_based
from backend.app.services.rag_service import rag_store
from backend.app.services.mcp_service import mcp_manager
from backend.app.services.analytics_service import (
    get_vietnam_ecommerce_growth_chart,
    generate_morphos_cashflow_chart,
    get_available_charts,
)
from backend.app.engine.niche_screener import score_niche_candidate
from backend.app.engine.morphos import evaluate_morphos

api_router = APIRouter()


# ============================================================================
# 1. TRẠNG THÁI HỆ THỐNG, GEMINI & MCP
# ============================================================================

@api_router.get("/health", response_model=SystemHealthResponse)
def get_health_status():
    """Kiểm tra sức khỏe hệ thống, trạng thái API Key (che mờ) và hạn mức chi phí."""
    mcp_st = mcp_manager.get_status()
    return SystemHealthResponse(
        status="ok",
        app_version=settings.app_version,
        gemini_provider_status=gemini_adapter.provider_status,
        model_id=gemini_adapter.model_id,
        embedding_model_id=gemini_adapter.embedding_model_id,
        key_masked=settings.get_masked_key(),
        spending_cap_usd=settings.workspace_spending_cap_usd,
        current_spent_usd=round(gemini_adapter.current_spent_usd, 4),
        mcp_status=mcp_st["status"],
        message="Hệ thống vận hành bình thường. API Key được bảo vệ hoàn toàn phía backend.",
    )


@api_router.post("/health/verify-gemini")
def verify_gemini_connection():
    """Chủ động gửi probe kiểm tra thực tế kết nối và quota tới Gemini API."""
    return gemini_adapter.verify_connection()


@api_router.get("/mcp/status", response_model=MCPStatusResponse)
def get_mcp_status():
    """Báo cáo trạng thái kết nối tới máy chủ Model Context Protocol (MCP)."""
    return mcp_manager.get_status()


# ============================================================================
# 2. QUẢN LÝ TÀI LIỆU & RAG (PDF, CSV, TXT)
# ============================================================================

@api_router.post("/documents/upload", response_model=RAGUploadResponse)
async def upload_document(
    file: UploadFile = File(...),
    workspace_id: str = Form("default_workspace"),
    version_id: str = Form("v1.0-user-uploaded"),
):
    """
    Tải lên tệp văn bản (.txt, .md), bảng tính (.csv) hoặc PDF có lớp chữ (.pdf).
    Chia đoạn tự động, sinh vector embedding và lập chỉ mục có lọc theo workspace_id.
    """
    content = await file.read()
    try:
        res = rag_store.ingest_document(
            workspace_id=workspace_id,
            filename=file.filename or "uploaded_file.txt",
            content_bytes=content,
            version_id=version_id,
            embedding_generator=gemini_adapter.embed_text,
        )
        return RAGUploadResponse(**res)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@api_router.get("/documents", response_model=List[RAGDocumentItem])
def list_documents(workspace_id: str = Query("default_workspace")):
    """Liệt kê các tài liệu đã nạp trong workspace."""
    docs = rag_store.list_documents(workspace_id=workspace_id)
    return [RAGDocumentItem(**d) for d in docs]


@api_router.post("/rag/query", response_model=RAGQueryResponse)
def query_rag(req: RAGQueryRequest):
    """
    Truy xuất các đoạn tài liệu liên quan trong workspace và sinh câu trả lời kèm citation thật.
    Nếu không có bằng chứng đủ dùng, trả về trạng thái DATA_INCOMPLETE.
    """
    matched_chunks = rag_store.search_chunks(
        workspace_id=req.workspace_id,
        query=req.query,
        top_k=req.top_k,
        embedding_generator=gemini_adapter.embed_text,
    )
    
    rag_result = gemini_adapter.generate_rag_answer(
        query=req.query,
        retrieved_chunks=matched_chunks,
        workspace_id=req.workspace_id,
    )

    chunk_matches = [
        RAGChunkMatch(
            chunk_id=c["chunk_id"],
            document_id=c["document_id"],
            filename=c["filename"],
            page_number=c["page_number"],
            position_snippet=c["position_snippet"],
            content=c["content"],
            similarity_score=c["similarity_score"],
        ) for c in matched_chunks
    ]

    return RAGQueryResponse(
        query=req.query,
        workspace_id=req.workspace_id,
        chunks_retrieved=chunk_matches,
        answer=rag_result["reply"],
        data_status=rag_result["data_status"].value if hasattr(rag_result["data_status"], "value") else str(rag_result["data_status"]),
        citations=rag_result["citations"],
        model_id=rag_result["model_id"],
    )


# ============================================================================
# 3. BIỂU ĐỒ & DỮ LIỆU CHUỖI THỜI GIAN XÁC ĐỊNH
# ============================================================================

@api_router.get("/analytics/charts/ecommerce-growth", response_model=ChartResponse)
def get_ecommerce_growth():
    """Biểu đồ tăng trưởng TMĐT B2C Việt Nam từ số liệu chính thức của Bộ Công Thương."""
    return get_vietnam_ecommerce_growth_chart()


@api_router.get("/analytics/charts")
def list_charts():
    """Danh sách các biểu đồ xác định có sẵn."""
    return get_available_charts()


# ============================================================================
# 4. BẰNG CHỨNG THỊ TRƯỜNG & DATA HUB
# ============================================================================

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


# ============================================================================
# 5. CHỨC NĂNG A & BÁO GIÁ & MORPHOS
# ============================================================================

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
