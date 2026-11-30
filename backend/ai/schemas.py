"""
backend/ai/schemas.py — Pydantic v2 Models cho toàn bộ giao diện API của VIETBIZ GENESIS.
"""

from enum import Enum
from typing import Dict, List, Optional, Any, Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

MAX_SAFE_INTEGER = 9007199254740991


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
    quote_valid_until_day: int = Field(..., ge=0)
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


class RawPriceTier(BaseModel):
    min_qty: int = Field(default=1, ge=1)
    max_qty: Optional[int] = Field(default=None, ge=1)
    unit_price: int = Field(default=0, ge=0)
    currency: str = "VND"


class RawLineItem(BaseModel):
    sku: str = ""
    product_name: str = ""
    quantity: int = Field(default=0, ge=0)
    unit: str = ""
    unit_price: int = Field(default=0, ge=0)
    amount: int = Field(default=0, ge=0)
    currency: str = "VND"


class RawImageQuoteExtraction(BaseModel):
    supplier_name: Optional[str] = None
    sku: Optional[str] = None
    product_name: Optional[str] = None
    quantity: Optional[int] = None
    unit: Optional[str] = None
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
    currency: Optional[str] = "VND"
    exchange_rate_to_vnd: Optional[int] = None
    incoterms: Optional[str] = None
    price_tiers: List[RawPriceTier] = Field(default_factory=list)
    line_items: List[RawLineItem] = Field(default_factory=list)


class QuoteAuditSummary(BaseModel):
    merchandise_total_vnd: int = 0
    surcharge_total_vnd: int = 0
    total_landed_cost_vnd: int = 0
    effective_unit_landed_cost_vnd: int = 0
    hidden_surcharge_pct: float = 0.0
    spot_vs_installment_spread_vnd: Optional[int] = None
    spot_vs_installment_spread_pct: Optional[float] = None
    day0_upfront_pct: Optional[float] = None
    risk_score: int = 0
    audit_verdict: str = "CẦN ĐỐI CHIẾU"
    detected_supplier_name: Optional[str] = None
    action_items: List[str] = Field(default_factory=list)


class QuoteExtractionResponse(BaseModel):
    document_name: str
    extraction_mode: Literal["rule_based", "hybrid_ai", "multimodal_ai"] = "rule_based"
    security_warnings: List[str] = []
    fields: Dict[str, ExtractedField]
    missing_required_fields: List[str]
    cross_check: Optional[QuoteCrossCheckResult] = None
    clause_risks: List[ClauseRisk] = Field(default_factory=list)
    audit_summary: Optional[QuoteAuditSummary] = None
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


class NicheCandidateSuggestionOutput(BaseModel):
    candidate: NicheCandidateInput
    reasoning: str = ""
    evidence_by_field: Dict[str, List[str]] = Field(default_factory=dict)


class NicheSuggestionResponse(BaseModel):
    candidate: NicheCandidateInput
    reasoning: str
    data_label: str = "assumption"
    suggestion_mode: Literal["gemini_rag", "seed_fallback"] = "seed_fallback"
    grounded_chunks_used: List[str] = []
    available_seed_candidates: List[str] = []
    evidence_by_field: Dict[str, List[str]] = Field(default_factory=dict)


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
    engine_group: Optional[str] = "morphos"
    metric_label: Optional[str] = None
    expected_summary_text: Optional[str] = None
    actual_summary_text: Optional[str] = None
    input_summary: Optional[List[str]] = None
    diagnostics: Optional[List[str]] = None
    simulation_payload: Optional[Dict[str, Any]] = None
    elapsed_ms: Optional[float] = None


class MultiEngineBenchmarkSuiteResponse(BaseModel):
    total_cases: int
    passed_count: int
    failed_count: int
    pending_count: int
    elapsed_ms: float = 0.0
    cases: List[MorphosBenchmarkCase] = Field(default_factory=list)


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
    manual_scenario: bool = False
    sku: str = ""
    product_name: str = ""
    quantity: Optional[int] = Field(None, gt=0)
    unit: str = "hộp"
    moq: Optional[int] = Field(None, gt=0)
    base_unit_price_vnd: Optional[int] = Field(None, ge=0)
    price_tiers: List[PriceTier] = Field(default_factory=list, max_length=50)
    quote_valid_until_day: Optional[int] = Field(None, ge=0)
    acceptance_day: int = Field(default=0, ge=0)
    initial_cash_vnd: Optional[int] = Field(None, ge=0, le=MAX_SAFE_INTEGER)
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


