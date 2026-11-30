"""
backend/engines/survival_levers.py — Bộ tính toán và xếp hạng các đòn bẩy sinh tồn (Survival Levers).
Giúp doanh nghiệp trả lời câu hỏi: "Làm gì để sống thêm?"
Đo lường chính xác số ngày sống thêm (delta_days_survived) thông qua động cơ Runway.
Toàn bộ số liệu là số nguyên VND (int).
"""

import copy
from typing import Dict, Any, List, Tuple
from backend.ai.schemas import (
    RunwayComputeRequest,
    SurvivalLever,
    SurvivalLeversResponse,
)
from backend.engines.runway_engine import compute_runway

_NON_CUTTABLE_CATEGORIES = {"loan", "tax", "debt", "bhxh"}
_ADS_KEYWORDS = ("ads", "quảng cáo", "marketing", "traffic")


def _is_cuttable_fixed_cost(fc: Dict[str, Any]) -> bool:
    if fc.get("can_cut") is False:
        return False
    cat = str(fc.get("cost_category", "")).strip().lower()
    if cat in _NON_CUTTABLE_CATEGORIES:
        return False
    return True


def _is_ads_fixed_cost(fc: Dict[str, Any]) -> bool:
    cat = str(fc.get("cost_category", "")).strip().lower()
    if cat in {"ads", "marketing"}:
        return True
    label = str(fc.get("label", "")).lower()
    return any(kw in label for kw in _ADS_KEYWORDS)


