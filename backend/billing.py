"""
backend/billing.py — Mô hình thương mại 3 lớp & Định mức Kinh tế Đơn vị (Unit Economics) cho VIETBIZ GENESIS.
Kết hợp:
1) Lớp phễu miễn phí tất định (0đ chi phí LLM biên) -> CAC thấp.
2) Thuê bao SaaS phân tầng + Hạn mức AI Credits theo gói -> Bảo vệ biên lợi nhuận gộp >= 75%.
3) Gói nạp AI Credits bổ sung (Top-up) & Enterprise SLA / API -> Mở rộng doanh thu theo GMV.
"""

from typing import Dict, List, Literal, Optional, Tuple
from pydantic import BaseModel, Field


PlanId = Literal["free", "pro_monthly", "pro_quarterly", "enterprise"]


class BillingCreditCostItem(BaseModel):
    action_type: str
    label: str
    credits_cost: int
    model_tier: str
    estimated_api_cost_vnd: int
    value_note: str


class BillingTopupPack(BaseModel):
    pack_id: str
    name: str
    credits: int
    price_amount: int
    currency: Literal["VND"] = "VND"
    unit_price_vnd: int
    badge: Optional[str] = None
    description: str


class BillingUnitEconomics(BaseModel):
    gross_margin_target_pct: int
    free_tier_deterministic_cost_vnd: int
    avg_active_user_api_cost_vnd: int
    blended_arpu_vnd: int
    customer_roi_multiple_note: str
    cost_guardrail_mechanism: str


class BillingPlan(BaseModel):
    id: PlanId
    name: str
    price_amount: Optional[int]
    currency: Literal["VND"]
    billing_interval: Optional[Literal["month", "quarter"]]
    status: Literal["pilot", "proposed", "custom"]
    description: str
    features: List[str]
    monthly_credits: int = 25
    max_workspaces: int = 1
    max_seats: int = 1
    model_tier_access: str = "VietBiz G1"
    estimated_ai_cost_vnd: int = 4000
    target_gross_margin_pct: int = 80
    recommended_audience: str = "Người bán mới"
    highlight_badge: Optional[str] = None
    max_scenarios_per_month: int = 2
    auto_project_365: bool = False
    supplier_comparison: bool = False
    actual_tracking: bool = False
    multimodal_ocr: bool = False


class BillingCatalogResponse(BaseModel):
    billing_model: Literal["subscription"] = "subscription"
    plans: List[BillingPlan]
    credit_costs: List[BillingCreditCostItem] = Field(default_factory=list)
    topup_packs: List[BillingTopupPack] = Field(default_factory=list)
    unit_economics: Optional[BillingUnitEconomics] = None


class WorkspaceUsageBreakdownItem(BaseModel):
    action_type: str
    label: str
    calls: int
    credits_spent: int
    estimated_vnd_cost: int


class WorkspaceBillingUsageResponse(BaseModel):
    workspace_id: str
    plan_id: PlanId
    plan_name: str
    billing_period_ym: str
    monthly_credits_limit: int
    bonus_credits: int
    total_credits_available: int
    credits_used_this_month: int
    credits_remaining: int
    usage_pct: float
    quota_enforced: bool
    estimated_api_cost_vnd: int
    max_workspaces: int
    max_seats: int
    model_tier_access: str
    breakdown: List[WorkspaceUsageBreakdownItem] = Field(default_factory=list)
    updated_at: Optional[str] = None
    max_scenarios_per_month: int = 2
    auto_project_365: bool = False
    supplier_comparison: bool = False
    actual_tracking: bool = False
    multimodal_ocr: bool = False


class SelectPlanRequest(BaseModel):
    plan_id: PlanId


class TopupCreditsRequest(BaseModel):
    pack_id: Literal["PACK_200", "PACK_500"]


class EnterpriseLeadRequest(BaseModel):
    company_name: str = Field(..., min_length=2, max_length=120)
    contact_note: str = Field(..., min_length=4, max_length=600)
    team_size: str = Field(default="5-20 nhân sự", max_length=60)
    monthly_gmv_tier: str = Field(default="500 triệu – 2 tỷ/tháng", max_length=80)