class InflowSensitivityItem(BaseModel):
    inflow_index: int
    label: str
    planned_day: int
    amount_vnd: int
    max_safe_delay_days: int
    first_failing_delay_days: Optional[int] = None
    first_failure_day: Optional[int] = None
    shortfall_vnd: Optional[int] = None
    limit_reached: bool = False


class InflowSensitivityResponse(BaseModel):
    can_analyze: bool
    baseline_cash_safe: bool
    max_delay_days_scanned: int
    items: List[InflowSensitivityItem] = Field(default_factory=list)
    message: Optional[str] = None


class ScenarioFingerprint(BaseModel):
    status: str
    ending_cash_vnd: Optional[int] = None
    deficit_days: List[int] = Field(default_factory=list)
    shortfalls_vnd: List[int] = Field(default_factory=list)


class NextStepSelection(BaseModel):
    model_config = ConfigDict(extra="forbid")

    candidate_id: str
    reason_code: Literal["TEST_DELAY", "COMPARE_PAYMENT_TERMS"]


class NextStepScenario(BaseModel):
    candidate_id: str
    title: str
    action_kind: Literal["DELAY_INFLOW", "MOVE_SECOND_PAYMENT"]
    from_day: Optional[int] = None
    to_day: int
    effect_summary: str
    scenario_plan: MorphosEvaluationRequest
    fingerprint: ScenarioFingerprint


class NextStepProposal(BaseModel):
    candidate_id: str
    title: str
    reason_code: Literal["TEST_DELAY", "COMPARE_PAYMENT_TERMS"]
    reason_text: str
    source: Literal["GEMINI", "MORPHOS_RULES"]


class NextStepResponse(BaseModel):
    status: Literal["READY", "BLOCKED", "NO_CANDIDATE"]
    source: Literal["GEMINI", "MORPHOS_RULES", "NONE"]
    guard_status: Literal["PASS", "BLOCKED"]
    message: Optional[str] = None
    proposal: Optional[NextStepProposal] = None
    candidates: List[NextStepScenario] = Field(default_factory=list)


class NextStepRunRequest(BaseModel):
    candidate_id: str
    plan: MorphosEvaluationRequest


class NextStepRunResponse(BaseModel):
    guard_status: Literal["PASS", "BLOCKED"]
    message: str
    candidate_id: str
    scenario_plan: Optional[MorphosEvaluationRequest] = None
    evaluation: Optional[MorphosEvaluationResponse] = None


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
    draft_source: Literal["template", "gemini"] = "template"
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
    scenario_quantity: Optional[int] = None
    scenario_payment_schedule: List[PaymentScheduleItem] = Field(default_factory=list)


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
    content: str = Field(..., min_length=1, max_length=4_000)

    @field_validator("content")
    @classmethod
    def _reject_blank_content(cls, value: str) -> str:
        if not value or not value.strip():
            raise ValueError("Nội dung tin nhắn không được để trống.")
        return value


class ChatRequest(BaseModel):
    messages: List[ChatMessage] = Field(..., min_length=1, max_length=20)
    context: Optional[Dict[str, Any]] = None
    conversation_id: Optional[str] = Field(default=None, max_length=80)
    model_tier: Optional[str] = None


class UiNavigationAction(BaseModel):
    action_id: str
    type: Literal[
        "NAVIGATE_STEP",
        "OPEN_FINANCE_DRAWER",
        "PREFILL_MORPHOS",
        "PREFILL_NICHE",
        "PREFILL_QUOTE_BUILDER",
        "RUN_SURVIVAL_RADAR",
    ]
    step: Optional[str] = None
    subtab: Optional[str] = None
    label: str
    description: str = ""
    auto_navigate: bool = False
    payload: Dict[str, Any] = Field(default_factory=dict)


class AgentToolCall(BaseModel):
    tool_name: str
    arguments: Dict[str, Any] = Field(default_factory=dict)


class AgentToolResult(BaseModel):
    tool_name: str
    success: bool
    data: Dict[str, Any] = Field(default_factory=dict)
    summary_for_user: str
    ui_card_type: Optional[str] = None
    ui_actions: List[UiNavigationAction] = Field(default_factory=list)


