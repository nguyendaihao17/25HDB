"""
backend/ai/schemas.py — Pydantic v2 Models cho toàn bộ giao diện API của VIETBIZ GENESIS.
"""

from enum import Enum
from typing import Dict, List, Optional, Any
from pydantic import BaseModel, Field


# ============================================================================
# 1. TRẠNG THÁI HỆ THỐNG & NHÀ CUNG CẤP AI
# ============================================================================

class HealthState(str, Enum):
    """Đúng 4 trạng thái kết nối Gemini theo đặc tả."""
    UNCONFIGURED = "UNCONFIGURED"
    KEY_CONFIGURED_UNVERIFIED = "KEY_CONFIGURED_UNVERIFIED"
    CONNECTION_VERIFIED = "CONNECTION_VERIFIED"
    CONNECTION_ERROR = "CONNECTION_ERROR"


class SystemHealthResponse(BaseModel):
    state: HealthState
    model_id: str
    embedding_model_id: str
    key_masked: str
    message: str
    error_detail: Optional[str] = None


# ============================================================================
# 2. DATA HUB & BẰNG CHỨNG THỊ TRƯỜNG
# ============================================================================

class DataLabel(str, Enum):
    ACTUAL = "actual"
    ASSUMPTION = "assumption"
    SYNTHETIC = "synthetic"
    AI_DERIVED = "ai_derived"


class EvidenceCitation(BaseModel):
    source_id: str
    title: str
    url: str
    access_date: str
    snippet: str
    claim_supported: str


# ============================================================================
# 3. RAG — Truy xuất Tăng cường Sinh (Retrieval-Augmented Generation)
# ============================================================================

class RAGUploadResponse(BaseModel):
    document_id: str
    workspace_id: str
    filename: str
    chunks_created: int
    page_count: int
    char_count: int
    embedding_model: str
    disclaimer: str


class RAGChunkMatch(BaseModel):
    chunk_id: str
    document_id: str
    filename: str
    page_number: int
    content: str
    bm25_rank: Optional[int] = None
    vector_rank: Optional[int] = None
    rrf_score: float
    data_label: Optional[str] = "assumption"
    provenance: Optional[str] = "user_upload"


class RAGQueryRequest(BaseModel):
    query: str
    workspace_id: str = "default"
    top_k: int = Field(default=5, ge=1, le=20)


class RAGQueryResponse(BaseModel):
    query: str
    workspace_id: str
    chunks: List[RAGChunkMatch]
    synthesis: str
    data_status: str
    citations: List[EvidenceCitation]
    model_id: str


# ============================================================================
# 4. TRÍCH XUẤT BÁO GIÁ (HUMAN-IN-THE-LOOP)
# ============================================================================

class ExtractedField(BaseModel):
    field_name: str
    value: Any
    source_snippet: str = ""
    confirmed: bool = False
    required: bool = True


class QuoteCrossCheckResult(BaseModel):
    is_consistent: bool
    expected_total_vnd: Optional[int] = None
    actual_scheduled_sum_vnd: Optional[int] = None
    discrepancy_vnd: Optional[int] = None
    detail: str


class QuoteConfirmRequest(BaseModel):
    quote_id: str
    sku: str
    product_name: str = ""
    quantity: int = Field(..., gt=0)
    unit: str = "hộp"
    moq: int = Field(..., gt=0)
    base_unit_price_vnd: int = Field(..., ge=0)
    quote_valid_until_day: int = Field(..., ge=0)
    payment_schedule: List[Any] = Field(..., min_length=1, max_length=100)
    spot_total_price_vnd: Optional[int] = Field(None, ge=0)
    shipping_fee_vnd: Optional[int] = Field(None, ge=0)
    tax_vnd: Optional[int] = Field(None, ge=0)
    other_cost_vnd: Optional[int] = Field(None, ge=0)


class QuoteConfirmResponse(BaseModel):
    status: str
    quote_id: str
    content_hash: str
    message: str


