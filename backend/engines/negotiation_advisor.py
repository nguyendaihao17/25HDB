"""
backend/engines/negotiation_advisor.py — Cố Vấn Đàm Phán 3 Chiến Thuật.
Tuân thủ nguyên tắc bất biến:
- 100% phép tính số tiền thực hiện trên số nguyên VND (int).
- Server tự tính lại MORPHOS + solver, không tin tưởng kết quả từ client.
- 3 chiến thuật: CASHFLOW_FIRST, DISCOUNT_TRADE, SPLIT_SHIPMENT.
- Chỉ đề xuất khi thực sự khả thi (feasible=True khi cải thiện dòng tiền hoặc trạng thái).
- Bảo vệ quyền riêng tư (Privacy): Gemini chỉ nhận các số dưới dạng placeholder; thư đầu ra có thể nêu mốc thiếu hụt MORPHOS để người dùng cân nhắc và duyệt.
- Kiểm tra tính toàn vẹn số học: Mọi số trong tin nhắn phải thuộc tập số cho phép.
"""

import re
import copy
from typing import Dict, List, Any, Optional, Set, Tuple
from backend.engines.morphos_engine_b import (
    MorphosInput,
    PriceTier,
    evaluate_morphos_plan,
    resolve_unit_price,
    STATUS_CONDITIONAL,
    STATUS_REJECTED,
    STATUS_DATA_INCOMPLETE,
)
from backend.engines.counterfactual_solver import compute_counterfactual_adjustments
from backend.ai.schemas import (
    NegotiationStrategyItem,
    NegotiationTacticVerification,
    NegotiationMessagesResponse,
)


def _extract_numbers_from_text(text: str) -> Set[int]:
    """Trích xuất tất cả các số nguyên từ chuỗi (bỏ dấu chấm, phẩy phân cách ngàn)."""
    clean_nums = set()
    # Tìm các chuỗi số
    matches = re.findall(r"\b\d[\d.,]*\b", text)
    for m in matches:
        cleaned = re.sub(r"[.,]", "", m)
        if cleaned.isdigit():
            clean_nums.add(int(cleaned))
    return clean_nums


def _mask_numeric_facts(text: str) -> Tuple[str, Dict[str, str]]:
    """Replace every numeric token before Gemini prose polishing."""
    facts: Dict[str, str] = {}
    next_index = 0

    def replace(match: re.Match[str]) -> str:
        nonlocal next_index
        label_num = next_index
        label = ""
        while True:
            label = chr(65 + (label_num % 26)) + label
            label_num = label_num // 26 - 1
            if label_num < 0:
                break
        token = f"<<FACT_{label}>>"
        facts[token] = match.group(0)
        next_index += 1
        return token

    return re.sub(r"\b\d[\d.,]*\b", replace, text), facts


def compute_split_shipment(
    plan: MorphosInput,
    split_day: int,
) -> Tuple[List[Tuple[int, int, str]], Dict[str, Any]]:
    """
    Chia đơn hàng làm 2 đợt giao & thanh toán:
    - Đợt 1: 50% số lượng giao và thanh toán tại Ngày 0.
    - Đợt 2: 50% số lượng còn lại giao và thanh toán tại split_day.
    """
    qty = plan.quantity or 0
    qty1 = qty // 2
    qty2 = qty - qty1
    unit_price = resolve_unit_price(qty, plan.base_unit_price_vnd, plan.price_tiers) or 0
    amt1 = qty1 * unit_price
    amt2 = qty2 * unit_price

    new_schedule = [
        (0, amt1, f"Đợt 1 (Lô 1: {qty1:,} {plan.unit})"),
        (split_day, amt2, f"Đợt 2 (Lô 2: {qty2:,} {plan.unit})"),
    ]
    meta = {
        "qty_batch1": qty1,
        "amt_batch1": amt1,
        "qty_batch2": qty2,
        "amt_batch2": amt2,
        "split_day": split_day,
    }
    return new_schedule, meta