class ChatResponse(BaseModel):
    reply: str
    model_id: str
    status: str
    citations: List[EvidenceCitation] = []
    warnings: List[str] = []
    chart_spec: Optional["ChartSpec"] = None
    tool_result: Optional["AgentToolResult"] = None
    tool_results: List[AgentToolResult] = Field(default_factory=list)
    ui_actions: List[UiNavigationAction] = Field(default_factory=list)
    credits_charged: Optional[int] = None
    credits_remaining: Optional[int] = None


class AdvisorChatHistoryTurn(BaseModel):
    question: str
    context: Dict[str, Any] = Field(default_factory=dict)
    reply: ChatResponse
    created_at: str


class AdvisorChatHistoryResponse(BaseModel):
    turns: List[AdvisorChatHistoryTurn] = Field(default_factory=list)


class AdvisorChatConversation(BaseModel):
    conversation_id: str
    title: str
    created_at: str
    updated_at: str


class AdvisorChatConversationsResponse(BaseModel):
    conversations: List[AdvisorChatConversation] = Field(default_factory=list)


# ============================================================================
# 10. BỐI CẢNH DOANH NGHIỆP, SO SÁNH NHÀ CUNG CẤP & HIỆU QUẢ KINH DOANH
# ============================================================================

class ExpectedInflowItem(BaseModel):
    day: int = Field(..., ge=0)
    amount_vnd: int = Field(..., ge=0)
    description: str = Field(default="")
    is_realized: bool = Field(default=True)
    recurs_monthly: bool = False


class FixedCostItem(BaseModel):
    day: int = Field(..., ge=1, le=730)
    amount_vnd: int = Field(..., gt=0)
    label: str = Field(..., min_length=1, max_length=160)
    recurs_monthly: bool = False
    can_cut: bool = True
    cost_category: str = "operations"


class PurchaseOutflowItem(BaseModel):
    day: int = Field(..., ge=1, le=730)
    amount_vnd: int = Field(..., gt=0)
    label: str = Field(..., min_length=1, max_length=160)
    recurs_monthly: bool = False
    quote_id: Optional[str] = None
    cost_category: str = "inventory"


class BusinessContextInput(BaseModel):
    initial_cash_vnd: int = Field(..., ge=0, le=MAX_SAFE_INTEGER)
    min_reserve_vnd: int = Field(..., ge=0)
    expected_inflows: List[ExpectedInflowItem] = Field(default_factory=list, max_length=100)
    fixed_costs: List[FixedCostItem] = Field(default_factory=list, max_length=200)
    purchase_outflows: List[PurchaseOutflowItem] = Field(default_factory=list, max_length=200)
    short_term_loan_rate_annual: float = Field(default=0.09, ge=0.0, le=1.0)
    platform_settlement_delay_days: int = Field(default=7, ge=0, le=365)
    target_retail_price_vnd: Optional[int] = Field(default=None, ge=0)


class BusinessContextResponse(BaseModel):
    workspace_id: str
    initial_cash_vnd: int
    min_reserve_vnd: int
    expected_inflows: List[ExpectedInflowItem]
    fixed_costs: List[FixedCostItem] = Field(default_factory=list)
    purchase_outflows: List[PurchaseOutflowItem] = Field(default_factory=list)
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
    damage_rate_on_return_pct: float = Field(default=0.0, ge=0.0, le=100.0)
    ad_spend_per_order_vnd: int = Field(default=0, ge=0)
    tax_rate_pct: float = Field(default=0.0, ge=0.0, le=100.0)
    fixed_fee_per_order_vnd: int = Field(default=0, ge=0)
    initial_cash_vnd: Optional[int] = Field(default=None, ge=0, le=MAX_SAFE_INTEGER)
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


# ============================================================================
# 11. WORKFLOW 6: THEO DÕI THỰC TẾ & HỒ SƠ QUYẾT ĐỊNH (DECISION RECORDS & ACTUALS)
# ============================================================================