class QuoteExtractionRequest(BaseModel):
    workspace_id: str = "default"
    raw_text: str = Field(..., max_length=20_000)
    document_name: str = "bao_gia.txt"


class ClauseRisk(BaseModel):
    code: str
    severity: str = "warning"  # "info" | "warning" | "high"
    message: str
    evidence: str = ""
    source: str = "rule"  # "rule" | "ai"


class RawPaymentItem(BaseModel):
    day: int = Field(default=0, ge=0)
    amount_vnd: int = Field(default=0, ge=0)
    label: str = ""


class RawImageQuoteExtraction(BaseModel):
    sku: Optional[str] = None
    product_name: Optional[str] = None
    quantity: Optional[int] = None
    unit: Optional[str] = "hộp"
    moq: Optional[int] = None
    base_unit_price_vnd: Optional[int] = None
    quote_valid_until_day: Optional[int] = None
    spot_total_price_vnd: Optional[int] = None
    shipping_fee_vnd: Optional[int] = None
    tax_vnd: Optional[int] = None
    other_cost_vnd: Optional[int] = None
    payment_schedule: List[RawPaymentItem] = []
    has_vat_clause: bool = False
    has_shipping_clause: bool = False
    has_penalty_clause: bool = False
    has_warranty_clause: bool = False
    ai_risk_notes: List[str] = []


class QuoteExtractionResponse(BaseModel):
    document_name: str
    security_warnings: List[str] = []
    fields: Dict[str, ExtractedField]
    missing_required_fields: List[str]
    cross_check: Optional[QuoteCrossCheckResult] = None
    clause_risks: List[ClauseRisk] = Field(default_factory=list)
    disclaimer: str = (
        "Mọi trường trích xuất từ AI chỉ là ĐỀ XUẤT (confirmed=False). "
        "Người dùng bắt buộc phải xác nhận từng trường trước khi đưa vào tính toán MORPHOS."
    )


# ============================================================================
# 5. CHỨC NĂNG A: SÀNG LỌC NGÁCH 4 TIÊU CHÍ
# ============================================================================

class NicheCandidateInput(BaseModel):
    sku: str
    name: str
    category: str
    region: str
    moq: Optional[int] = Field(None, ge=0)
    unit_price_vnd: Optional[int] = Field(None, ge=0)
    working_capital_vnd: Optional[int] = Field(None, ge=0)
    industry_growth_positive: Optional[bool] = None
    search_trend_non_declining: Optional[bool] = None
    competitor_count: Optional[int] = Field(None, ge=0)
    competitor_threshold_defined: bool = False
    has_supply_source: Optional[bool] = None
    has_sales_channel: Optional[bool] = None
    evidence_sources: List[str] = []


class NicheScoreResponse(BaseModel):
    sku: str
    name: str
    category: str
    region: str
    scores: Dict[str, Optional[int]]
    explanations: Dict[str, str]
    capital_tie_up_ratio: Optional[float] = None
    all_four_criteria_complete: bool
    total_score_out_of_12: Optional[int] = None
    weighted_score: Optional[float] = None
    missing_fields: List[str]
    evidence_sources: List[str]
    transfer_payload_to_morphos: Dict[str, str]


# ============================================================================
# 6. ĐỘNG CƠ MORPHOS: CHÂN LÝ TÀI CHÍNH XÁC ĐỊNH (VND NGUYÊN ĐỒNG)
# ============================================================================

class MorphosStatus(str, Enum):
    DATA_INCOMPLETE = "DATA_INCOMPLETE"
    REJECTED = "REJECTED"
    CONDITIONAL = "CONDITIONAL"


class PriceTier(BaseModel):
    min_qty: int = Field(..., gt=0)
    max_qty: Optional[int] = Field(None, gt=0)
    unit_price_vnd: int = Field(..., ge=0)


class PaymentScheduleItem(BaseModel):
    day: int = Field(..., ge=0)
    amount_vnd: int = Field(..., ge=0)
    label: str = ""


