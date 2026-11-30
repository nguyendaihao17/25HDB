"""
backend/engines/supplier_comparison.py — So Sánh Đa Chiều 2–5 Báo Giá Nhà Cung Cấp.
Tuân thủ nguyên tắc bất biến:
- Toàn bộ tính toán tiền tệ thực hiện trên số nguyên VND (int).
- Giá về kho (Landed Cost) = Tiền hàng + VAT + Chi phí vận chuyển + Chi phí khác.
- Đánh giá tính khả thi thanh khoản của từng báo giá qua MORPHOS.
- Xếp hạng tất định: Loại/Đẩy REJECTED xuống cuối -> Giá về kho thấp nhất -> Số dư an toàn nhất -> Chi phí vốn thấp nhất.
- AI chỉ giải thích kết quả, không thay đổi thứ tự xếp hạng.
"""

import json
from typing import List, Dict, Any, Optional
from backend.engines.morphos_engine_b import (
    MorphosInput,
    evaluate_morphos_plan,
    resolve_unit_price,
    STATUS_CONDITIONAL,
    STATUS_REJECTED,
    STATUS_DATA_INCOMPLETE,
)
from backend.engines.clause_risks import evaluate_clause_risks
from backend.ai.schemas import (
    SupplierComparisonItem,
    SupplierComparisonResponse,
    ClauseRisk,
)