class EnterpriseLeadResponse(BaseModel):
    lead_id: str
    workspace_id: str
    company_name: str
    team_size: str
    monthly_gmv_tier: str
    status: Literal["received"] = "received"
    message: str
    created_at: str


CREDIT_COSTS_CATALOG: List[BillingCreditCostItem] = [
    BillingCreditCostItem(
        action_type="chat_quick",
        label="Trợ lý AI Hỏi-Đáp Ngữ Cảnh (G1)",
        credits_cost=1,
        model_tier="VietBiz G1",
        estimated_api_cost_vnd=140,
        value_note="Hỏi nhanh chiến thuật, phí sàn & gợi ý bước kế tiếp",
    ),
    BillingCreditCostItem(
        action_type="ai_brief",
        label="AI Brief Thị Trường / Radar Sinh Tồn",
        credits_cost=2,
        model_tier="VietBiz G2.1",
        estimated_api_cost_vnd=320,
        value_note="Tổng hợp định lượng + khuyến nghị P10/P50/P90 & đòn bẩy tiền mặt",
    ),
    BillingCreditCostItem(
        action_type="copilot_multistep",
        label="Copilot Đa Bước + Search Grounding (G3)",
        credits_cost=3,
        model_tier="VietBiz G3 Pro",
        estimated_api_cost_vnd=580,
        value_note="Tự động gọi 2-3 tool tài chính + tra cứu giá thị trường live",
    ),
    BillingCreditCostItem(
        action_type="quote_ocr_media",
        label="OCR Đa Ảnh / PDF Báo Giá 1688 (Multimodal)",
        credits_cost=4,
        model_tier="VietBiz G2.1 / Vision",
        estimated_api_cost_vnd=690,
        value_note="Bóc tách Incoterms, ngoại tệ CNY/USD, MOQ bậc thang & rủi ro pháp lý",
    ),
]

CREDIT_COST_MAP: Dict[str, Tuple[int, int, str]] = {
    item.action_type: (item.credits_cost, item.estimated_api_cost_vnd, item.label)
    for item in CREDIT_COSTS_CATALOG
}

TOPUP_PACKS_CATALOG: List[BillingTopupPack] = [
    BillingTopupPack(
        pack_id="PACK_200",
        name="Gói Nạp Tăng Tốc 200 Credits",
        credits=200,
        price_amount=50000,
        currency="VND",
        unit_price_vnd=250,
        badge="Phổ biến mùa sale",
        description="Bổ sung ngay 200 AI Credits cho chiến dịch Mega Sale 11.11 / 12.12 (không hết hạn trong chu kỳ).",
    ),
    BillingTopupPack(
        pack_id="PACK_500",
        name="Gói Nạp Quy Mô 500 Credits",
        credits=500,
        price_amount=119000,
        currency="VND",
        unit_price_vnd=238,
        badge="Tiết kiệm 5%",
        description="Phù hợp đội vận hành đa shop OCR hàng trăm báo giá xưởng & chạy Copilot hàng ngày.",
    ),
]

TOPUP_PACK_MAP: Dict[str, BillingTopupPack] = {
    p.pack_id: p for p in TOPUP_PACKS_CATALOG
}

PLAN_QUOTA_DEFAULTS: Dict[str, Dict[str, int | str]] = {
    "free": {
        "name": "Khởi nghiệp (Free Forever)",
        "monthly_credits": 25,
        "max_workspaces": 1,
        "max_seats": 1,
        "model_tier_access": "VietBiz G1",
        "estimated_ai_cost_vnd": 4000,
        "target_gross_margin_pct": 0,
        "max_scenarios_per_month": 2,
        "auto_project_365": False,
        "supplier_comparison": False,
        "actual_tracking": False,
        "multimodal_ocr": False,
    },
    "pro_monthly": {
        "name": "Pro Shop (Tháng)",
        "monthly_credits": 200,
        "max_workspaces": 2,
        "max_seats": 2,
        "model_tier_access": "VietBiz G1 + G2.1",
        "estimated_ai_cost_vnd": 34000,
        "target_gross_margin_pct": 83,
        "max_scenarios_per_month": 999,
        "auto_project_365": True,
        "supplier_comparison": True,
        "actual_tracking": True,
        "multimodal_ocr": True,
    },
    "pro_quarterly": {
        "name": "Scale Seller Pro (3 tháng)",
        "monthly_credits": 600,
        "max_workspaces": 5,
        "max_seats": 5,
        "model_tier_access": "VietBiz G3 Pro",
        "estimated_ai_cost_vnd": 96000,
        "target_gross_margin_pct": 78,
        "max_scenarios_per_month": 999,
        "auto_project_365": True,
        "supplier_comparison": True,
        "actual_tracking": True,
        "multimodal_ocr": True,
    },
    "enterprise": {
        "name": "Doanh nghiệp & Chuỗi TMĐT",
        "monthly_credits": 2500,
        "max_workspaces": 25,
        "max_seats": 25,
        "model_tier_access": "VietBiz G3 Ultra (Dedicated)",
        "estimated_ai_cost_vnd": 380000,
        "target_gross_margin_pct": 81,
        "max_scenarios_per_month": 999,
        "auto_project_365": True,
        "supplier_comparison": True,
        "actual_tracking": True,
        "multimodal_ocr": True,
    },
}