class ExpectedInflowItem(BaseModel):
    day: int = Field(..., ge=0)
    amount_vnd: int = Field(..., ge=0)
    label: str = ""
    is_uncertain: bool = False


class MorphosEvaluationRequest(BaseModel):
    workspace_id: str = "default"
    quote_id: Optional[str] = None
    sku: str = ""
    product_name: str = ""
    quantity: Optional[int] = Field(None, gt=0)
    unit: str = "hộp"
    moq: Optional[int] = Field(None, gt=0)
    base_unit_price_vnd: Optional[int] = Field(None, ge=0)
    price_tiers: List[PriceTier] = Field(default_factory=list, max_length=50)
    quote_valid_until_day: Optional[int] = Field(None, ge=0)
    acceptance_day: int = Field(default=0, ge=0)
    initial_cash_vnd: Optional[int] = Field(None, ge=0)
    min_reserve_vnd: int = Field(default=0, ge=0)
    payment_schedule: List[PaymentScheduleItem] = Field(default_factory=list, max_length=100)
    expected_inflows: List[ExpectedInflowItem] = Field(default_factory=list, max_length=100)
    inflow_realization_rate: float = Field(default=1.0, ge=0.0, le=1.0)
    inflow_delay_days: int = Field(default=0, ge=0)
    shipping_fee_vnd: Optional[int] = Field(None, ge=0)
    tax_vnd: Optional[int] = Field(None, ge=0)
    other_cost_vnd: Optional[int] = Field(None, ge=0)
    # Trạng thái xác nhận của con người (Mặc định False!)
    all_required_fields_confirmed: bool = False
    unconfirmed_field_names: List[str] = []
    # So sánh chi phí vốn ngầm
    spot_total_price_vnd: Optional[int] = Field(None, ge=0)
    spot_payment_day: int = Field(default=0, ge=0)
    short_term_loan_rate_annual: float = Field(default=0.15, ge=0.0, le=1.0)


class CashflowDaySnapshot(BaseModel):
    day: int
    opening_balance_vnd: int
    total_outflow_vnd: int
    total_inflow_vnd: int
    closing_balance_vnd: int
    outflow_details: List[str]
    inflow_details: List[str]
    is_negative: bool


class NegativeMilestone(BaseModel):
    day: int
    negative_balance_vnd: int
    shortfall_vnd: int
    cause: str


class ImplicitCapitalAnalysis(BaseModel):
    trade_credit_implied_annual_rate_pct: float
    bank_annual_rate_pct: float
    deferred_is_more_expensive_than_bank: bool
    summary: str


class MorphosEvaluationResponse(BaseModel):
    status: MorphosStatus
    sku: str
    product_name: str
    missing_fields: List[str] = []
    violations: List[str] = []
    conditional_notes: List[str] = []
    merchandise_subtotal_vnd: Optional[int] = None
    total_scheduled_payment_vnd: Optional[int] = None
    cashflow_timeline: List[CashflowDaySnapshot] = []
    negative_milestones: List[NegativeMilestone] = []
    implicit_capital_analysis: Optional[ImplicitCapitalAnalysis] = None
    disclaimer: str = (
        "Kết quả do Động cơ toán học MORPHOS tính toán trên đơn vị VND nguyên đồng. "
        "Tuyệt đối không có trạng thái AI 'đã phê duyệt' hay 'chắc chắn thành công'."
    )


# ============================================================================
# 8. TELEMETRY & NHẬT KÝ KIỂM TOÁN (AUDIT EVENTS)
# ============================================================================

class ExtractionTelemetryRequest(BaseModel):
    quote_id: str
    model_id: str = "gemini-2.5-flash-lite"
    ai_suggested_json: str
    user_confirmed_json: str
    edited_fields_count: int = 0
    time_to_confirm_ms: int = 0


class AuditEventRecord(BaseModel):
    event_id: str
    actor: str
    action_type: str
    payload_summary: str
    created_at: str