class DecisionRecordCreate(BaseModel):
    quote_id: str
    order_date_day: int = Field(default=0, ge=0)
    planned_payment_schedule: List[Any] = Field(default_factory=list)
    planned_inflows: List[Any] = Field(default_factory=list)
    morphos_result_snapshot: Optional[Dict[str, Any]] = None
    morphos_status: Optional[str] = None
    notes: Optional[str] = None

    @field_validator("planned_payment_schedule", "planned_inflows")
    @classmethod
    def reject_negative_schedule_days(cls, items: List[Any]) -> List[Any]:
        for item in items:
            if not isinstance(item, dict):
                continue
            for key in ("day", "day_offset"):
                value = item.get(key)
                if value is not None:
                    try:
                        is_negative = float(value) < 0
                    except (TypeError, ValueError):
                        continue
                    if is_negative:
                        raise ValueError("Mốc ngày trong lịch kế hoạch phải từ 0 trở lên.")
        return items


class DecisionRecordResponse(BaseModel):
    decision_id: str
    workspace_id: str = "default"
    quote_id: str
    order_date_day: int
    planned_payment_schedule: List[Any] = Field(default_factory=list)
    planned_inflows: List[Any] = Field(default_factory=list)
    morphos_result_snapshot: Optional[Dict[str, Any]] = None
    morphos_status: Optional[str] = None
    notes: Optional[str] = None
    created_at: Optional[str] = None


class ActualEventCreate(BaseModel):
    event_type: Literal["payment", "delivery", "inflow", "other"]
    planned_day: Optional[int] = Field(default=None, ge=0)
    actual_day: Optional[int] = Field(default=None, ge=0)
    planned_amount_vnd: Optional[int] = Field(default=None, ge=0)
    actual_amount_vnd: Optional[int] = Field(default=None, ge=0)
    description: Optional[str] = ""


class ActualEventResponse(BaseModel):
    event_id: str
    decision_id: str
    event_type: Literal["payment", "delivery", "inflow", "other"]
    planned_day: Optional[int] = None
    actual_day: Optional[int] = None
    planned_amount_vnd: Optional[int] = None
    actual_amount_vnd: Optional[int] = None
    variance_days: Optional[int] = None
    variance_amount_vnd: Optional[int] = None
    description: Optional[str] = ""
    created_at: Optional[str] = None


class VarianceSummaryResponse(BaseModel):
    decision_id: str
    events: List[ActualEventResponse] = Field(default_factory=list)
    total_planned_amount_vnd: int = 0
    total_actual_amount_vnd: int = 0
    total_variance_amount_vnd: int = 0
    total_events_count: int = 0
    total_planned_inflow_vnd: int = 0
    total_actual_inflow_vnd: int = 0
    inflow_variance_vnd: int = 0
    total_planned_outflow_vnd: int = 0
    total_actual_outflow_vnd: int = 0
    outflow_variance_vnd: int = 0
    net_planned_cashflow_vnd: int = 0
    net_actual_cashflow_vnd: int = 0
    net_cashflow_variance_vnd: int = 0
    baseline_planned_inflow_vnd: int = 0
    baseline_planned_outflow_vnd: int = 0
    avg_delivery_delay_days: Optional[float] = None
    avg_inflow_delay_days: Optional[float] = None
    avg_payment_delay_days: Optional[float] = None
    ai_summary_note: str = (
        "Tóm tắt: Xem sai lệch bên dưới. Đây là theo dõi và mô phỏng dòng tiền "
        "theo dữ liệu cập nhật — không phải dự báo AI."
    )


# ============================================================================
# 12. SURVIVAL CASHFLOW & RUNWAY (RADAR SINH TỒN - BƯỚC 1 ĐẾN 5)
# ============================================================================

# Bước 1: Đối soát sàn (Settlement Parser)
class SettlementInflow(BaseModel):
    day: int = Field(..., ge=0)
    amount_vnd: int = Field(..., ge=0)
    label: str
    platform: str  # "shopee" | "tiktok" | "other"
    source_row: int = 0


class SettlementParseResponse(BaseModel):
    platform: str
    total_rows: int
    parsed_inflows: List[SettlementInflow] = Field(default_factory=list, max_length=100)
    rejected_rows: List[str] = Field(default_factory=list)
    total_expected_vnd: int = 0
    earliest_day: int = 0
    latest_day: int = 0
    aggregated_count: int = 0
    projected_inflows: List[SettlementInflow] = Field(default_factory=list)
    estimated_daily_net_vnd: int = 0
    avg_order_value_vnd: int = 0
    parsed_orders_count: int = 0


class SettlementImportRequest(BaseModel):
    inflows: List[SettlementInflow] = Field(default_factory=list, max_length=100)