def _count_occurrences_in_window(day: int, recurs_monthly: bool, simulation_days: int) -> int:
    if day > simulation_days or day < 0:
        return 0
    if not recurs_monthly:
        return 1
    return 1 + max(0, (simulation_days - day) // 30)


def _apply_single_lever_with_savings(
    base_input: RunwayComputeRequest,
    lever_id: str,
) -> Tuple[RunwayComputeRequest, int]:
    """Áp dụng 1 đòn bẩy sinh tồn cụ thể và trả về (RunwayComputeRequest mới, cash_freed_vnd)."""
    out = copy.deepcopy(base_input)
    lid = (lever_id or "").strip().upper()
    simulation_days = min(max(int(out.simulation_days), 30), 730)
    cash_freed = 0

    if lid == "LEVER_DEFER_NCC":
        for po in out.purchase_outflows:
            orig_day = int(po.get("day", 1))
            po["day"] = min(730, max(1, orig_day + 20))
            if orig_day <= simulation_days:
                cash_freed += max(0, int(po.get("amount_vnd", 0)))

    elif lid == "LEVER_SPLIT_BATCH" and out.purchase_outflows:
        new_pos: List[Dict[str, Any]] = []
        for po in out.purchase_outflows:
            amt = max(0, int(po.get("amount_vnd", 0)))
            half = amt // 2
            remainder = amt - half
            recurs = bool(po.get("recurs_monthly", False))
            base_day = min(730, max(1, int(po.get("day", 1))))
            if half > 0:
                new_pos.append({
                    **po,
                    "day": base_day,
                    "amount_vnd": half,
                    "label": f"{po.get('label', '')} (Đợt 1)",
                    **({"recurs_monthly": True} if recurs else {}),
                })
                new_pos.append({
                    **po,
                    "day": min(730, base_day + 30),
                    "amount_vnd": remainder,
                    "label": f"{po.get('label', '')} (Đợt 2)",
                    **({"recurs_monthly": True} if recurs else {}),
                })
                if base_day <= simulation_days:
                    cash_freed += remainder
        if new_pos:
            out.purchase_outflows = new_pos

    elif lid == "LEVER_CUT_FIXED":
        for fc in out.fixed_costs:
            if not _is_cuttable_fixed_cost(fc):
                continue
            amt = max(0, int(fc.get("amount_vnd", 0)))
            reduction = int(amt * 0.25)
            fc["amount_vnd"] = max(0, amt - reduction)
            occ = _count_occurrences_in_window(
                int(fc.get("day", 1)),
                bool(fc.get("recurs_monthly", False)),
                simulation_days,
            )
            cash_freed += reduction * occ

    elif lid == "LEVER_FLASH_SALE":
        # Xả hàng tồn kho chậm để tạo dòng thu mới sau chiết khấu 10% thay vì cắt 5% tiền sàn đã bán
        po_pool = sum(max(0, int(po.get("amount_vnd", 0))) for po in out.purchase_outflows)
        inflow_pool = sum(max(0, int(inf.get("amount_vnd", 0))) for inf in out.settlement_inflows)
        base_pool = po_pool if po_pool > 0 else inflow_pool
        if base_pool > 0:
            flash_cash = min(base_pool, max(1_000_000, int(round(base_pool * 0.15 * 0.90))))
            tranche1 = int(round(flash_cash * 0.60))
            tranche2 = flash_cash - tranche1
            d1 = min(simulation_days, 7)
            d2 = min(simulation_days, 14)
            out.settlement_inflows.append({
                "day": d1,
                "amount_vnd": tranche1,
                "label": "Xả tồn kho Flash Sale đợt 1 (sau chiết khấu 10%)",
                "recurs_monthly": False,
            })
            if tranche2 > 0:
                out.settlement_inflows.append({
                    "day": d2,
                    "amount_vnd": tranche2,
                    "label": "Xả tồn kho Flash Sale đợt 2 (sau chiết khấu 10%)",
                    "recurs_monthly": False,
                })
            cash_freed += flash_cash

    elif lid == "LEVER_CUT_LOSS_ADS":
        # Thu hồi 50% ví Ads trả trước + cắt 40% ngân sách Ads lỗ (hoặc 10% chi phí vận hành cắt được)
        if hasattr(out, "prepaid_ads_wallet_vnd"):
            wallet = max(0, int(getattr(out, "prepaid_ads_wallet_vnd", 0) or 0))
            if wallet > 0:
                freed_wallet = wallet // 2
                out.prepaid_ads_wallet_vnd = wallet - freed_wallet
                cash_freed += freed_wallet

        ads_items = [fc for fc in out.fixed_costs if _is_cuttable_fixed_cost(fc) and _is_ads_fixed_cost(fc)]
        if ads_items:
            for fc in ads_items:
                amt = max(0, int(fc.get("amount_vnd", 0)))
                cut = int(amt * 0.40)
                fc["amount_vnd"] = max(0, amt - cut)
                occ = _count_occurrences_in_window(
                    int(fc.get("day", 1)),
                    bool(fc.get("recurs_monthly", False)),
                    simulation_days,
                )
                cash_freed += cut * occ
        elif cash_freed == 0:
            for fc in out.fixed_costs:
                if not _is_cuttable_fixed_cost(fc):
                    continue
                amt = max(0, int(fc.get("amount_vnd", 0)))
                cut = int(amt * 0.10)
                fc["amount_vnd"] = max(0, amt - cut)
                occ = _count_occurrences_in_window(
                    int(fc.get("day", 1)),
                    bool(fc.get("recurs_monthly", False)),
                    simulation_days,
                )
                cash_freed += cut * occ

    elif lid == "LEVER_WORKING_CAPITAL_CREDIT":
        # Kích hoạt vốn lưu động / thấu chi ngắn hạn bắc cầu điểm trũng tiền mặt
        outflow_ref = sum(max(0, int(po.get("amount_vnd", 0))) for po in out.purchase_outflows)
        if outflow_ref <= 0:
            outflow_ref = sum(max(0, int(fc.get("amount_vnd", 0))) for fc in out.fixed_costs)
        credit_amount = min(50_000_000, max(10_000_000, outflow_ref // 2)) if outflow_ref > 0 else 0
        if credit_amount > 0:
            out.settlement_inflows.append({
                "day": 3,
                "amount_vnd": credit_amount,
                "label": "Giải ngân hạn mức vốn lưu động ngắn hạn",
                "recurs_monthly": False,
            })
            # Trả gốc + lãi (~1.2%/tháng) vào ngày 60 và 90
            repay1 = (credit_amount // 2) + int(round(credit_amount * 0.012))
            repay2 = (credit_amount - (credit_amount // 2)) + int(round((credit_amount // 2) * 0.012))
            out.purchase_outflows.append({
                "day": min(730, 63),
                "amount_vnd": repay1,
                "label": "Hoàn trả vốn lưu động kỳ 1 (gốc + lãi 1.2%/tháng)",
                "recurs_monthly": False,
                "cost_category": "loan",
            })
            out.purchase_outflows.append({
                "day": min(730, 93),
                "amount_vnd": repay2,
                "label": "Hoàn trả vốn lưu động kỳ 2 (gốc + lãi 1.2%/tháng)",
                "recurs_monthly": False,
                "cost_category": "loan",
            })
            cash_freed += credit_amount

    elif lid == "LEVER_COMBO_SURVIVAL":
        curr = out
        for sub_id in ("LEVER_SPLIT_BATCH", "LEVER_CUT_FIXED", "LEVER_FLASH_SALE"):
            curr, sub_freed = _apply_single_lever_with_savings(curr, sub_id)
            cash_freed += sub_freed
        out = curr

    return out, cash_freed


def evaluate_survival_levers(base_input: RunwayComputeRequest) -> SurvivalLeversResponse:
    """Tạo và lượng hóa các đòn bẩy tài chính để kéo dài ngày sống sót."""
    base_res = compute_runway(base_input)
    base_runway = base_res.runway_days

    levers: List[SurvivalLever] = []

    def _build_lever(
        lever_id: str,
        action_title: str,
        category: str,
        difficulty: str,
        action_steps: List[str],
        trade_off: str,
        is_combo: bool = False,
        combined_lever_ids: List[str] | None = None,
    ) -> SurvivalLever:
        lever_input, cash_freed = _apply_single_lever_with_savings(base_input, lever_id)
        res = compute_runway(lever_input)
        delta_days = max(0, res.runway_days - base_runway)
        return SurvivalLever(
            lever_id=lever_id,
            action_title=action_title,
            category=category,
            delta_days_survived=delta_days,
            difficulty=difficulty,
            cash_freed_vnd=cash_freed,
            action_steps=action_steps,
            trade_off=trade_off,
            is_combo=is_combo,
            combined_lever_ids=combined_lever_ids or [],
            monthly_snapshots=res.monthly_snapshots,
        )

    # 1. Đòn bẩy A: Đàm phán lùi hạn thanh toán NCC thêm 20 ngày
    if base_input.purchase_outflows:
        levers.append(_build_lever(
            lever_id="LEVER_DEFER_NCC",
            action_title="Đàm phán lùi thanh toán nhà cung cấp 20 ngày",
            category="PAYMENT_TERMS",
            difficulty="MEDIUM",
            action_steps=[
                "Đề xuất chia nhỏ đợt thanh toán thay vì trả 100% khi xuất xưởng.",
                "Sử dụng mẫu đàm phán DEFER_PAYMENT có sẵn trong hệ thống.",
                "Cam kết đặt đơn tiếp theo nếu NCC chấp nhận gia hạn thêm 20 ngày.",
            ],
            trade_off="Có thể phát sinh thêm 1-2% phụ phí công nợ hoặc mất chiết khấu thanh toán sớm.",
        ))

    # 2. Đòn bẩy B: Chia đôi lô hàng nhập
    if base_input.purchase_outflows:
        levers.append(_build_lever(
            lever_id="LEVER_SPLIT_BATCH",
            action_title="Chia đôi lô nhập thành 2 đợt giao",
            category="INVENTORY_SPLIT",
            difficulty="EASY",
            action_steps=[
                "Nhập 50% số lượng cần trước để duy trì bán hàng và kiểm tra sức mua.",
                "Chờ dòng tiền từ sàn đổ về rồi mới nhập tiếp 50% còn lại.",
                "Thương lượng giữ nguyên đơn giá theo MOQ cam kết cả năm.",
            ],
            trade_off="Tăng nhẹ chi phí logistics trên mỗi đơn vị do vận chuyển 2 lần.",
        ))

    # 3. Đòn bẩy C: Cắt giảm 25% định phí vận hành cắt được (bỏ qua khoản trả nợ vay/thuế)
    if any(_is_cuttable_fixed_cost(fc) for fc in base_input.fixed_costs):
        levers.append(_build_lever(
            lever_id="LEVER_CUT_FIXED",
            action_title="Cắt giảm 25% định phí vận hành (không chạm nợ vay & thuế)",
            category="COST_CUTTING",
            difficulty="MEDIUM",
            action_steps=[
                "Tạm dừng các công cụ phần mềm chưa khai thác hết tính năng.",
                "Tối ưu lại diện tích kho hoặc thuê kho bãi dùng chung theo m3.",
                "Giữ nguyên nghĩa vụ trả nợ vay & thuế, chỉ tinh gọn chi phí mặt bằng/dịch vụ.",
            ],
            trade_off="Có thể ảnh hưởng nhẹ đến tốc độ hỗ trợ khách hàng hoặc nghiên cứu sản phẩm mới.",
        ))

    # 4. Đòn bẩy D: Flash Sale xả hàng tồn tạo inflow mới sau chiết khấu 10%
    if base_input.purchase_outflows or base_input.settlement_inflows:
        levers.append(_build_lever(
            lever_id="LEVER_FLASH_SALE",
            action_title="Kích hoạt xả hàng tồn kho để thu hồi dòng tiền mới",
            category="PRICE_PROMOTION",
            difficulty="EASY",
            action_steps=[
                "Đẩy nhanh 15% tồn kho quay vòng chậm qua combo / Flash Sale (chiết khấu 10%).",
                "Đưa tiền thu được về ví sớm ở tuần 1–2 thay vì để đọng vốn trong kho.",
                "Ưu tiên xả các SKU sắp hết mùa hoặc đang chạm ngưỡng DIO cao.",
            ],
            trade_off="Biên lợi nhuận lô xả giảm 10%, đổi lại giải phóng tiền mặt tươi cứu thanh khoản.",
        ))

    # 5. Đòn bẩy mới: Cắt Ads lỗ & thu hồi ví Ads trả trước
    has_prepaid_ads = int(getattr(base_input, "prepaid_ads_wallet_vnd", 0) or 0) > 0
    if has_prepaid_ads or any(_is_cuttable_fixed_cost(fc) for fc in base_input.fixed_costs):
        levers.append(_build_lever(
            lever_id="LEVER_CUT_LOSS_ADS",
            action_title="Cắt chiến dịch Ads lỗ & tối ưu ví quảng cáo trả trước",
            category="COST_CUTTING",
            difficulty="EASY",
            action_steps=[
                "Tắt ngay các nhóm quảng cáo có ROAS thực tế thấp hơn ROAS hòa vốn trên True Margin.",
                "Giảm 50% tiền nạp trước vào ví Ads, chuyển sang chi trả theo ngày dựa trên tiền sàn về.",
                "Dồn ngân sách còn lại cho nhóm SKU STAR / CASH_COW có biên đóng góp cao.",
            ],
            trade_off="Lưu lượng truy cập trả phí giảm ngắn hạn, cần bù bằng KOC Affiliate chỉ trả hoa hồng khi ra đơn.",
        ))

    # 6. Đòn bẩy mới: Hạn mức vốn lưu động ngắn hạn bắc cầu điểm trũng
    if base_input.purchase_outflows or base_input.fixed_costs:
        levers.append(_build_lever(
            lever_id="LEVER_WORKING_CAPITAL_CREDIT",
            action_title="Kích hoạt vốn lưu động sàn / thấu chi ngắn hạn bắc cầu",
            category="WORKING_CAPITAL",
            difficulty="MEDIUM",
            action_steps=[
                "Chỉ giải ngân đúng phần thiếu hụt tại điểm trũng tiền mặt để tránh đứt hàng hoặc phạt cọc.",
                "Đối chiếu lãi suất (~1.2%/tháng) với chi phí cơ hội mất đơn hoặc chiết khấu NCC.",
                "Khóa lịch trả nợ tự động từ dòng tiền đối soát sau 60–90 ngày.",
            ],
            trade_off="Phát sinh chi phí lãi vay (~1.2%/tháng); chỉ nên dùng khi biên ròng SKU cao hơn lãi vay.",
        ))

    # 7. Tổ hợp Đa Đòn Bẩy
    active_combo_ids: List[str] = []
    if base_input.purchase_outflows:
        active_combo_ids.append("LEVER_SPLIT_BATCH")
    if any(_is_cuttable_fixed_cost(fc) for fc in base_input.fixed_costs):
        active_combo_ids.append("LEVER_CUT_FIXED")
    if base_input.purchase_outflows or base_input.settlement_inflows:
        active_combo_ids.append("LEVER_FLASH_SALE")

    if len(active_combo_ids) >= 2 and (
        (base_input.purchase_outflows and base_input.fixed_costs)
        or (base_input.purchase_outflows and base_input.settlement_inflows)
    ):
        levers.append(_build_lever(
            lever_id="LEVER_COMBO_SURVIVAL",
            action_title="Tổ hợp Đa đòn bẩy: Chia đôi lô nhập + Cắt 25% định phí + Xả tồn thu tiền",
            category="MULTI_LEVER_COMBO",
            difficulty="MEDIUM",
            action_steps=[
                "Bước 1 (Tức thời): Chia lô nhập thành 2 đợt cách nhau 30 ngày để giữ lại 50% tiền mặt tại ngày xuất hàng.",
                "Bước 2 (Tuần 1): Cắt giảm 25% định phí vận hành cắt được (giữ nguyên nợ vay và thuế).",
                "Bước 3 (Song song): Xả nhanh 15% tồn kho quay vòng chậm (chiết khấu 10%) để bơm thêm dòng tiền tuần 1–2.",
            ],
            trade_off="Đòi hỏi kỷ luật thực thi đồng thời cả 3 mũi: đàm phán xưởng, tinh gọn vận hành và xả tồn có chọn lọc.",
            is_combo=True,
            combined_lever_ids=active_combo_ids,
        ))

    # Sắp xếp đòn bẩy: Ngày sống thêm nhiều nhất lên trước
    levers.sort(key=lambda x: (x.delta_days_survived, x.cash_freed_vnd), reverse=True)

    if base_res.survived_full_period:
        brief = (
            f"Doanh nghiệp giữ vững an toàn thanh khoản trọn kỳ {base_runway} ngày "
            f"(số dư thấp nhất {base_res.min_balance_vnd:,} VND tại Ngày {base_res.min_balance_day}). "
            + (f"Kích hoạt '{levers[0].action_title}' có thể giải phóng thêm {levers[0].cash_freed_vnd:,} VND vốn lưu động dự phòng trước rủi ro sàn." if levers else "")
        )
    else:
        brief = (
            f"Cảnh báo thanh khoản: Runway hiện tại chỉ đạt {base_runway} ngày (chạm đáy {base_res.min_balance_vnd:,} VND vào Ngày {base_res.min_balance_day}). "
            f"Ưu tiên thực hiện '{levers[0].action_title if levers else 'N/A'}' "
            f"để kéo dài thêm {levers[0].delta_days_survived if levers else 0} ngày và giải phóng {levers[0].cash_freed_vnd if levers else 0:,} VND."
        )

    return SurvivalLeversResponse(
        base_runway_days=base_runway,
        levers=levers,
        ai_strategic_brief=brief,
    )


def apply_survival_lever(base_input: RunwayComputeRequest, lever_id: str) -> RunwayComputeRequest:
    """Áp dụng một đòn bẩy sinh tồn cụ thể vào kế hoạch dòng tiền để tái mô phỏng chính xác."""
    modified, _ = _apply_single_lever_with_savings(base_input, lever_id)
    return modified
