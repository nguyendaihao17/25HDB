"""
backend/engines/quote_validator.py — QuoteCrossValidator.
Kiểm tra tính nhất quán số học giữa báo giá và lịch thanh toán.
"""

import re
from typing import Dict, List, Any, Optional

from backend.ai.schemas import (
    ExtractedField,
    QuoteCrossCheckResult,
    QuoteExtractionResponse,
)
from backend.config import detect_prompt_injection


def extract_quote_fields_rule_based(raw_text: str) -> QuoteExtractionResponse:
    """
    Trích xuất thông tin báo giá bằng regex (rule-based).
    Mọi trường trả về đều có confirmed=False.
    """
    security_warnings = detect_prompt_injection(raw_text)

    fields: Dict[str, ExtractedField] = {}
    missing: List[str] = []

    # --- SKU ---
    sku_match = re.search(r"(?:Mã\s*SP|SKU|Mã sản phẩm)[:\s]*([A-Za-z0-9\-_]+)", raw_text, re.IGNORECASE)
    if sku_match:
        fields["sku"] = ExtractedField(field_name="sku", value=sku_match.group(1), source_snippet=sku_match.group(0))
    else:
        missing.append("sku")

    # --- Product name ---
    name_match = re.search(r"(?:Sản phẩm|Tên SP)[:\s]*(.+?)(?:\n|$)", raw_text, re.IGNORECASE)
    if name_match:
        fields["product_name"] = ExtractedField(
            field_name="product_name",
            value=name_match.group(1).strip(),
            source_snippet=name_match.group(0),
        )
    else:
        missing.append("product_name")

    # --- Quantity ---
    qty_match = re.search(r"(?:Số lượng đặt|SL)[:\s]*([\d.]+)\s*(\w+)?", raw_text, re.IGNORECASE)
    if qty_match:
        qty_val = int(qty_match.group(1).replace(".", ""))
        unit_val = qty_match.group(2) or "hộp"
        fields["quantity"] = ExtractedField(field_name="quantity", value=qty_val, source_snippet=qty_match.group(0))
        fields["unit"] = ExtractedField(field_name="unit", value=unit_val, source_snippet=qty_match.group(0), required=False)
    else:
        missing.append("quantity")

    # --- MOQ ---
    moq_match = re.search(r"MOQ[:\s]*([\d.]+)", raw_text, re.IGNORECASE)
    if moq_match:
        fields["moq"] = ExtractedField(
            field_name="moq",
            value=int(moq_match.group(1).replace(".", "")),
            source_snippet=moq_match.group(0),
        )
    else:
        missing.append("moq")

    # --- Unit price ---
    price_match = re.search(r"(?:Đơn giá|Giá)[:\s]*([\d.]+)\s*(?:VND|đ|đồng)?", raw_text, re.IGNORECASE)
    if price_match:
        fields["base_unit_price_vnd"] = ExtractedField(
            field_name="base_unit_price_vnd",
            value=int(price_match.group(1).replace(".", "")),
            source_snippet=price_match.group(0),
        )
    else:
        missing.append("base_unit_price_vnd")

    # --- Quote validity ---
    valid_match = re.search(r"(?:Hiệu lực|Hạn)[^:]*[:\s]*(?:ngày\s*)?(\d+)", raw_text, re.IGNORECASE)
    if valid_match:
        fields["quote_valid_until_day"] = ExtractedField(
            field_name="quote_valid_until_day",
            value=int(valid_match.group(1)),
            source_snippet=valid_match.group(0),
        )
    else:
        missing.append("quote_valid_until_day")

    # --- Payment schedule ---
    schedule_pattern = re.findall(
        r"(?:Đợt\s*\d+|thanh toán)[^:]*(?:Ngày\s*)?(\d+)[^:]*?[:\s].*?([\d.]+)\s*(?:VND|đ|đồng)",
        raw_text,
        re.IGNORECASE,
    )
    if schedule_pattern:
        schedule = []
        for idx, (day_str, amount_str) in enumerate(schedule_pattern):
            schedule.append({
                "day": int(day_str),
                "amount_vnd": int(amount_str.replace(".", "")),
                "label": f"Đợt {idx + 1}",
            })
        fields["payment_schedule"] = ExtractedField(
            field_name="payment_schedule",
            value=schedule,
            source_snippet=f"{len(schedule)} đợt thanh toán",
        )
    else:
        missing.append("payment_schedule")

    # Cross-check
    cross_check = None
    if "quantity" in fields and "base_unit_price_vnd" in fields and "payment_schedule" in fields:
        cross_check = cross_validate_quote(
            quantity=fields["quantity"].value,
            unit_price_vnd=fields["base_unit_price_vnd"].value,
            payment_schedule=fields["payment_schedule"].value,
        )

    return QuoteExtractionResponse(
        document_name="",
        security_warnings=security_warnings,
        fields=fields,
        missing_required_fields=missing,
        cross_check=cross_check,
    )


def cross_validate_quote(
    quantity: int,
    unit_price_vnd: int,
    payment_schedule: List[Dict[str, Any]],
) -> QuoteCrossCheckResult:
    """
    QuoteCrossValidator: Kiểm tra sum(payment_schedule) == quantity * unit_price.
    """
    expected_total = int(quantity) * int(unit_price_vnd)
    actual_sum = sum(int(item["amount_vnd"]) for item in payment_schedule)
    discrepancy = actual_sum - expected_total

    if discrepancy == 0:
        return QuoteCrossCheckResult(
            is_consistent=True,
            expected_total_vnd=expected_total,
            actual_scheduled_sum_vnd=actual_sum,
            discrepancy_vnd=0,
            detail=f"Tổng thanh toán ({actual_sum:,} VND) khớp chính xác với giá trị đơn hàng ({expected_total:,} VND).",
        )
    else:
        return QuoteCrossCheckResult(
            is_consistent=False,
            expected_total_vnd=expected_total,
            actual_scheduled_sum_vnd=actual_sum,
            discrepancy_vnd=discrepancy,
            detail=(
                f"CẢNH BÁO: Chênh lệch {abs(discrepancy):,} VND. "
                f"Tổng thanh toán ({actual_sum:,} VND) {'nhiều hơn' if discrepancy > 0 else 'ít hơn'} "
                f"giá trị đơn hàng ({expected_total:,} VND). "
                f"Có thể do phí vận chuyển, thuế, hoặc lỗi nhập liệu."
            ),
        )