class CurrencyConvertRequest(BaseModel):
    amount_foreign: float = Field(..., gt=0)
    currency: str = "CNY"
    rate_vnd_per_unit: float = Field(..., gt=0)
    transfer_fee_vnd: int = Field(default=0, ge=0)


class CurrencyConvertResponse(BaseModel):
    amount_vnd: int
    breakdown: str


# Bước 2: Runway & Ma trận cú sốc (Runway Engine & Shock Matrix)
class MonthlyRunwaySnapshot(BaseModel):
    month: int
    closing_balance_vnd: int
    cumulative_outflows_vnd: int
    cumulative_inflows_vnd: int


class RunwayComputeRequest(BaseModel):
    initial_cash_vnd: int = Field(..., ge=0, le=MAX_SAFE_INTEGER)
    min_reserve_vnd: int = Field(default=0, ge=0)
    fixed_costs: List[Dict[str, Any]] = Field(default_factory=list, max_length=200)
    purchase_outflows: List[Dict[str, Any]] = Field(default_factory=list, max_length=200)
    settlement_inflows: List[Dict[str, Any]] = Field(default_factory=list, max_length=100)
    simulation_days: int = 365
    platform_settlement_delay_days: Optional[int] = Field(default=None, ge=0, le=365)
    tax_regime: Literal["hkd", "enterprise"] = "hkd"
    prepaid_ads_wallet_vnd: int = Field(default=0, ge=0)

    @model_validator(mode="after")
    def _validate_cashflow_entries(self) -> "RunwayComputeRequest":
        for group_name, entries, min_day, min_amt in (
            ("fixed_costs", self.fixed_costs, 1, 1),
            ("purchase_outflows", self.purchase_outflows, 1, 1),
            ("settlement_inflows", self.settlement_inflows, 0, 0),
        ):
            for idx, item in enumerate(entries):
                raw_day = item.get("day", min_day)
                raw_amt = item.get("amount_vnd", 0)
                if isinstance(raw_day, bool) or not isinstance(raw_day, int) or not (min_day <= raw_day <= 730):
                    raise ValueError(
                        f"{group_name}[{idx}].day phải là số nguyên từ {min_day} đến 730."
                    )
                if isinstance(raw_amt, bool) or not isinstance(raw_amt, int) or raw_amt < min_amt:
                    raise ValueError(
                        f"{group_name}[{idx}].amount_vnd phải là số nguyên >= {min_amt}."
                    )
        return self


class RunwayResult(BaseModel):
    zero_cash_day: Optional[int] = None
    runway_days: int
    runway_months: float
    burn_rate_per_day_vnd: int
    min_balance_vnd: int
    min_balance_day: int
    monthly_snapshots: List[MonthlyRunwaySnapshot] = Field(default_factory=list)
    survived_full_period: bool = False


class ShockScenario(BaseModel):
    shock_type: str
    shock_magnitude: float
    description: str


class ShockResult(BaseModel):
    shock_type: str
    shock_magnitude: float
    base_runway_days: int
    shocked_runway_days: int
    days_shifted: int
    severity_label: str
    shocked_min_balance_vnd: Optional[int] = None
    delta_min_balance_vnd: Optional[int] = None
    monthly_snapshots: List[MonthlyRunwaySnapshot] = Field(default_factory=list)


class ShockMatrixResponse(BaseModel):
    base_runway_days: int
    shocks: List[ShockResult] = Field(default_factory=list)
    compound_shocks: List[ShockResult] = Field(default_factory=list)


# Bước 3: Đòn bẩy sinh tồn AI (AI Survival Levers)
class SurvivalLever(BaseModel):
    lever_id: str
    action_title: str
    category: str  # "PAYMENT_TERMS" | "INVENTORY_SPLIT" | "COST_CUTTING" | "PRICE_PROMOTION" | "MULTI_LEVER_COMBO"
    delta_days_survived: int
    difficulty: str  # "EASY" | "MEDIUM" | "HARD"
    cash_freed_vnd: int
    action_steps: List[str] = Field(default_factory=list)
    trade_off: str = ""
    is_combo: bool = False
    combined_lever_ids: List[str] = Field(default_factory=list)
    monthly_snapshots: List[MonthlyRunwaySnapshot] = Field(default_factory=list)


