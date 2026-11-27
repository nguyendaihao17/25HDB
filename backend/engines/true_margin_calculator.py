"""
backend/engines/true_margin_calculator.py — Bộ tính biên lợi nhuận đóng góp thực tế (True Contribution Margin) theo từng SKU.
Bóc tách toàn bộ chi phí ngầm: Phí sàn, Phí hoàn hàng COD, Đóng gói và Chi phí quảng cáo trên mỗi đơn hàng.
Toàn bộ số tiền là VND nguyên (int).
"""

from typing import List
from backend.ai.schemas import (
    SkuMarginInput,
    SkuMarginResult,
    TrueMarginResponse,
)


def calculate_sku_true_margin(item: SkuMarginInput) -> SkuMarginResult:
    """Tính toán biên lợi nhuận bóc tách chi tiết cho 1 SKU."""
    price = item.selling_price_vnd
    cogs = item.cogs_vnd

    # 1. Phí sàn (Platform fees: Cố định + Dịch vụ + Freeship Xtra/Voucher)
    platform_fee_vnd = int(price * (item.platform_fee_pct / 100.0))

    # 2. Chi phí hoàn hàng kỳ vọng trên mỗi đơn giao thành công hoặc thất bại
    return_penalty_per_order = int(
        item.return_cost_per_return_vnd * (item.return_rate_pct / 100.0)
    )

    # 3. Tổng chi phí biến đổi
    total_var_costs = (
        cogs
        + platform_fee_vnd
        + item.shipping_subsidy_vnd
        + item.packaging_vnd
        + item.ad_spend_per_order_vnd
        + return_penalty_per_order
    )

    # 4. Doanh thu thuần sau phí sàn
    net_revenue = price - platform_fee_vnd

    # 5. Lợi nhuận gộp danh nghĩa
    gross_margin = price - cogs
    gross_margin_pct = round((gross_margin / max(price, 1)) * 100.0, 1)

    # 6. Biên lợi nhuận đóng góp thực sự (Net Contribution Margin)
    net_contrib = price - total_var_costs
    net_contrib_pct = round((net_contrib / max(price, 1)) * 100.0, 1)

    # 7. Số lượng hòa vốn ước tính cho 10 triệu định phí
    fixed_overhead_sample = 10000000
    be_units = max(1, fixed_overhead_sample // max(net_contrib, 1)) if net_contrib > 0 else 99999

    # 8. Đánh giá trạng thái & khuyến nghị
    improvements = []
    if net_contrib_pct >= 25.0:
        status = "EXCELLENT"
        improvements.append("SKU chủ lực sinh lời cao: Đẩy mạnh ngân sách quảng cáo để tăng doanh số.")
    elif net_contrib_pct >= 12.0:
        status = "HEALTHY"
        improvements.append("SKU an toàn: Tối ưu thêm đóng gói hoặc thương lượng giảm 3-5% giá nhập để tăng biên.")
    elif net_contrib_pct > 0.0:
        status = "RISKY"
        improvements.append("CẢNH BÁO BIÊN MỎNG: Rất dễ lỗ nếu tỷ lệ hoàn hàng tăng hoặc sàn tăng phí.")
        improvements.append("Cần tăng giá bán thêm 5-10% hoặc cắt bớt chi phí quảng cáo trực tiếp.")
    else:
        status = "LOSS_MAKING"
        improvements.append("BÁN LỖ ẢO: Tưởng có lãi vì giá bán > giá nhập, nhưng sau phí sàn và chi phí hoàn thì bị âm tiền.")
        improvements.append("Cần ngưng chạy quảng cáo ngay lập tức và tái cấu trúc giá bán hoặc bỏ SKU này.")

    return SkuMarginResult(
        sku=item.sku,
        product_name=item.product_name,
        selling_price_vnd=price,
        net_revenue_vnd=net_revenue,
        total_variable_costs_vnd=total_var_costs,
        expected_return_cost_per_order_vnd=return_penalty_per_order,
        gross_margin_vnd=gross_margin,
        gross_margin_pct=gross_margin_pct,
        net_contribution_margin_vnd=net_contrib,
        net_contribution_margin_pct=net_contrib_pct,
        break_even_units=be_units,
        is_profitable=net_contrib > 0,
        status_label=status,
        improvement_levers=improvements,
    )


def compute_portfolio_margins(items: List[SkuMarginInput]) -> TrueMarginResponse:
    """Tính toán biên lợi nhuận cho toàn bộ danh mục sản phẩm."""
    if not items:
        # Dữ liệu mặc định mẫu để trải nghiệm
        sample_items = [
            SkuMarginInput(
                sku="SAMPLE-A",
                product_name="Bình giữ nhiệt Inox 316 (Mẫu)",
                selling_price_vnd=189000,
                cogs_vnd=75000,
                platform_fee_pct=13.5,
                shipping_subsidy_vnd=5000,
                return_rate_pct=4.0,
                packaging_vnd=3000,
                ad_spend_per_order_vnd=25000,
            ),
            SkuMarginInput(
                sku="SAMPLE-B",
                product_name="Cốc uống nước gốm sứ (Mẫu)",
                selling_price_vnd=69000,
                cogs_vnd=35000,
                platform_fee_pct=14.0,
                shipping_subsidy_vnd=2000,
                return_rate_pct=12.0,
                packaging_vnd=4000,
                ad_spend_per_order_vnd=15000,
            ),
        ]
        items = sample_items

    results = [calculate_sku_true_margin(it) for it in items]
    avg_pct = round(sum(r.net_contribution_margin_pct for r in results) / max(len(results), 1), 1)

    return TrueMarginResponse(
        sku_results=results,
        portfolio_avg_margin_pct=avg_pct,
    )