class CounterfactualAdjustment(BaseModel):
    option_id: str  # ADJ-01, ADJ-02, ADJ-03, ADJ-04
    lever: str
    description_vi: str
    required_reduction_vnd: Optional[int] = None
    recommended_payment_day: Optional[int] = None
    min_required_inflow_vnd: Optional[int] = None
    min_required_inflow_pct: Optional[float] = None
    max_affordable_qty: Optional[int] = None
    current_moq: Optional[int] = None
    max_fair_installment_total_vnd: Optional[int] = None
    net_saving_with_short_term_loan_vnd: Optional[int] = None


class CounterfactualResult(BaseModel):
    """Kết quả 4 đòn bẩy điều chỉnh khi MORPHOS trả về REJECTED hoặc CONDITIONAL."""
    solver_status: str = "SOLVED"
    adjustments_count: int = 0
    recommended_adjustments: List[Dict[str, Any]] = []
    max_day0_payment_vnd: Optional[int] = None
    earliest_safe_batch2_day: Optional[int] = None
    min_required_inflow_vnd: Optional[int] = None
    max_affordable_qty: Optional[int] = None
    notes: List[str] = []


class NegotiationTacticVerification(BaseModel):
    status_after: str
    min_balance_after_vnd: int


class NegotiationStrategyItem(BaseModel):
    strategy_id: str  # "CASHFLOW_FIRST" | "DISCOUNT_TRADE" | "SPLIT_SHIPMENT"
    title: str
    target_metric: str
    message_body: str
    params: Dict[str, Any]
    verification: NegotiationTacticVerification
    feasible: bool
    infeasible_reason: Optional[str] = None


class NegotiationMessagesResponse(BaseModel):
    sku: str
    product_name: str
    strategies: List[NegotiationStrategyItem]


class StressGridCell(BaseModel):
    realization_pct: int
    delay_days: int
    status: str
    min_balance_vnd: int
    ending_balance_vnd: int
    is_safe: bool
    deficit_days: List[int] = []


class LiquidityBreakingPoint(BaseModel):
    min_safe_realization_pct_by_delay: Dict[str, Optional[int]]
    max_safe_delay_days_at_100: Optional[int] = None
    first_failing_cell: Optional[Dict[str, int]] = None
    summary_vi: str


class StressMatrixResponse(BaseModel):
    sku: str
    product_name: str
    grid: List[StressGridCell]
    breaking_point: LiquidityBreakingPoint


class OrderOptionItem(BaseModel):
    option_id: str  # "ORIGINAL" | "DELAY_PAYMENT" | "REDUCE_QUANTITY" | "SPLIT_SHIPMENT"
    title: str
    tagline: str
    description: str
    badge_label: str
    badge_status: str = "neutral"  # "recommended" | "warning" | "caution" | "neutral"
    total_cost_vnd: int
    day0_cash_required_vnd: int
    schedule_description: str
    status: str  # "CONDITIONAL" | "REJECTED" | "DATA_INCOMPLETE"
    min_balance_vnd: int
    ending_balance_vnd: int
    trade_credit_implied_annual_rate_pct: Optional[float] = None
    pros: str
    cons: str
    is_recommended: bool = False
    rank: int = 1
    rank_score_explanation: str = ""


class OrderOptionsResponse(BaseModel):
    sku: str
    product_name: str
    options: List[OrderOptionItem]
    recommended_option_id: str
    rank_reason: str


# ============================================================================
# 9. CHATBOX & CẤU HÌNH API KEY TƯƠNG TÁC
# ============================================================================

class ConfigureApiKeyRequest(BaseModel):
    api_key: str
    model_id: Optional[str] = None


class ChatMessage(BaseModel):
    role: str  # "user" | "assistant" | "model"
    content: str = Field(..., max_length=4_000)


class ChatRequest(BaseModel):
    messages: List[ChatMessage] = Field(..., min_length=1, max_length=20)
    context: Optional[Dict[str, Any]] = None


class ChatResponse(BaseModel):
    reply: str
    model_id: str
    status: str
    citations: List[EvidenceCitation] = []
    warnings: List[str] = []
