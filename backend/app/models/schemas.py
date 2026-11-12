"""
Pydantic Schemas cho toàn bộ giao diện API của VIETBIZ GENESIS.
"""

from enum import Enum
from typing import Dict, List, Optional, Any, Tuple
from pydantic import BaseModel, Field


# ============================================================================
# 1. TRẠNG THÁI HỆ THỐNG & NHÀ CUNG CẤP AI
# ============================================================================

class ProviderStatus(str, Enum):
    UNCONFIGURED = "unconfigured"
    CONFIGURED = "configured"
    VERIFIED = "verified"
    RATE_LIMITED = "rate_limited"
    MISCONFIGURED = "misconfigured"


class SystemHealthResponse(BaseModel):
    status: str = "ok"
    app_version: str
    gemini_provider_status: ProviderStatus
    model_id: str
    key_masked: str
    spending_cap_usd: float
    current_spent_usd: float
    message: str


# ============================================================================
# 2. DATA HUB & BẰNG CHỨNG THỊ TRƯỜNG
# ============================================================================

class DataLabel(str, Enum):
    ACTUAL = "actual"
    ASSUMPTION = "assumption"
    SYNTHETIC = "synthetic"
    AI_DERIVED = "ai_derived"


class MarketRecordSchema(BaseModel):
    record_id: str
    version_id: str
    topic: str
    metric: str
    value: str
    unit: str
    period: str
    region: str
    source_ref: str
    source_url: str
    source_date: str
    data_label: DataLabel = DataLabel.SYNTHETIC


class MarketSearchRequest(BaseModel):
    query: str
    workspace_id: str = "default_workspace"
    enable_web_grounding: bool = False
    version_id: str = "v1.0-grounded-2026"


class EvidenceCitation(BaseModel):
    source_id: str
    title: str
    url: str
    access_date: str
    snippet: str
    claim_supported: str


class MarketSearchResponse(BaseModel):
    query: str
    matched_count: int
    web_grounding_used: bool
    records: List[MarketRecordSchema] = []
    citations: List[EvidenceCitation] = []
    tool_trace: str


# ============================================================================
# 3. TRÍCH XUẤT BÁO GIÁ (HUMAN-IN-THE-LOOP)
# ============================================================================

class ExtractedField(BaseModel):
    field_name: str
    value: Any
    source_snippet: str
    confirmed: bool = False
    required: bool = True
    unit_or_currency: Optional[str] = None


class QuoteExtractionRequest(BaseModel):
    workspace_id: str = "default_workspace"
    raw_text: str
    document_name: str = "bao_gia_sample.txt"
    document_id: Optional[str] = None


class QuoteExtractionResponse(BaseModel):
    document_name: str
    security_warnings: List[str] = []
    engine_used: str
    fields: Dict[str, ExtractedField]
    missing_required_fields: List[str]
    disclaimer: str = (
        "Mọi trường trích xuất từ AI chỉ là ĐỀ XUẤT (confirmed=False). "
        "Người dùng bắt buộc phải xác nhận từng trường trước khi đưa vào tính toán MORPHOS."
    )


# ============================================================================
# 4. CHỨC NĂNG A: SÀNG LỌC NGÁCH 4 TIÊU CHÍ
# ============================================================================

class NicheCandidateInput(BaseModel):
    sku: str
    name: str
    category: str
    region: str
    moq: Optional[int] = None
    unit_price_vnd: Optional[int] = None
    working_capital_vnd: Optional[int] = None
    industry_growth_positive: Optional[bool] = None
    search_trend_non_declining: Optional[bool] = None
    competitor_count: Optional[int] = None
    competitor_threshold_defined: bool = False
    has_supply_source: Optional[bool] = None
    has_sales_channel: Optional[bool] = None
    evidence_sources: List[str] = []
    missing_notes: List[str] = []


class NicheScoreResponse(BaseModel):
    sku: str
    name: str
    category: str
    region: str
    scores: Dict[str, Optional[int]]
    explanations: Dict[str, str]
    capital_tie_up_ratio: Optional[float]
    all_four_criteria_complete: bool
    total_score_out_of_12: Optional[int]
    weighted_score: Optional[float]
    status_label: str
    missing_fields: List[str]
    evidence_sources: List[str]
    transfer_payload_to_morphos: Dict[str, str]  # Chỉ SKU & tên sản phẩm


# ============================================================================
# 5. ĐỘNG CƠ MORPHOS: CHÂN LÝ TÀI CHÍNH XÁC ĐỊNH (VND NGUYÊN ĐỒNG)
# ============================================================================

class MorphosStatus(str, Enum):
    DATA_INCOMPLETE = "DATA_INCOMPLETE"
    REJECTED = "REJECTED"
    CONDITIONAL = "CONDITIONAL"


class PriceTier(BaseModel):
    min_qty: int
    max_qty: Optional[int] = None
    unit_price_vnd: int


class PaymentScheduleItem(BaseModel):
    day: int
    amount_vnd: int
    label: str


class ExpectedInflowItem(BaseModel):
    day: int
    amount_vnd: int
    label: str
    is_uncertain: bool = False


class MorphosEvaluationRequest(BaseModel):
    workspace_id: str = "default_workspace"
    sku: str
    product_name: str
    quantity: Optional[int] = None
    unit: str = "hộp"
    moq: Optional[int] = None
    base_unit_price_vnd: Optional[int] = None
    price_tiers: List[PriceTier] = []
    quote_valid_until_day: Optional[int] = None
    acceptance_day: int = 0
    initial_cash_vnd: Optional[int] = None
    min_reserve_vnd: int = 0
    payment_schedule: List[PaymentScheduleItem] = []
    expected_inflows: List[ExpectedInflowItem] = []
    inflow_realization_rate: float = 1.0
    inflow_delay_days: int = 0
    shipping_fee_vnd: Optional[int] = None
    tax_vnd: Optional[int] = None
    other_cost_vnd: Optional[int] = None
    # Trạng thái xác nhận của con người (Bắt buộc)
    all_required_fields_confirmed: bool = True
    unconfirmed_field_names: List[str] = []
    # So sánh chi phí vốn ngầm
    spot_total_price_vnd: Optional[int] = None
    spot_payment_day: int = 0
    short_term_loan_rate_annual: float = 0.15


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
# 6. COPILOT CHAT & ALLOWLIST TOOLS
# ============================================================================

class ChatRole(str, Enum):
    USER = "user"
    ASSISTANT = "assistant"
    SYSTEM = "system"


class ChatMessage(BaseModel):
    role: ChatRole
    content: str


class CopilotChatRequest(BaseModel):
    workspace_id: str = "default_workspace"
    messages: List[ChatMessage]
    enable_web_grounding: bool = False
    context_data_version: str = "v1.0-grounded-2026"


class CopilotChatResponse(BaseModel):
    reply: str
    data_status: MorphosStatus = MorphosStatus.DATA_INCOMPLETE
    tools_executed: List[str] = []
    citations: List[EvidenceCitation] = []
    model_id: str
    tokens_used: Optional[int] = None
