"""
backend/engines/clause_risks.py — Đánh giá Rủi ro Điều khoản Báo giá (Clause Risks).
Kết hợp quy tắc xác định (deterministic rules) và ghi chú AI có bằng chứng (tối đa 5 ghi chú, không kết luận pháp lý).
Nguyên tắc: Văn phong quy tắc xác định luôn dùng cấu trúc 'Không thấy đề cập...' (không khẳng định tuyệt đối).
"""

import re
from typing import Dict, List, Any, Optional
from backend.ai.schemas import ClauseRisk


def evaluate_clause_risks(
    raw_text: str,
    fields: Dict[str, Any],
    ai_risk_notes: Optional[List[str]] = None,
) -> List[ClauseRisk]:
    """
    Phát hiện các điểm mù điều khoản hợp đồng/báo giá dựa trên 6 quy tắc xác định:
    1. VAT_NOT_MENTIONED: Thuế VAT / hóa đơn GTGT
    2. SHIPPING_NOT_MENTIONED: Chi phí vận chuyển / địa điểm giao hàng
    3. NO_LATE_DELIVERY_PENALTY: Phạt vi phạm chậm tiến độ giao hàng
    4. NO_WARRANTY_OR_RETURN: Chính sách bảo hành / đổi trả hàng lỗi
    5. FULL_PREPAYMENT_DAY0: Yêu cầu trả trước 100% tại Ngày 0
    6. SHORT_VALIDITY: Thời hạn hiệu lực báo giá <= 3 ngày
    Kèm tối đa 5 ghi chú rủi ro từ AI nếu có.
    """
    risks: List[ClauseRisk] = []
    text_lower = (raw_text or "").lower()

    # 1. VAT_NOT_MENTIONED
    has_vat_term = any(
        term in text_lower
        for term in ["vat", "thuế gtgt", "thuế giá trị gia tăng", "hóa đơn đỏ", "hóa đơn vat", "hóa đơn gtgt"]
    )
    tax_field = fields.get("tax_vnd")
    has_tax_val = tax_field is not None and getattr(tax_field, "value", None) is not None
    if re.search(r"chưa\s*(?:bao\s*)?gồm\s*(?:thuế\s*)?(?:vat|gtgt)", text_lower) and not (
        tax_field is not None and int(getattr(tax_field, "value", 0) or 0) > 0
    ):
        risks.append(
            ClauseRisk(
                code="VAT_EXCLUDED_SURPRISE",
                severity="warning",
                message="Báo giá ghi 'chưa gồm VAT/thuế GTGT' nhưng chưa cộng tiền thuế vào tổng thanh toán.",
                evidence="Cần cộng thêm thuế GTGT (thường 8%–10%) vào giá về kho và lịch chi để tránh hụt dòng tiền.",
                source="rule",
            )
        )
    elif not has_vat_term and not has_tax_val:
        risks.append(
            ClauseRisk(
                code="VAT_NOT_MENTIONED",
                severity="warning",
                message="Không thấy đề cập hóa đơn VAT hoặc thuế GTGT trong báo giá.",
                evidence="Không tìm thấy từ khóa VAT, thuế GTGT hoặc hóa đơn tài chính trong nội dung báo giá.",
                source="rule",
            )
        )

    # 2. SHIPPING_NOT_MENTIONED
    has_shipping_fee_term = any(
        term in text_lower
        for term in [
            "phí vận chuyển",
            "chi phí vận chuyển",
            "cước vận chuyển",
            "cước phí",
            "cước xe",
            "phí ship",
            "phí giao hàng",
            "miễn phí vận chuyển",
            "miễn phí giao hàng",
            "freeship",
            "free ship",
            "shipping fee",
            "freight",
        ]
    )
    has_delivery_term = any(
        term in text_lower
        for term in [
            "địa điểm giao",
            "địa chỉ giao",
            "nơi giao",
            "giao nhận tại",
            "nhận hàng tại",
            "incoterms",
            "fob",
            "cif",
        ]
    ) or bool(re.search(r"\bgiao\s+(?:hàng\s+)?(?:tại|đến|tới|tận)\b", text_lower))
    ship_field = fields.get("shipping_fee_vnd")
    has_ship_val = ship_field is not None and getattr(ship_field, "value", None) is not None
    if not has_shipping_fee_term and not has_delivery_term and not has_ship_val:
        risks.append(
            ClauseRisk(
                code="SHIPPING_NOT_MENTIONED",
                severity="warning",
                message="Không thấy đề cập phí vận chuyển hoặc địa điểm giao nhận cụ thể.",
                evidence="Nội dung không nêu phí vận chuyển (kể cả miễn phí) hoặc địa điểm/điều kiện giao nhận cụ thể.",
                source="rule",
            )
        )

    # 3. NO_LATE_DELIVERY_PENALTY
    has_penalty_term = any(
        term in text_lower
        for term in ["phạt", "chậm giao", "trễ hạn", "bồi thường tiến độ", "phạt vi phạm", "bồi thường thiệt hại"]
    )
    if not has_penalty_term:
        risks.append(
            ClauseRisk(
                code="NO_LATE_DELIVERY_PENALTY",
                severity="info",
                message="Không thấy đề cập điều khoản phạt vi phạm giao hàng chậm tiến độ.",
                evidence="Không có điều khoản chế tài hoặc tỷ lệ phạt khi nhà cung cấp trễ hạn bàn giao đơn hàng.",
                source="rule",
            )
        )

    # 4. NO_WARRANTY_OR_RETURN
    has_warranty_term = any(
        term in text_lower
        for term in ["bảo hành", "đổi trả", "hàng lỗi", "khiếm khuyết", "hoàn tiền", "chính sách đổi", "kiểm phẩm"]
    )
    if not has_warranty_term:
        risks.append(
            ClauseRisk(
                code="NO_WARRANTY_OR_RETURN",
                severity="warning",
                message="Không thấy đề cập chính sách bảo hành hoặc đổi trả khi sản phẩm lỗi.",
                evidence="Không có quy định về tỷ lệ lỗi cho phép, thời hạn khiếu nại hoặc chính sách đổi trả hàng không đạt chất lượng.",
                source="rule",
            )
        )

    # 5. FULL_PREPAYMENT_DAY0
    # Đọc lịch thanh toán từ fields
    sched_field = fields.get("payment_schedule")
    sched_data = getattr(sched_field, "value", sched_field) if sched_field else []
    if isinstance(sched_data, list) and len(sched_data) > 0:
        day0_amt = 0
        total_sched_amt = 0
        for item in sched_data:
            d = item.get("day", 0) if isinstance(item, dict) else getattr(item, "day", 0)
            amt = item.get("amount_vnd", 0) if isinstance(item, dict) else getattr(item, "amount_vnd", 0)
            amt = int(amt or 0)
            total_sched_amt += amt
            if d == 0:
                day0_amt += amt

        # Tính tổng giá trị tiền hàng dự kiến nếu có
        qty_field = fields.get("quantity")
        price_field = fields.get("base_unit_price_vnd")
        qty_val = getattr(qty_field, "value", qty_field) if qty_field else None
        price_val = getattr(price_field, "value", price_field) if price_field else None
        merchandise_val = (int(qty_val) * int(price_val)) if (qty_val and price_val) else total_sched_amt

        if total_sched_amt > 0 and day0_amt >= total_sched_amt and day0_amt >= merchandise_val:
            risks.append(
                ClauseRisk(
                    code="FULL_PREPAYMENT_DAY0",
                    severity="high",
                    message="Yêu cầu thanh toán 100% giá trị đơn hàng ngay tại Ngày 0 (đặt cọc toàn bộ).",
                    evidence=f"Đợt thanh toán Ngày 0 là {day0_amt:,} VND (chiếm 100% tổng lịch thanh toán), rủi ro giam vốn tối đa mà không có đòn bẩy giữ cọc.",
                    source="rule",
                )
            )

    # 6. SHORT_VALIDITY
    val_field = fields.get("quote_valid_until_day")
    val_day = getattr(val_field, "value", val_field) if val_field else None
    if val_day is not None:
        try:
            v_int = int(val_day)
            if v_int <= 3:
                risks.append(
                    ClauseRisk(
                        code="SHORT_VALIDITY",
                        severity="warning",
                        message=f"Thời hạn hiệu lực báo giá rất ngắn (chỉ còn {v_int} ngày), gây áp lực thời gian thẩm định.",
                        evidence=f"Hiệu lực báo giá được xác định là {v_int} ngày kể từ thời điểm phát hành.",
                        source="rule",
                    )
                )
        except (ValueError, TypeError):
            pass

    # Thêm tối đa 5 ghi chú AI nếu có
    if ai_risk_notes:
        for idx, note in enumerate(ai_risk_notes[:5]):
            if not note or not str(note).strip():
                continue
            note_str = str(note).strip()
            # Đảm bảo không phán quyết pháp lý
            risks.append(
                ClauseRisk(
                    code=f"AI_RISK_{idx+1}",
                    severity="warning" if any(w in note_str.lower() for w in ["rủi ro", "nguy cơ", "chú ý"]) else "info",
                    message=note_str,
                    evidence="Ghi nhận từ nội dung báo giá qua mô hình đa phương thức.",
                    source="ai",
                )
            )

    return risks