def compare_supplier_quotes(
    quotes_data: List[Dict[str, Any]],
    business_context: Optional[Dict[str, Any]] = None,
    workspace_id: str = "default",
) -> SupplierComparisonResponse:
    """
    So sánh từ 2 đến 5 báo giá nhà cung cấp đã được lưu/xác nhận.
    """
    if len(quotes_data) < 2 or len(quotes_data) > 5:
        raise ValueError("Số lượng báo giá để so sánh phải từ 2 đến 5.")

    ctx = business_context or {}
    init_cash = int(ctx["initial_cash_vnd"]) if ctx.get("initial_cash_vnd") is not None else 40_000_000
    min_res = int(ctx["min_reserve_vnd"]) if ctx.get("min_reserve_vnd") is not None else 5_000_000
    raw_inflows = ctx.get("expected_inflows") or []
    expected_inflows = []
    for inf in raw_inflows:
        if isinstance(inf, dict):
            is_uncertain = (
                bool(inf["is_uncertain"])
                if "is_uncertain" in inf
                else not bool(inf.get("is_realized", True))
            )
            expected_inflows.append((
                int(inf.get("day") or 0),
                int(inf.get("amount_vnd") or 0),
                str(inf.get("description") or inf.get("label") or ""),
                is_uncertain,
            ))
        elif isinstance(inf, (list, tuple)) and len(inf) >= 2:
            expected_inflows.append((
                int(inf[0]),
                int(inf[1]),
                str(inf[2]) if len(inf) > 2 else "",
                not bool(inf[3]) if len(inf) > 3 else False,
            ))

    items: List[SupplierComparisonItem] = []

    for q in quotes_data:
        quote_id = str(q.get("quote_id", "Q-UNKNOWN"))
        supplier_name = str(q.get("supplier_name") or q.get("quote_id") or "Nhà cung cấp")
        sku = str(q.get("sku") or "BOX-CARTON-01")
        qty = int(q.get("quantity") or q.get("moq") or 1000)
        unit = str(q.get("unit") or "hộp")
        base_unit_price = int(q.get("base_unit_price_vnd") or 65000)
        merch_total = qty * base_unit_price

        vat = int(q.get("vat_vnd") or q.get("tax_vnd") or 0)
        shipping = int(q.get("shipping_fee_vnd") or 0)
        other = int(q.get("other_fees_vnd") or q.get("other_cost_vnd") or 0)
        total_landed = merch_total + vat + shipping + other
        landed_per_unit = (total_landed // qty) if qty > 0 else base_unit_price

        # Lịch thanh toán
        raw_sched = q.get("payment_schedule") or []
        schedule = []
        for s in raw_sched:
            if isinstance(s, dict):
                schedule.append((int(s.get("day", 0)), int(s.get("amount_vnd", 0)), str(s.get("label") or s.get("description", ""))))
            elif isinstance(s, (list, tuple)) and len(s) >= 2:
                schedule.append((int(s[0]), int(s[1]), str(s[2]) if len(s) > 2 else ""))
        if not schedule and merch_total > 0:
            schedule = [(0, merch_total, "Thanh toán toàn bộ")]

        # MORPHOS Evaluation
        morphos_input = MorphosInput(
            sku=sku,
            product_name=str(q.get("product_name") or sku),
            quantity=qty,
            unit=unit,
            moq=int(q.get("moq") or qty),
            base_unit_price_vnd=base_unit_price,
            quote_valid_until_day=int(q.get("quote_valid_until_day") or 30),
            initial_cash_vnd=init_cash,
            min_reserve_vnd=min_res,
            payment_schedule=schedule,
            expected_inflows=expected_inflows,
            all_required_fields_confirmed=True,
            tax_vnd=vat,
            shipping_fee_vnd=shipping,
            other_cost_vnd=other,
            spot_total_price_vnd=q.get("spot_total_price_vnd"),
        )
        res = evaluate_morphos_plan(morphos_input)
        status = res.get("status", STATUS_DATA_INCOMPLETE)
        timeline = res.get("cashflow_timeline", [])
        min_bal = min((s.get("balance_after_vnd", 0) for s in timeline), default=init_cash)
        ending_bal = timeline[-1].get("balance_after_vnd", init_cash) if timeline else init_cash

        # Implicit Capital
        imp = res.get("implicit_capital_analysis", {})
        imp_cost = int(imp.get("extra_cost_vnd") or imp.get("implicit_capital_cost_vnd") or 0) if imp else 0
        imp_rate = imp.get("annualized_simple_rate_365_pct") or imp.get("trade_credit_implied_annual_rate_pct") if imp else None

        # Clause risks
        raw_risks = q.get("clause_risks")
        if raw_risks is None:
            mock_fields = {}
            if vat > 0:
                mock_fields["tax_vnd"] = type("F", (), {"value": vat})()
            if shipping > 0:
                mock_fields["shipping_fee_vnd"] = type("F", (), {"value": shipping})()
            if q.get("quote_valid_until_day"):
                mock_fields["quote_valid_until_day"] = type("F", (), {"value": q["quote_valid_until_day"]})()
            clause_risks_obj = evaluate_clause_risks(q.get("raw_text", ""), mock_fields)
            clause_items = [
                ClauseRisk(
                    code=r.code,
                    severity=r.severity,
                    message=r.message,
                    evidence=r.evidence,
                    source=r.source,
                )
                for r in clause_risks_obj
            ]
        else:
            clause_items = [
                ClauseRisk(
                    code=r["code"] if isinstance(r, dict) else r.code,
                    severity=r["severity"] if isinstance(r, dict) else r.severity,
                    message=r["message"] if isinstance(r, dict) else r.message,
                    evidence=r.get("evidence") if isinstance(r, dict) else getattr(r, "evidence", None),
                    source=r.get("source", "rule") if isinstance(r, dict) else getattr(r, "source", "rule"),
                )
                for r in raw_risks
            ]

        items.append(
            SupplierComparisonItem(
                quote_id=quote_id,
                supplier_name=supplier_name,
                sku=sku,
                quantity=qty,
                unit=unit,
                merchandise_total_vnd=merch_total,
                vat_vnd=vat,
                shipping_vnd=shipping,
                other_fees_vnd=other,
                total_landed_cost_vnd=total_landed,
                landed_cost_per_unit_vnd=landed_per_unit,
                payment_schedule=schedule,
                morphos_status=status,
                min_balance_vnd=min_bal,
                ending_balance_vnd=ending_bal,
                implicit_capital_cost_vnd=imp_cost,
                trade_credit_implied_annual_rate_pct=imp_rate,
                clause_risks_count=len(clause_items),
                clause_risks=clause_items,
                rank=1,
                rank_reason="",
                is_recommended=False,
                source=q.get("source", "extracted"),
            )
        )

    # =========================================================================
    # XẾP HẠNG TẤT ĐỊNH (DETERMINISTIC RANKING)
    # Quy tắc:
    # 1. Trạng thái MORPHOS: CONDITIONAL > DATA_INCOMPLETE > REJECTED (REJECTED bị phạt nặng nhất)
    # 2. Giá về kho/đơn vị: Thấp hơn xếp trước (tối ưu chi phí hàng)
    # 3. Số dư thấp nhất (Min Balance): Cao hơn xếp trước (an toàn thanh khoản hơn)
    # 4. Chi phí vốn ngầm: Thấp hơn xếp trước
    # =========================================================================
    def _rank_key(item: SupplierComparisonItem):
        status_weight = 0 if item.morphos_status == STATUS_CONDITIONAL else (1 if item.morphos_status == STATUS_DATA_INCOMPLETE else 2)
        return (
            status_weight,
            item.landed_cost_per_unit_vnd,
            -item.min_balance_vnd,
            item.implicit_capital_cost_vnd,
        )

    items.sort(key=_rank_key)

    for idx, item in enumerate(items, 1):
        item.rank = idx
        reasons = []
        if item.morphos_status == STATUS_REJECTED:
            reasons.append("Thâm hụt thanh khoản (REJECTED)")
        else:
            reasons.append(f"Giá về kho {item.landed_cost_per_unit_vnd:,} đ/sp")
            reasons.append(f"Số dư tối thiểu {item.min_balance_vnd:,} đ")
            if item.implicit_capital_cost_vnd > 0:
                reasons.append(f"Chi phí vốn ngầm {item.implicit_capital_cost_vnd:,} đ")
        item.rank_reason = "; ".join(reasons)

    # Đánh dấu khuyến nghị cho đơn vị dẫn đầu (nếu không phải REJECTED)
    best_candidate = items[0]
    recommended_id = None
    if best_candidate.morphos_status != STATUS_REJECTED:
        best_candidate.is_recommended = True
        recommended_id = best_candidate.quote_id

    # Tìm đơn vị có giá thấp nhất và an toàn thanh khoản nhất
    best_cost_item = min(items, key=lambda x: x.landed_cost_per_unit_vnd)
    safest_cash_item = max(items, key=lambda x: x.min_balance_vnd)

    sku_label = f" · SKU {best_candidate.sku}" if best_candidate.sku else ""
    summary = (
        f"Đã thẩm định so sánh {len(items)} báo giá. "
        + (f"Khuyến nghị ưu tiên '{best_candidate.supplier_name}'{sku_label} do tối ưu giá về kho ({best_candidate.landed_cost_per_unit_vnd:,} đ/sp) và đảm bảo an toàn thanh khoản."
           if recommended_id else "Cảnh báo: Tất cả phương án đều gặp rủi ro thâm hụt tiền mặt hoặc chưa đủ dữ liệu.")
    )

    return SupplierComparisonResponse(
        workspace_id=workspace_id,
        items=items,
        recommended_quote_id=recommended_id,
        comparison_summary=summary,
        best_unit_cost_quote_id=best_cost_item.quote_id,
        safest_cashflow_quote_id=safest_cash_item.quote_id,
    )
