"""
backend/engines/survival_levers.py — Bộ tính toán và xếp hạng các đòn bẩy sinh tồn (Survival Levers).
Giúp doanh nghiệp trả lời câu hỏi: "Làm gì để sống thêm?"
Đo lường chính xác số ngày sống thêm (delta_days_survived) thông qua động cơ Runway.
Toàn bộ số liệu là số nguyên VND (int).
"""

import copy
from typing import List
from backend.ai.schemas import (
    RunwayComputeRequest,
    SurvivalLever,
    SurvivalLeversResponse,
)
from backend.engines.runway_engine import compute_runway


def evaluate_survival_levers(base_input: RunwayComputeRequest) -> SurvivalLeversResponse:
    """Tạo và lượng hóa các đòn bẩy tài chính để kéo dài ngày sống sót."""
    base_res = compute_runway(base_input)
    base_runway = base_res.runway_days

    levers: List[SurvivalLever] = []

    # 1. Đòn bẩy A: Đàm phán lùi hạn thanh toán NCC thêm 20 ngày
    if base_input.purchase_outflows:
        lever_input = copy.deepcopy(base_input)
        cash_freed = 0
        for po in lever_input.purchase_outflows:
            po["day"] = po.get("day", 1) + 20
            cash_freed += po.get("amount_vnd", 0)

        res = compute_runway(lever_input)
        delta_days = max(0, res.runway_days - base_runway)

        levers.append(SurvivalLever(
            lever_id="LEVER_DEFER_NCC",
            action_title="Đàm phán lùi thanh toán nhà cung cấp 20 ngày",
            category="PAYMENT_TERMS",
            delta_days_survived=delta_days,
            difficulty="MEDIUM",
            cash_freed_vnd=cash_freed,
            action_steps=[
                "Đề xuất chia nhỏ đợt thanh toán thay vì trả 100% khi xuất xưởng.",
                "Sử dụng mẫu đàm phán DEFER_PAYMENT có sẵn trong hệ thống.",
                "Cam kết đặt đơn tiếp theo nếu NCC chấp nhận gia hạn thêm 20 ngày.",
            ],
            trade_off="Có thể phát sinh thêm 1-2% phụ phí công nợ hoặc mất chiết khấu thanh toán sớm.",
        ))

    # 2. Đòn bẩy B: Chia đôi lô hàng nhập (Giảm 50% tiền mặt xuất đợt đầu)
    if base_input.purchase_outflows:
        lever_input = copy.deepcopy(base_input)
        new_pos = []
        cash_freed = 0
        for po in lever_input.purchase_outflows:
            half = po.get("amount_vnd", 0) // 2
            cash_freed += half
            new_pos.append({"day": po.get("day", 1), "amount_vnd": half, "label": f"{po.get('label', '')} (Đợt 1)"})
            new_pos.append({"day": po.get("day", 1) + 30, "amount_vnd": half, "label": f"{po.get('label', '')} (Đợt 2)"})
        lever_input.purchase_outflows = new_pos

        res = compute_runway(lever_input)
        delta_days = max(0, res.runway_days - base_runway)

        levers.append(SurvivalLever(
            lever_id="LEVER_SPLIT_BATCH",
            action_title="Chia đôi lô nhập thành 2 đợt giao",
            category="INVENTORY_SPLIT",
            delta_days_survived=delta_days,
            difficulty="EASY",
            cash_freed_vnd=cash_freed,
            action_steps=[
                "Nhập 50% số lượng cần trước để duy trì bán hàng và kiểm tra sức mua.",
                "Chờ dòng tiền từ sàn đổ về rồi mới nhập tiếp 50% còn lại.",
                "Thương lượng giữ nguyên đơn giá theo MOQ cam kết cả năm.",
            ],
            trade_off="Tăng nhẹ chi phí logistics trên mỗi đơn vị do vận chuyển 2 lần.",
        ))

    # 3. Đòn bẩy C: Cắt giảm 25% chi phí cố định (Mặt bằng, SaaS, dịch vụ)
    if base_input.fixed_costs:
        lever_input = copy.deepcopy(base_input)
        cash_freed = 0
        for fc in lever_input.fixed_costs:
            amt = fc.get("amount_vnd", 0)
            reduction = int(amt * 0.25)
            fc["amount_vnd"] = amt - reduction
            cash_freed += reduction * 3  # Ước tính 3 tháng

        res = compute_runway(lever_input)
        delta_days = max(0, res.runway_days - base_runway)

        levers.append(SurvivalLever(
            lever_id="LEVER_CUT_FIXED",
            action_title="Cắt giảm 25% định phí vận hành",
            category="COST_CUTTING",
            delta_days_survived=delta_days,
            difficulty="MEDIUM",
            cash_freed_vnd=cash_freed,
            action_steps=[
                "Tạm dừng các công cụ phần mềm chưa khai thác hết tính năng.",
                "Tối ưu lại diện tích kho hoặc thuê kho bãi dùng chung theo m3.",
                "Chuyển một số vị trí cố định sang hình thức khoán theo hiệu suất (freelance).",
            ],
            trade_off="Có thể ảnh hưởng nhẹ đến tốc độ hỗ trợ khách hàng hoặc nghiên cứu sản phẩm mới.",
        ))

    # 4. Đòn bẩy D: Flash Sale thu tiền ngay (giảm giá 10% để thu tiền sớm 10 ngày)
    if base_input.settlement_inflows:
        lever_input = copy.deepcopy(base_input)
        cash_freed = 0
        for inf in lever_input.settlement_inflows:
            inf["day"] = max(1, inf.get("day", 1) - 7)  # Thu sớm 7 ngày
            inf["amount_vnd"] = int(inf.get("amount_vnd", 0) * 0.95)  # Giảm 5% giá bán
            cash_freed += inf["amount_vnd"]

        res = compute_runway(lever_input)
        delta_days = max(0, res.runway_days - base_runway)

        levers.append(SurvivalLever(
            lever_id="LEVER_FLASH_SALE",
            action_title="Kích hoạt xả hàng nhanh để thu hồi dòng tiền",
            category="PRICE_PROMOTION",
            delta_days_survived=delta_days,
            difficulty="EASY",
            cash_freed_vnd=cash_freed // 2,
            action_steps=[
                "Tạo combo bán chéo với các sản phẩm phụ kiện để đẩy nhanh lượng hàng.",
                "Rút tiền đối soát nhanh từ sàn (dịch vụ ứng tiền sàn nếu chi phí < 1.5%/tháng).",
                "Chỉ áp dụng với các SKU quay vòng chậm để giải phóng diện tích kho.",
            ],
            trade_off="Biên lợi nhuận gộp giảm 5%, nhưng tiền mặt về ngay để cứu tài khoản ngân hàng.",
        ))

    # Sắp xếp đòn bẩy: Ngày sống thêm nhiều nhất lên trước
    levers.sort(key=lambda x: x.delta_days_survived, reverse=True)

    brief = (
        f"Doanh nghiệp hiện có runway cơ sở là {base_runway} ngày. "
        f"Ưu tiên thực hiện đòn bẩy '{levers[0].action_title if levers else 'N/A'}' "
        f"giúp kéo dài thêm {levers[0].delta_days_survived if levers else 0} ngày sinh tồn."
    )

    return SurvivalLeversResponse(
        base_runway_days=base_runway,
        levers=levers,
        ai_strategic_brief=brief,
    )
