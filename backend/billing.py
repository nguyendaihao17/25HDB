"""Public pricing catalog for the pricing page."""

from typing import List, Literal, Optional

from pydantic import BaseModel


class BillingPlan(BaseModel):
    id: Literal["free", "pro_monthly", "pro_quarterly", "enterprise"]
    name: str
    price_amount: Optional[int]
    currency: Literal["VND"]
    billing_interval: Optional[Literal["month", "quarter"]]
    status: Literal["pilot", "proposed", "custom"]
    description: str
    features: List[str]


class BillingCatalogResponse(BaseModel):
    billing_model: Literal["subscription"] = "subscription"
    plans: List[BillingPlan]


def get_public_billing_catalog() -> BillingCatalogResponse:
    core_features = [
        "Phân tích thị trường và sàng lọc ngách hàng",
        "Trích xuất báo giá từ văn bản hoặc hình ảnh, có xác nhận trước khi dùng",
        "So sánh 2–5 báo giá và mô phỏng phương án nhập hàng",
        "Thẩm định dòng tiền, what-if và tối ưu phương án bằng MORPHOS",
        "Theo dõi runway, kịch bản cú sốc, CCC và biên lợi nhuận",
        "AI hỗ trợ giải thích kết quả và gợi ý bước tiếp theo",
    ]

    return BillingCatalogResponse(
        plans=[
            BillingPlan(
                id="free",
                name="Gói Free",
                price_amount=0,
                currency="VND",
                billing_interval=None,
                status="pilot",
                description="Bắt đầu thẩm định quyết định nhập hàng bằng bộ công cụ cốt lõi.",
                features=[
                    "Phân tích thị trường và sàng lọc ngách hàng",
                    "Đọc, xác nhận và so sánh báo giá nhà cung cấp",
                    "Thẩm định dòng tiền cho SKU bằng MORPHOS",
                    "Theo dõi runway và các kịch bản dòng tiền",
                ],
            ),
            BillingPlan(
                id="pro_monthly",
                name="Gói Pro Monthly",
                price_amount=199_000,
                currency="VND",
                billing_interval="month",
                status="proposed",
                description="Phương án thuê bao theo tháng cho người bán cần thẩm định thường xuyên.",
                features=core_features,
            ),
            BillingPlan(
                id="pro_quarterly",
                name="Gói Pro 3 tháng",
                price_amount=449_000,
                currency="VND",
                billing_interval="quarter",
                status="proposed",
                description="Phương án 3 tháng với mức giá đề xuất thấp hơn thanh toán theo tháng.",
                features=["Bao gồm bộ công cụ hiện có trong Gói Pro Monthly.", *core_features],
            ),
            BillingPlan(
                id="enterprise",
                name="Gói Enterprise",
                price_amount=None,
                currency="VND",
                billing_interval=None,
                status="custom",
                description=(
                    "Phương án cho tổ chức cần thảo luận phạm vi sử dụng. Quyền lợi và cách triển khai "
                    "Enterprise hiện chưa được xác định."
                ),
                features=[],
            ),
        ]
    )