def generate_negotiation_strategies(
    plan: MorphosInput,
    gateway: Optional[Any] = None,
) -> NegotiationMessagesResponse:
    """
    Sinh 3 chiến thuật đàm phán định lượng và kiểm chứng tính khả thi qua MORPHOS:
    1. CASHFLOW_FIRST: Giãn ngày thanh toán / Giảm tỷ lệ cọc.
    2. DISCOUNT_TRADE: Chiết khấu trả ngay đổi lấy thanh toán sớm.
    3. SPLIT_SHIPMENT: Chia 2 đợt giao nhận và thanh toán theo lô.
    """
    orig_res = evaluate_morphos_plan(plan)
    orig_status = orig_res.get("status")
    orig_timeline = orig_res.get("cashflow_timeline", [])
    orig_min_bal = min((s.get("balance_after_vnd", 0) for s in orig_timeline), default=(plan.initial_cash_vnd or 0))
    cf = compute_counterfactual_adjustments(plan, orig_res)

    sku = plan.sku or "SKU"
    product_name = plan.product_name or sku
    unit = plan.unit or "sản phẩm"
    qty = plan.quantity or 0
    unit_price = resolve_unit_price(qty, plan.base_unit_price_vnd, plan.price_tiers) or 0
    total_merchandise = qty * unit_price

    first_cash_gap = next((
        step for step in orig_timeline if step.get("is_deficit")
    ), None)
    cash_gap_note = None
    if first_cash_gap is not None:
        gap_day = int(first_cash_gap.get("day", 0))
        gap_balance = int(first_cash_gap.get("balance_after_vnd", 0))
        gap_amount = max(0, int(plan.min_reserve_vnd) - gap_balance)
        cash_gap_note = (
            f"Rà soát phương án ban đầu ghi nhận tại Ngày {gap_day}, sau khoản chi số dư mô phỏng là "
            f"{gap_balance:,} VND, thấp hơn mức dự phòng một khoản {gap_amount:,} VND."
        )

    strategies: List[NegotiationStrategyItem] = []

    # =========================================================================
    # CHIẾN THUẬT 1: CASHFLOW_FIRST (Ưu tiên thanh khoản)
    # =========================================================================
    old_batch2_day = 14
    if len(plan.payment_schedule) >= 2:
        old_batch2_day = int(plan.payment_schedule[1][0])

    base_candidate_day = cf.earliest_safe_batch2_day if cf.earliest_safe_batch2_day is not None else (old_batch2_day + 14)
    
    # Tìm ngày đề xuất sớm nhất thực sự khả thi theo quy tắc Chi trước Thu sau của MORPHOS
    proposed_batch2_day = base_candidate_day
    for cand_day in range(base_candidate_day, base_candidate_day + 15):
        test_plan = copy.deepcopy(plan)
        if len(test_plan.payment_schedule) >= 2:
            batch1 = test_plan.payment_schedule[0]
            batch2 = test_plan.payment_schedule[1]
            test_plan.payment_schedule = [
                batch1,
                (cand_day, batch2[1], f"Đợt 2 (Ngày {cand_day})"),
            ]
        elif len(test_plan.payment_schedule) == 1:
            amt0 = total_merchandise // 2
            amt1 = total_merchandise - amt0
            test_plan.payment_schedule = [
                (0, amt0, "Đợt 1 (Cọc 50%)"),
                (cand_day, amt1, f"Đợt 2 (Ngày {cand_day})"),
            ]
        res_test = evaluate_morphos_plan(test_plan)
        if res_test.get("status") != STATUS_REJECTED:
            proposed_batch2_day = cand_day
            break

    # Tạo lịch điều chỉnh chính thức
    plan_t1 = copy.deepcopy(plan)
    if len(plan_t1.payment_schedule) >= 2:
        batch1 = plan_t1.payment_schedule[0]
        batch2 = plan_t1.payment_schedule[1]
        plan_t1.payment_schedule = [
            batch1,
            (proposed_batch2_day, batch2[1], f"Đợt 2 (Đề xuất Ngày {proposed_batch2_day})"),
        ]
    elif len(plan_t1.payment_schedule) == 1:
        amt0 = total_merchandise // 2
        amt1 = total_merchandise - amt0
        plan_t1.payment_schedule = [
            (0, amt0, "Đợt 1 (Cọc 50%)"),
            (proposed_batch2_day, amt1, f"Đợt 2 (Thanh toán Ngày {proposed_batch2_day})"),
        ]

    res_t1 = evaluate_morphos_plan(plan_t1)
    min_bal_t1 = min((s.get("balance_after_vnd", 0) for s in res_t1.get("cashflow_timeline", [])), default=0)
    status_t1 = res_t1.get("status")

    feasible_t1 = (orig_status == STATUS_REJECTED and status_t1 != STATUS_REJECTED) or (min_bal_t1 > orig_min_bal)
    infeasible_reason_t1 = None if feasible_t1 else "Lùi ngày thanh toán không đủ bù đắp dòng tiền thâm hụt hiện tại."

    msg_t1 = (
        f"Kính gửi Quý Nhà cung cấp,\n\n"
        f"Liên quan đến đơn hàng {product_name} (mã SKU {sku}, số lượng {qty:,} {unit}), "
        f"để thuận lợi cho công tác nghiệm thu chất lượng và tối ưu hóa luân chuyển vốn, "
        f"chúng tôi kính đề xuất điều chỉnh lịch thanh toán Đợt 2 từ Ngày {old_batch2_day} sang Ngày {proposed_batch2_day}. "
        f"Các điều khoản về quy cách sản phẩm và đơn giá {unit_price:,} VND giữ nguyên như báo giá ban đầu.\n\n"
        f"Rất mong Quý đối tác xem xét hỗ trợ để hai bên tiến tới hợp tác lâu dài."
    )

    strategies.append(
        NegotiationStrategyItem(
            strategy_id="CASHFLOW_FIRST",
            title="Giãn Lịch Thanh Toán Đợt 2 (Bảo Vệ Thanh Khoản)",
            target_metric=f"Lùi lịch thanh toán sang Ngày {proposed_batch2_day}",
            message_body=msg_t1,
            params={
                "original_day": old_batch2_day,
                "proposed_day": proposed_batch2_day,
                "unit_price_vnd": unit_price,
                "quantity": qty,
            },
            verification=NegotiationTacticVerification(
                status_after=status_t1,
                min_balance_after_vnd=min_bal_t1,
            ),
            feasible=feasible_t1,
            infeasible_reason=infeasible_reason_t1,
        )
    )

    # =========================================================================
    # CHIẾN THUẬT 2: DISCOUNT_TRADE (Chiết khấu thương mại trả nhanh)
    # =========================================================================
    spot_target_price = plan.spot_total_price_vnd
    discount_pct = 5.0
    if spot_target_price is None or spot_target_price >= total_merchandise:
        discount_pct = 5.0
        spot_target_price = int(total_merchandise * 0.95)
    else:
        discount_pct = round(((total_merchandise - spot_target_price) / total_merchandise) * 100.0, 1)

    saving_vnd = total_merchandise - spot_target_price

    plan_t2 = copy.deepcopy(plan)
    plan_t2.payment_schedule = [(0, spot_target_price, "Thanh toán ngay 100%")]
    res_t2 = evaluate_morphos_plan(plan_t2)
    min_bal_t2 = min((s.get("balance_after_vnd", 0) for s in res_t2.get("cashflow_timeline", [])), default=0)
    status_t2 = res_t2.get("status")

    # Feasible nếu thanh toán ngay không bị REJECTED
    feasible_t2 = (status_t2 != STATUS_REJECTED) and (saving_vnd > 0)
    infeasible_reason_t2 = None if feasible_t2 else "Vốn tiền mặt sẵn có không đủ để thanh toán ngay 100% đơn hàng tại Ngày 0."

    msg_t2 = (
        f"Kính gửi Quý Nhà cung cấp,\n\n"
        f"Đối với đơn hàng {product_name} (mã SKU {sku}, số lượng {qty:,} {unit}), "
        f"sau khi cân đối chi phí tài chính, doanh nghiệp chúng tôi sẵn sàng thu xếp thanh toán sớm 100% đơn hàng ngay tại Ngày 0 "
        f"nếu Quý xưởng áp dụng mức giá chiết khấu thanh toán nhanh là {spot_target_price:,} VND "
        f"(mức chiết khấu {discount_pct}%, tiết kiệm {saving_vnd:,} VND so với trả chậm {total_merchandise:,} VND).\n\n"
        f"Phương án này giúp Quý xưởng thu hồi vốn lưu động tức thì và không chịu rủi ro công nợ."
    )

    strategies.append(
        NegotiationStrategyItem(
            strategy_id="DISCOUNT_TRADE",
            title="Đề Xuất Chiết Khấu Thanh Toán Nhanh",
            target_metric=f"Chiết khấu {discount_pct}% (Tiết kiệm {saving_vnd:,} VND)",
            message_body=msg_t2,
            params={
                "spot_total_price_vnd": spot_target_price,
                "discount_pct": discount_pct,
                "saving_vnd": saving_vnd,
                "original_total_vnd": total_merchandise,
            },
            verification=NegotiationTacticVerification(
                status_after=status_t2,
                min_balance_after_vnd=min_bal_t2,
            ),
            feasible=feasible_t2,
            infeasible_reason=infeasible_reason_t2,
        )
    )

    # =========================================================================
    # CHIẾN THUẬT 3: SPLIT_SHIPMENT (Chia đợt giao nhận theo lô)
    # =========================================================================
    split_ship_day = proposed_batch2_day
    split_sched, split_meta = compute_split_shipment(plan, split_ship_day)

    plan_t3 = copy.deepcopy(plan)
    plan_t3.payment_schedule = split_sched
    res_t3 = evaluate_morphos_plan(plan_t3)
    min_bal_t3 = min((s.get("balance_after_vnd", 0) for s in res_t3.get("cashflow_timeline", [])), default=0)
    status_t3 = res_t3.get("status")

    feasible_t3 = (orig_status == STATUS_REJECTED and status_t3 != STATUS_REJECTED) or (min_bal_t3 > orig_min_bal)
    infeasible_reason_t3 = None if feasible_t3 else "Chia lô giao hàng chưa đủ hóa giải điểm thâm hụt tiền mặt."

    msg_t3 = (
        f"Kính gửi Quý Nhà cung cấp,\n\n"
        f"Nhằm tối ưu hóa sức chứa kho bãi và tiến độ luân chuyển cho mã SKU {sku}, "
        f"chúng tôi đề xuất chia nhỏ đơn hàng tổng {qty:,} {unit} thành 2 đợt giao nhận và thanh toán:\n"
        f"- Đợt 1: Giao {split_meta['qty_batch1']:,} {unit} tại Ngày 0, thanh toán tương ứng {split_meta['amt_batch1']:,} VND.\n"
        f"- Đợt 2: Giao {split_meta['qty_batch2']:,} {unit} tại Ngày {split_ship_day}, thanh toán {split_meta['amt_batch2']:,} VND.\n\n"
        f"Phương án này giúp xưởng chủ động kế hoạch vận hành máy và giảm áp lực lưu kho cho cả hai bên."
    )

    strategies.append(
        NegotiationStrategyItem(
            strategy_id="SPLIT_SHIPMENT",
            title="Chia 2 Đợt Giao Hàng & Thanh Toán Theo Lô",
            target_metric=f"Chia 2 lô 50% (Giao Ngày 0 & Ngày {split_ship_day})",
            message_body=msg_t3,
            params=split_meta,
            verification=NegotiationTacticVerification(
                status_after=status_t3,
                min_balance_after_vnd=min_bal_t3,
            ),
            feasible=feasible_t3,
            infeasible_reason=infeasible_reason_t3,
        )
    )

    if cash_gap_note:
        for strategy in strategies:
            strategy.message_body = strategy.message_body.replace(
                "Kính gửi Quý Nhà cung cấp,\n\n",
                f"Kính gửi Quý Nhà cung cấp,\n\n{cash_gap_note}\n\n",
                1,
            )

    # =========================================================================
    # TRAU CHUỐT VĂN PHONG VÀ XÁC MINH SỐ HỌC / QUYỀN RIÊNG TƯ (NẾU CÓ GEMINI)
    # =========================================================================
    if gateway and getattr(gateway, "client", None) and getattr(gateway, "api_key", None):
        # Tập hợp tất cả các số được phép xuất hiện trong bản nháp do máy chủ lập.
        allowed_nums = {
            qty,
            unit_price,
            total_merchandise,
            old_batch2_day,
            proposed_batch2_day,
            int(discount_pct),
            spot_target_price,
            saving_vnd,
            split_meta["qty_batch1"],
            split_meta["amt_batch1"],
            split_meta["qty_batch2"],
            split_meta["amt_batch2"],
            split_ship_day,
            0,
            1,
            2,
            100,
            50,
        }
        for item in plan.payment_schedule:
            allowed_nums.add(int(item[0]))
            allowed_nums.add(int(item[1]))
        for strategy in strategies:
            allowed_nums.update(_extract_numbers_from_text(strategy.message_body))

        # Các chuỗi cấm lộ thông tin riêng tư
        forbidden_patterns = [
            r"thâm hụt dòng tiền",
            r"không đủ tiền",
            r"số dư khả dụng",
            r"dự trữ tối thiểu",
            r"khoản thu dự kiến",
            r"REJECTED",
            r"CONDITIONAL",
            r"MORPHOS",
        ]
        if plan.initial_cash_vnd is not None and plan.initial_cash_vnd > 0:
            forbidden_patterns.append(str(plan.initial_cash_vnd))
        if plan.min_reserve_vnd > 0:
            forbidden_patterns.append(str(plan.min_reserve_vnd))

        import concurrent.futures

        def _polish_single_tactic(strat: NegotiationStrategyItem) -> None:
            try:
                masked_body, fact_map = _mask_numeric_facts(strat.message_body)
                system_prompt = (
                    "Bạn là chuyên gia đàm phán thương mại B2B cho doanh nghiệp Việt Nam. "
                    "Hãy trau chuốt lại tin nhắn đàm phán gửi nhà cung cấp cho lịch thiệp, đĩnh đạc và chuyên nghiệp. "
                    "RÀNG BUỘC BẮT BUỘC:\n"
                    "1. Giữ nguyên chính xác mọi placeholder dạng <<FACT_A>>; không sửa, xóa, lặp hoặc tạo placeholder mới.\n"
                    "2. Không thêm số liệu, ngày tháng, tên nhà cung cấp hoặc điều khoản chưa có.\n"
                    "3. Không biến đây thành cam kết hoặc tự gửi tin nhắn."
                )
                polished = gateway.generate_text(prompt=masked_body, system_instruction=system_prompt, temperature=0.1)

                # Gemini chỉ nhận token thay số; thiếu/thừa token thì giữ nguyên bản do máy chủ tạo.
                if any(polished.count(token) != 1 for token in fact_map):
                    return
                for token, original_fact in fact_map.items():
                    polished = polished.replace(token, original_fact)
                if re.search(r"<<FACT_[A-Z]+>>", polished):
                    return
                
                # Kiểm tra rò rỉ thông tin riêng tư
                is_leaked = any(re.search(pat, polished, re.IGNORECASE) for pat in forbidden_patterns)
                
                # Kiểm tra số học
                found_nums = _extract_numbers_from_text(polished)
                unknown_nums = found_nums - allowed_nums
                
                if not is_leaked and not unknown_nums and len(polished.strip()) > 30:
                    strat.message_body = polished.strip()
                    strat.draft_source = "gemini"
            except Exception:
                # Nếu có lỗi khi trau chuốt -> Giữ nguyên tin nhắn f-string xác định an toàn
                pass

        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
            futures = [executor.submit(_polish_single_tactic, s) for s in strategies]
            concurrent.futures.wait(futures, timeout=3.5)

    return NegotiationMessagesResponse(
        sku=sku,
        product_name=product_name,
        strategies=strategies,
    )