def get_action_credit_spec(action_type: str) -> Tuple[int, int, str]:
    """Trả về (credits_cost, estimated_api_cost_vnd, label) theo action_type."""
    return CREDIT_COST_MAP.get(action_type, (1, 140, action_type))


def get_public_billing_catalog() -> BillingCatalogResponse:
    """
    Trả về bảng gói thương mại đầy đủ cùng định mức AI Credits & Kinh tế Đơn vị.
    """
    plans = [
        BillingPlan(
            id="free",
            name="Khởi nghiệp (Free Forever)",
            price_amount=0,
            currency="VND",
            billing_interval=None,
            status="pilot",
            monthly_credits=25,
            max_workspaces=1,
            max_seats=1,
            model_tier_access="VietBiz G1",
            estimated_ai_cost_vnd=4000,
            target_gross_margin_pct=0,
            recommended_audience="Chủ shop mới & Cá nhân test mô hình",
            highlight_badge="0đ chi phí phễu",
            max_scenarios_per_month=2,
            multimodal_ocr=False,
            supplier_comparison=False,
            actual_tracking=False,
            auto_project_365=False,
            description=(
                "Toàn bộ công cụ tính toán tất định (MORPHOS, Radar Sinh tồn, CCC, True Margin, Market CSV) "
                "miễn phí vĩnh viễn + 25 AI Credits/tháng để trải nghiệm trợ lý G1."
            ),
            features=[
                "100% Engine tất định miễn phí (MORPHOS, Radar, CCC, True Margin)",
                "25 AI Credits / tháng (tối đa ~25 lượt hỏi đáp VietBiz G1)",
                "1 Workspace dữ liệu độc lập, nhập/xuất CSV cơ bản",
                "Kho tri thức TMĐT & Bối cảnh doanh nghiệp tiêu chuẩn",
            ],
        ),
        BillingPlan(
            id="pro_monthly",
            name="Pro Shop (Tháng)",
            price_amount=499000,
            currency="VND",
            billing_interval="month",
            status="proposed",
            monthly_credits=200,
            max_workspaces=2,
            max_seats=2,
            model_tier_access="VietBiz G1 + G2.1",
            estimated_ai_cost_vnd=34000,
            target_gross_margin_pct=83,
            recommended_audience="Hộ kinh doanh & Shop 100–500tr/tháng",
            highlight_badge="Hoàn vốn sau 1 lô nhập",
            max_scenarios_per_month=999,
            multimodal_ocr=True,
            supplier_comparison=True,
            actual_tracking=True,
            auto_project_365=True,
            description=(
                "Mở khóa OCR đa ảnh/PDF báo giá 1688, Auto-Project dòng tiền 365 ngày và 200 AI Credits/tháng "
                "chạy mô hình phân tích VietBiz G2.1."
            ),
            features=[
                "200 AI Credits / tháng (dùng VietBiz G1 & G2.1 chuyên sâu)",
                "OCR đa ảnh / PDF báo giá 1688 (tách CNY/USD, Incoterms, MOQ)",
                "Tạo dự án Auto-Project 365 ngày & Roleplay đàm phán True Margin",
                "2 Workspaces & 2 thành viên + Mua thêm gói nạp Credits linh hoạt",
            ],
        ),
        BillingPlan(
            id="pro_quarterly",
            name="Scale Seller Pro (3 tháng)",
            price_amount=449000,
            currency="VND",
            billing_interval="quarter",
            status="proposed",
            monthly_credits=600,
            max_workspaces=5,
            max_seats=5,
            model_tier_access="VietBiz G3 Pro",
            estimated_ai_cost_vnd=96000,
            target_gross_margin_pct=78,
            recommended_audience="Shop tăng trưởng & Nhóm vận hành đa sàn",
            highlight_badge="Tiết kiệm 25% • Tối ưu",
            max_scenarios_per_month=999,
            multimodal_ocr=True,
            supplier_comparison=True,
            actual_tracking=True,
            auto_project_365=True,
            description=(
                "Gói chuẩn cho đội ngũ scale: mở khóa VietBiz G3 Pro Multi-step Copilot, tra cứu thị trường live "
                "Search Grounding và mô phỏng đa cú sốc (Compound Shocks)."
            ),
            features=[
                "600 AI Credits / tháng (1.800 Credits/quý • G3 Pro ưu tiên)",
                "Copilot Đa Bước tự điều hướng & Google Search Grounding live",
                "Ma trận Đa Cú Sốc Kết Hợp & Bộ chỉ số định lượng thị trường P10–P90",
                "5 Workspaces & 5 ghế phân quyền RBAC + Ưu tiên trích xuất chứng từ",
            ],
        ),
        BillingPlan(
            id="enterprise",
            name="Doanh nghiệp & Chuỗi TMĐT",
            price_amount=None,
            currency="VND",
            billing_interval=None,
            status="custom",
            monthly_credits=2500,
            max_workspaces=25,
            max_seats=25,
            model_tier_access="VietBiz G3 Ultra (Dedicated)",
            estimated_ai_cost_vnd=380000,
            target_gross_margin_pct=81,
            recommended_audience="SME > 2 tỷ/tháng, Chuỗi bán lẻ & Nhãn hàng",
            highlight_badge="SLA 99.9% & Private RAG",
            max_scenarios_per_month=999,
            multimodal_ocr=True,
            supplier_comparison=True,
            actual_tracking=True,
            auto_project_365=True,
            description=(
                "Triển khai riêng cho doanh nghiệp/chuỗi cửa hàng (từ 1.990.000đ/tháng theo SLA): kết nối API ERP/POS, "
                "Kho tri thức nội bộ bảo mật và cố vấn triển khai."
            ),
            features=[
                "2.500+ AI Credits / tháng trên VietBiz G3 Ultra Dedicated Pool",
                "Tới 25 Workspaces & 25+ tài khoản RBAC theo phòng ban (Tài chính/Mua hàng)",
                "Kho tri thức Private RAG riêng tư + Webhook / API đồng bộ ERP, POS & Ngân hàng",
                "Hợp đồng SLA 99.9%, Audit Log xuất kiểm toán & Đào tạo đội ngũ trực tiếp",
            ],
        ),
    ]

    unit_economics = BillingUnitEconomics(
        gross_margin_target_pct=78,
        free_tier_deterministic_cost_vnd=0,
        avg_active_user_api_cost_vnd=34000,
        blended_arpu_vnd=499000,
        customer_roi_multiple_note=(
            "Tránh sai sót 1 lô nhập MOQ 30–50 triệu giúp chủ shop tiết kiệm tối thiểu 3–10 triệu đ/lô "
            "(ROI gấp 6x–20x chi phí gói Pro Shop 499.000đ/tháng)."
        ),
        cost_guardrail_mechanism=(
            "100% engine tính toán dòng tiền & Radar chạy tất định trên CPU (0đ token); "
            "Gemini chỉ kích hoạt qua AI Credits có định mức cứng theo hành động (1–4 Credits), "
            "đảm bảo không bao giờ lỗ vốn API kể cả với heavy users."
        ),
    )

    return BillingCatalogResponse(
        billing_model="subscription",
        plans=plans,
        credit_costs=CREDIT_COSTS_CATALOG,
        topup_packs=TOPUP_PACKS_CATALOG,
        unit_economics=unit_economics,
    )