class SurvivalLeversResponse(BaseModel):
    base_runway_days: int
    levers: List[SurvivalLever] = Field(default_factory=list)
    ai_strategic_brief: str = ""
    disclaimer: str = "Đòn bẩy do mô hình toán MORPHOS đo lường ngày sống sót. AI hỗ trợ diễn đạt hành động."


class SurvivalAiBriefResponse(BaseModel):
    mode: Literal["gemini_live", "deterministic"]
    risk_level: Literal["CRITICAL", "WARNING", "HEALTHY"]
    headline: str
    executive_summary: str
    priority_actions: List[str] = Field(default_factory=list)
    shock_defense_note: str = ""
    recommended_lever_id: Optional[str] = None


class QuoteDeepAuditRequest(BaseModel):
    workspace_id: Optional[str] = None
    raw_text: str = Field(default="", max_length=20_000)
    sku: str = ""
    product_name: str = ""
    quantity: int = Field(default=1, ge=1)
    moq: int = Field(default=1, ge=1)
    base_unit_price_vnd: int = Field(default=0, ge=0)
    shipping_fee_vnd: int = Field(default=0, ge=0)
    tax_vnd: int = Field(default=0, ge=0)
    other_cost_vnd: int = Field(default=0, ge=0)
    spot_total_price_vnd: Optional[int] = Field(default=None, ge=0)
    quote_valid_until_day: Optional[int] = Field(default=None, ge=0)
    payment_schedule: List[PaymentScheduleItem] = Field(default_factory=list)
    supplier_name: Optional[str] = None


class QuoteNegotiationScript(BaseModel):
    script_id: str
    title: str
    goal: str
    message_text: str


class QuoteDeepAuditResponse(BaseModel):
    mode: Literal["gemini_live", "deterministic"]
    verdict: str
    risk_score: int
    executive_summary: str
    hidden_cost_findings: List[str] = Field(default_factory=list)
    negotiation_scripts: List[QuoteNegotiationScript] = Field(default_factory=list)


# Bước 4: Vòng quay tiền & Lịch nhắc nợ (CCC & Reminders)
class CccComputeRequest(BaseModel):
    dio_days: float = Field(default=30.0, ge=0.0)  # Days Inventory Outstanding (Tồn kho)
    dso_days: float = Field(default=15.0, ge=0.0)  # Days Sales Outstanding (Chờ thu từ sàn)
    dpo_days: float = Field(default=20.0, ge=0.0)  # Days Payable Outstanding (Trả nợ NCC)


class CccMetrics(BaseModel):
    dio_days: float
    dso_days: float
    dpo_days: float
    ccc_days: float
    interpretation: str
    recommendation: str


class ReminderItem(BaseModel):
    reminder_id: str
    due_day: int
    title: str
    category: str  # "SUPPLIER_PAYMENT" | "TAX" | "SETTLEMENT" | "FIXED_COST"
    amount_vnd: int
    is_urgent: bool = False


class RemindersResponse(BaseModel):
    reminders: List[ReminderItem] = Field(default_factory=list)
    total_upcoming_due_vnd: int = 0


# Bước 5: Biên lợi nhuận thực tế theo SKU (True Margin)
class SkuMarginInput(BaseModel):
    sku: str
    product_name: str
    selling_price_vnd: int = Field(..., gt=0)
    cogs_vnd: int = Field(..., gt=0)  # Giá vốn nhập kho
    platform_fee_pct: float = Field(default=12.0, ge=0.0, le=100.0)  # % phí sàn
    shipping_subsidy_vnd: int = Field(default=0, ge=0)  # Hỗ trợ ship
    return_rate_pct: float = Field(default=5.0, ge=0.0, le=100.0)  # Tỷ lệ hoàn hàng
    return_cost_per_return_vnd: int = Field(default=15000, ge=0)
    packaging_vnd: int = Field(default=3000, ge=0)
    ad_spend_per_order_vnd: int = Field(default=0, ge=0)
    tax_rate_pct: float = Field(default=0.0, ge=0.0, le=100.0)  # Thuế khoán hộ KD (1.5%) hoặc GTGT/TNDN
    monthly_fixed_overhead_vnd: Optional[int] = Field(default=None, ge=0)  # Định phí tháng thực tế để tính điểm hòa vốn
    damage_rate_on_return_pct: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    fixed_fee_per_order_vnd: int = Field(default=0, ge=0)
    tax_regime: Literal["hkd", "enterprise"] = "hkd"
    affiliate_fee_pct: float = Field(default=0.0, ge=0.0, le=50.0)
    shop_voucher_per_order_vnd: int = Field(default=0, ge=0)
    has_input_vat_invoice: bool = Field(default=True)
    vat_rate_pct: float = Field(default=8.0, ge=0.0, le=20.0)


