"""
backend/ai/schemas.py — Pydantic v2 Models cho toàn bộ giao diện API của VIETBIZ GENESIS.
"""

from enum import Enum
from typing import Dict, List, Optional, Any, Literal
from pydantic import BaseModel, Field, model_validator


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
    workspace_id: Optional[str] = None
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


class QuoteSource(str, Enum):
    EXTRACTED = "extracted"
    USER_ENTERED = "user_entered"
    SAMPLE = "sample"


class PaymentScheduleItem(BaseModel):
    day: int = Field(..., ge=0)
    amount_vnd: int = Field(..., ge=0)
    label: str = ""

    @model_validator(mode="before")
    @classmethod
    def validate_installment(cls, data: Any) -> Any:
        if isinstance(data, (list, tuple)):
            if len(data) < 2:
                raise ValueError("Mỗi đợt thanh toán dạng danh sách phải có ít nhất 2 phần tử: [ngày, số tiền].")
            return {
                "day": data[0],
                "amount_vnd": data[1],
                "label": str(data[2]) if len(data) > 2 else f"Đợt (Ngày {data[0]})",
            }
        elif isinstance(data, dict):
            amt = data.get("amount_vnd", data.get("amount"))
            if amt is None:
                raise ValueError("Thiếu trường số tiền thanh toán (amount_vnd).")
            d = data.get("day")
            if d is None:
                raise ValueError("Thiếu trường ngày thanh toán (day).")
            return {
                "day": d,
                "amount_vnd": amt,
                "label": str(data.get("label", "")),
            }
        return data