class SkuMarginResult(BaseModel):
    sku: str
    product_name: str
    selling_price_vnd: int
    net_revenue_vnd: int
    total_variable_costs_vnd: int
    expected_return_cost_per_order_vnd: int
    tax_per_order_vnd: int = 0
    affiliate_fee_vnd: int = 0
    shop_voucher_vnd: int = 0
    vat_payable_vnd: int = 0
    cit_tax_vnd: int = 0
    gross_margin_vnd: int
    gross_margin_pct: float
    net_contribution_margin_vnd: int
    net_contribution_margin_pct: float
    break_even_units: int
    break_even_revenue_vnd: int = 0
    fixed_overhead_used_vnd: int = 10_000_000
    roas_breakeven: Optional[float] = None
    is_profitable: bool
    status_label: str  # "EXCELLENT" | "HEALTHY" | "RISKY" | "LOSS_MAKING"
    improvement_levers: List[str] = Field(default_factory=list)
    cash_break_even_units: Optional[int] = None
    return_loss_per_order_vnd: Optional[int] = None
    fixed_fee_per_order_vnd: int = 0
    tax_regime: str = "hkd"
    tax_regime_note: str = ""


class TrueMarginResponse(BaseModel):
    sku_results: List[SkuMarginResult] = Field(default_factory=list)
    portfolio_avg_margin_pct: float = 0.0


# ============================================================================
# 13. PROACTIVE CFO INSIGHTS, AGENTIC TOOLS & NEGOTIATION ROLEPLAY
# ============================================================================

# 1. Proactive CFO Banners
class CfoInsightItem(BaseModel):
    insight_id: str
    severity: Literal["CRITICAL", "WARNING", "OPPORTUNITY", "INFO"]
    title: str
    summary: str
    detail: str
    action_label: str
    action_prompt: str


class CfoInsightsRequest(BaseModel):
    quote_id: Optional[str] = None
    sku: Optional[str] = None
    initial_cash_vnd: Optional[int] = Field(default=None, ge=0, le=MAX_SAFE_INTEGER)
    min_reserve_vnd: Optional[int] = None
    morphos_status: Optional[str] = None
    negative_milestones: List[Dict[str, Any]] = Field(default_factory=list)
    ending_cash_balance_vnd: Optional[int] = None
    implicit_capital_cost_vnd: Optional[int] = None
    trade_credit_implied_annual_rate_pct: Optional[float] = None
    platform_settlement_delay_days: Optional[int] = None
    upcoming_outflows_30d_vnd: Optional[int] = None


class CfoInsightsResponse(BaseModel):
    headline: str
    overall_health_score: int  # 0 - 100
    insights: List[CfoInsightItem] = Field(default_factory=list)


# 3. Negotiation Roleplay Simulator
class RoleplayPersona(BaseModel):
    persona_id: str
    name: str
    company_title: str
    avatar_style: str  # "tough_boss" | "cooperative_partner" | "shrewd_agent"
    difficulty: Literal["EASY", "MEDIUM", "HARD"]
    personality_prompt: str


class RoleplayTurnRequest(BaseModel):
    persona_id: str = "tough_boss"
    quote_id: Optional[str] = None
    user_offer: str
    target_terms: Dict[str, Any] = Field(default_factory=dict)  # e.g. {"target_discount_pct": 5, "target_defer_days": 20}
    conversation_history: List[Dict[str, str]] = Field(default_factory=list)  # [{"role": "user"|"supplier", "content": "..."}]


class RoleplayCritique(BaseModel):
    tactical_score: int  # 1 - 100
    leverage_detected: List[str] = Field(default_factory=list)
    vulnerabilities: List[str] = Field(default_factory=list)
    coaching_tip: str
    suggested_counter_offer: str


class RoleplayTurnResponse(BaseModel):
    supplier_reply: str
    concession_offered: Optional[str] = None  # None if refused, else e.g. "Đồng ý lùi 10 ngày nếu cọc 40%"
    deal_accepted: bool = False
    critique: RoleplayCritique