class StandardQuoteRecord(BaseModel):
    quote_id: str
    supplier_name: Optional[str] = "Nhà cung cấp"
    sku: str = ""
    product_name: str = ""
    quantity: int = Field(default=1, ge=1)
    unit: str = "hộp"
    moq: int = Field(default=1, ge=1)
    base_unit_price_vnd: int = Field(default=0, ge=0)
    shipping_fee_vnd: int = Field(default=0, ge=0)
    tax_vnd: int = Field(default=0, ge=0)
    other_cost_vnd: int = Field(default=0, ge=0)
    spot_total_price_vnd: Optional[int] = Field(default=None, ge=0)
    quote_valid_until_day: int = Field(default=30, ge=0)
    payment_schedule: List[PaymentScheduleItem] = Field(default_factory=list)
    total_payment_vnd: int = Field(default=0, ge=0)
    source: Literal["extracted", "user_entered", "sample"] = "extracted"
    confirmed_at: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def normalize_fields(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if "moq" not in data or data["moq"] is None:
                data["moq"] = 1
            if "shipping_fee_vnd" not in data and "shipping_vnd" in data:
                data["shipping_fee_vnd"] = data["shipping_vnd"]
            if "tax_vnd" not in data and "vat_vnd" in data:
                data["tax_vnd"] = data["vat_vnd"]
            if "other_cost_vnd" not in data and "other_fees_vnd" in data:
                data["other_cost_vnd"] = data["other_fees_vnd"]
            if "total_payment_vnd" not in data or not data["total_payment_vnd"]:
                qty = data.get("quantity") or 0
                price = data.get("base_unit_price_vnd") or 0
                ship = data.get("shipping_fee_vnd") or 0
                t = data.get("tax_vnd") or 0
                oth = data.get("other_cost_vnd") or 0
                data["total_payment_vnd"] = int(qty) * int(price) + int(ship) + int(t) + int(oth)
        return data


class QuoteConfirmRequest(BaseModel):
    quote_id: str
    sku: str
    product_name: str = ""
    quantity: int = Field(..., gt=0)
    unit: str = "hộp"
    moq: int = Field(..., gt=0)
    base_unit_price_vnd: int = Field(..., ge=0)
    quote_valid_until_day: int = Field(default=30, ge=0)
    payment_schedule: List[PaymentScheduleItem] = Field(..., min_length=1, max_length=100)
    spot_total_price_vnd: Optional[int] = Field(None, ge=0)
    shipping_fee_vnd: Optional[int] = Field(default=0, ge=0)
    tax_vnd: Optional[int] = Field(default=0, ge=0)
    other_cost_vnd: Optional[int] = Field(default=0, ge=0)
    supplier_name: Optional[str] = None
    source: Literal["extracted", "user_entered", "sample"] = "extracted"

    @model_validator(mode="before")
    @classmethod
    def normalize_aliases(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if "vat_vnd" in data and "tax_vnd" not in data:
                data["tax_vnd"] = data["vat_vnd"]
            if "shipping_vnd" in data and "shipping_fee_vnd" not in data:
                data["shipping_fee_vnd"] = data["shipping_vnd"]
            if "other_fees_vnd" in data and "other_cost_vnd" not in data:
                data["other_cost_vnd"] = data["other_fees_vnd"]
        return data


class QuoteConfirmResponse(BaseModel):
    status: str
    quote_id: str
    content_hash: str
    message: str


class QuoteExtractionRequest(BaseModel):
    workspace_id: Optional[str] = None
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
    sku: str = "NICHE-CUSTOM"
    name: str
    category: str = "Tổng hợp"
    region: str = "Toàn quốc"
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


class NicheSuggestRequest(BaseModel):
    query: str = "Hộp bao bì carton đóng gói TMĐT"
    workspace_id: str = "default"


class NicheSuggestionResponse(BaseModel):
    candidate: NicheCandidateInput
    reasoning: str
    data_label: str = "assumption"
    grounded_chunks_used: List[str] = []
    available_seed_candidates: List[str] = []


# ============================================================================
# 6. ĐỘNG CƠ MORPHOS: CHÂN LÝ TÀI CHÍNH XÁC ĐỊNH (VND NGUYÊN ĐỒNG)
# ============================================================================

class MorphosStatus(str, Enum):
    DATA_INCOMPLETE = "DATA_INCOMPLETE"
    REJECTED = "REJECTED"
    CONDITIONAL = "CONDITIONAL"


class MorphosBenchmarkCase(BaseModel):
    case_id: str
    title: str
    expected_status: MorphosStatus
    expected_ending_cash_vnd: Optional[int]
    expected_deficit_count: int
    actual_status: Optional[MorphosStatus] = None
    actual_ending_cash_vnd: Optional[int] = None
    actual_deficit_count: Optional[int] = None
    passed: Optional[bool] = None


class PriceTier(BaseModel):
    min_qty: int = Field(..., gt=0)
    max_qty: Optional[int] = Field(None, gt=0)
    unit_price_vnd: int = Field(..., ge=0)


class ExpectedInflowItem(BaseModel):
    day: int = Field(..., ge=0)
    amount_vnd: int = Field(..., ge=0)
    label: str = ""
    is_uncertain: bool = False


class MorphosEvaluationRequest(BaseModel):
    workspace_id: Optional[str] = None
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
    ending_cash_balance_vnd: Optional[int] = None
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
    chart_spec: Optional["ChartSpec"] = None


# ============================================================================
# 10. BỐI CẢNH DOANH NGHIỆP, SO SÁNH NHÀ CUNG CẤP & HIỆU QUẢ KINH DOANH
# ============================================================================

class ExpectedInflowItem(BaseModel):
    day: int = Field(..., ge=0)
    amount_vnd: int = Field(..., ge=0)
    description: str = Field(default="")
    is_realized: bool = Field(default=True)


class BusinessContextInput(BaseModel):
    initial_cash_vnd: int = Field(..., ge=0)
    min_reserve_vnd: int = Field(..., ge=0)
    expected_inflows: List[ExpectedInflowItem] = Field(default_factory=list)
    short_term_loan_rate_annual: float = Field(default=0.09, ge=0.0, le=1.0)
    platform_settlement_delay_days: int = Field(default=7, ge=0, le=365)
    target_retail_price_vnd: Optional[int] = Field(default=None, ge=0)


class BusinessContextResponse(BaseModel):
    workspace_id: str
    initial_cash_vnd: int
    min_reserve_vnd: int
    expected_inflows: List[ExpectedInflowItem]
    short_term_loan_rate_annual: float
    platform_settlement_delay_days: int
    target_retail_price_vnd: Optional[int] = None
    updated_at: str


class CompareSuppliersRequest(BaseModel):
    quote_ids: List[str] = Field(..., min_length=2, max_length=5)


class SupplierComparisonItem(BaseModel):
    quote_id: str
    supplier_name: str
    sku: str
    quantity: int
    unit: str
    merchandise_total_vnd: int
    vat_vnd: int
    shipping_vnd: int
    other_fees_vnd: int
    total_landed_cost_vnd: int
    landed_cost_per_unit_vnd: int
    payment_schedule: List[Any]
    morphos_status: str
    min_balance_vnd: int
    ending_balance_vnd: int
    implicit_capital_cost_vnd: int
    trade_credit_implied_annual_rate_pct: Optional[float] = None
    clause_risks_count: int = 0
    clause_risks: List[ClauseRisk] = []
    rank: int = 1
    rank_reason: str = ""
    is_recommended: bool = False
    source: Literal["extracted", "user_entered", "sample"] = "extracted"


class SupplierComparisonResponse(BaseModel):
    workspace_id: str
    items: List[SupplierComparisonItem]
    recommended_quote_id: Optional[str] = None
    comparison_summary: str
    best_unit_cost_quote_id: Optional[str] = None
    safest_cashflow_quote_id: Optional[str] = None


class SourcingOptimizationInput(BaseModel):
    quote_id: Optional[str] = None
    retail_price_vnd: Optional[int] = Field(default=None, ge=0)
    platform_fee_pct: float = Field(default=0.10, ge=0.0, le=0.50)
    operating_cost_per_unit_vnd: int = Field(default=0, ge=0)
    sales_velocity_units_per_day: Optional[float] = Field(default=None, ge=0.0)
    daily_holding_cost_per_unit_vnd: int = Field(default=50, ge=0)
    cod_return_rate: float = Field(default=0.0, ge=0.0, le=0.50)
    return_shipping_cost_vnd: int = Field(default=0, ge=0)
    initial_cash_vnd: Optional[int] = Field(default=None, ge=0)
    min_reserve_vnd: Optional[int] = Field(default=None, ge=0)


class SensitivityScenario(BaseModel):
    name: str
    label: str
    velocity_units_per_day: float
    retail_price_vnd: int
    unit_gross_margin_vnd: int
    gross_margin_pct: float
    days_to_sell_out: int
    total_revenue_vnd: int
    total_gross_profit_vnd: int
    payback_days: int
    morphos_status: str


class SourcingOptimizationResponse(BaseModel):
    status: str
    missing_fields: List[str] = []
    blocking_constraints: List[str] = []
    quote_id: Optional[str] = None
    quantity: int = 0
    landed_cost_per_unit_vnd: int = 0
    retail_price_vnd: int = 0
    unit_gross_margin_vnd: int = 0
    gross_margin_pct: float = 0.0
    days_to_sell_out: int = 0
    estimated_holding_cost_vnd: int = 0
    breakeven_units: int = 0
    payback_days: int = 0
    scenarios: List[SensitivityScenario] = []
    recommended_order_quantity: Optional[int] = None
    quantity_recommendation_reason: str = ""
    cod_return_rate: float = 0.0
    return_shipping_cost_vnd: int = 0
    data_label: str = "assumption"


class ChartSeries(BaseModel):
    key: str
    name: str
    color: Optional[str] = None


class ChartSpec(BaseModel):
    chart_type: str = Field(..., pattern="^(bar|line|area|composed)$")
    title: str
    description: Optional[str] = None
    x_key: str
    y_keys: List[ChartSeries]
    data: List[Dict[str, Any]]
    unit: Optional[str] = "VND"

