"""
backend/engines/quote_validator.py — QuoteCrossValidator & Rule-based Parser.
Trích xuất thông tin báo giá theo từng dòng và kiểm tra tính nhất quán số học.
"""

import re
import json
import hashlib
from typing import Dict, List, Any, Optional

from backend.ai.schemas import (
    ExtractedField,
    QuoteCrossCheckResult,
    QuoteExtractionResponse,
)
from backend.config import detect_prompt_injection


def compute_quote_hash(data: Dict[str, Any]) -> str:
    """
    Tính hash ổn định (SHA256) từ các trường cốt lõi của báo giá để xác thực tính toàn vẹn (HITL Snapshot).
    """
    norm_schedule = []
    raw_schedule = data.get("payment_schedule") or []
    for item in raw_schedule:
        if isinstance(item, (list, tuple)):
            norm_schedule.append({"day": int(item[0]), "amount_vnd": int(item[1])})
        elif isinstance(item, dict):
            norm_schedule.append({"day": int(item.get("day", 0)), "amount_vnd": int(item.get("amount_vnd", 0))})
        elif hasattr(item, "day") and hasattr(item, "amount_vnd"):
            norm_schedule.append({"day": int(item.day), "amount_vnd": int(item.amount_vnd)})
    norm_schedule.sort(key=lambda x: (x["day"], x["amount_vnd"]))

    core = {
        "sku": str(data.get("sku", "")).strip(),
        "quantity": int(data.get("quantity") or 0),
        "moq": int(data.get("moq") or 0),
        "base_unit_price_vnd": int(data.get("base_unit_price_vnd") or 0),
        "quote_valid_until_day": int(data.get("quote_valid_until_day") or 0),
        "payment_schedule": norm_schedule,
    }
    canonical_json = json.dumps(core, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical_json.encode("utf-8")).hexdigest()


def parse_vnd_int(val_str: Optional[str]) -> Optional[int]:
    """
    Chuyển đổi chuỗi số VND sang int nguyên đồng an toàn.
    Hỗ trợ "1.000", "1,000", "65.000.000", "65,000,000", "65000".
    Từ chối chuỗi rỗng, '.', hoặc số thập phân mơ hồ ('12.5', '12.34').
    """
    if not val_str:
        return None
    s = val_str.strip()
    if not s or s == "." or s == ",":
        return None

    # Chỉ chấp nhận chuỗi chứa chữ số, dấu chấm, phẩy hoặc khoảng trắng
    if not re.match(r"^[\d.,\s]+$", s):
        return None

    # Nếu có dấu . hoặc ,
    if "." in s or "," in s:
        # Nếu có cả hai ký tự phân cách -> định dạng hỗn hợp mơ hồ -> từ chối
        if "." in s and "," in s:
            return None
        sep = "." if "." in s else ","
        parts = s.split(sep)
        if len(parts) > 1:
            first = parts[0].strip()
            rest = parts[1:]
            if not first.isdigit() or len(first) == 0:
                return None
            for p in rest:
                p_clean = p.strip()
                if len(p_clean) != 3 or not p_clean.isdigit():
                    return None
            cleaned = "".join(parts)
            try:
                return int(cleaned)
            except ValueError:
                return None

    cleaned = re.sub(r"\s+", "", s)
    if cleaned.isdigit():
        try:
            return int(cleaned)
        except ValueError:
            return None
    return None


REQUIRED_QUOTE_FIELDS = [
    "sku",
    "product_name",
    "quantity",
    "moq",
    "base_unit_price_vnd",
    "quote_valid_until_day",
    "payment_schedule",
]


def extract_quote_fields_rule_based(raw_text: str) -> QuoteExtractionResponse:
    """
    Trích xuất thông tin báo giá theo từng dòng (không dùng regex lồng gây ReDoS).
    Mọi trường trả về đều có confirmed=False.
    """
    security_warnings = detect_prompt_injection(raw_text)

    fields: Dict[str, ExtractedField] = {}
    schedule: List[Dict[str, Any]] = []

    lines = raw_text.splitlines()
    for line in lines:
        line_clean = line.strip()
        if not line_clean:
            continue

        # --- 1. Giá trả ngay (spot_total_price_vnd) ---
        # Ưu tiên nhận diện trước để không bị nhận nhầm thành đơn giá
        if re.search(r"(?:trả ngay|thanh toán ngay)", line_clean, re.IGNORECASE):
            spot_match = re.search(r"([\d.,]+)\s*(?:VND|đ|đồng)?", line_clean, re.IGNORECASE)
            if spot_match:
                spot_val = parse_vnd_int(spot_match.group(1))
                if spot_val is not None and spot_val > 0:
                    fields["spot_total_price_vnd"] = ExtractedField(
                        field_name="spot_total_price_vnd",
                        value=spot_val,
                        source_snippet=line_clean,
                        required=False,
                    )
            continue

        # --- 2. Đợt thanh toán (payment_schedule) ---
        # Hỗ trợ "Đợt 1 (Ngày 0): 35.000.000 VND" và "Đợt 1: Ngày 0 thanh toán 35.000.000 VND"
        batch_match = re.search(r"Đợt\s*(\d+)", line_clean, re.IGNORECASE)
        if batch_match:
            batch_num = int(batch_match.group(1))
            # Tìm ngày
            day_match = re.search(r"Ngày\s*(\d+)", line_clean, re.IGNORECASE)
            day_val = int(day_match.group(1)) if day_match else (0 if batch_num == 1 else None)
            
            # Tìm số tiền trước VND/đ/đồng
            amt_match = re.search(r"([\d.,]+)\s*(?:VND|đ|đồng)", line_clean, re.IGNORECASE)
            amt_val = parse_vnd_int(amt_match.group(1)) if amt_match else None

            if day_val is not None and amt_val is not None:
                schedule.append({
                    "day": day_val,
                    "amount_vnd": amt_val,
                    "label": f"Đợt {batch_num}",
                })
            continue

        # --- 3. Đơn giá (base_unit_price_vnd) ---
        # Chỉ lấy từ nhãn "Đơn giá" hoặc "Giá/đơn vị" (tránh "Giá ... trả ngay")
        unit_price_match = re.match(r"^(?:Đơn giá|Giá/đơn vị)[:\s]*([\d.,]+)", line_clean, re.IGNORECASE)
        if unit_price_match:
            price_val = parse_vnd_int(unit_price_match.group(1))
            if price_val is not None and price_val > 0:
                fields["base_unit_price_vnd"] = ExtractedField(
                    field_name="base_unit_price_vnd",
                    value=price_val,
                    source_snippet=line_clean,
                )
            continue

        # --- 4. SKU ---
        sku_match = re.match(r"^(?:Mã\s*SP|SKU|Mã sản phẩm)[:\s]*([A-Za-z0-9\-_]+)", line_clean, re.IGNORECASE)
        if sku_match:
            fields["sku"] = ExtractedField(
                field_name="sku",
                value=sku_match.group(1).strip(),
                source_snippet=line_clean,
            )
            continue

        # --- 5. Tên sản phẩm ---
        name_match = re.match(r"^(?:Sản phẩm|Tên SP|Tên sản phẩm)[:\s]*(.+)", line_clean, re.IGNORECASE)
        if name_match:
            fields["product_name"] = ExtractedField(
                field_name="product_name",
                value=name_match.group(1).strip(),
                source_snippet=line_clean,
            )
            continue

        # --- 6. Số lượng đặt & Đơn vị tính ---
        qty_match = re.match(r"^(?:Số lượng đặt|Số lượng|SL)[:\s]*([\d.,]+)(?:\s*([^\d\W_]+))?", line_clean, re.IGNORECASE)
        if qty_match:
            qty_val = parse_vnd_int(qty_match.group(1))
            if qty_val is not None and qty_val > 0:
                fields["quantity"] = ExtractedField(
                    field_name="quantity",
                    value=qty_val,
                    source_snippet=line_clean,
                )
                unit_str = qty_match.group(2) or "hộp"
                fields["unit"] = ExtractedField(
                    field_name="unit",
                    value=unit_str.strip(),
                    source_snippet=line_clean,
                    required=False,
                )
            continue

        # --- 7. MOQ ---
        moq_match = re.match(r"^(?:MOQ|Số lượng tối thiểu)[:\s]*([\d.,]+)", line_clean, re.IGNORECASE)
        if moq_match:
            moq_val = parse_vnd_int(moq_match.group(1))
            if moq_val is not None and moq_val > 0:
                fields["moq"] = ExtractedField(
                    field_name="moq",
                    value=moq_val,
                    source_snippet=line_clean,
                )
            continue

        # --- 8. Thời hạn hiệu lực báo giá ---
        # Lấy trọn chữ số sau "Ngày" (Ngày 14 -> 14)
        valid_match = re.search(r"(?:Hiệu lực(?: báo giá)?|Hạn báo giá|Thời hạn)[:\s]*.*?(?:Ngày\s*)?(\d+)", line_clean, re.IGNORECASE)
        if valid_match:
            day_int = int(valid_match.group(1))
            fields["quote_valid_until_day"] = ExtractedField(
                field_name="quote_valid_until_day",
                value=day_int,
                source_snippet=line_clean,
            )
            continue

    if schedule:
        # Sắp xếp schedule theo ngày tăng dần
        schedule.sort(key=lambda x: x["day"])
        fields["payment_schedule"] = ExtractedField(
            field_name="payment_schedule",
            value=schedule,
            source_snippet=f"{len(schedule)} đợt thanh toán",
        )

    missing = [f for f in REQUIRED_QUOTE_FIELDS if f not in fields]

    # Cross-check số học
    cross_check = None
    if "quantity" in fields and "base_unit_price_vnd" in fields and "payment_schedule" in fields:
        cross_check = cross_validate_quote(
            quantity=fields["quantity"].value,
            unit_price_vnd=fields["base_unit_price_vnd"].value,
            payment_schedule=fields["payment_schedule"].value,
        )

    # Đánh giá rủi ro điều khoản (clause risks)
    from backend.engines.clause_risks import evaluate_clause_risks
    clause_risks = evaluate_clause_risks(raw_text, fields)

    return QuoteExtractionResponse(
        document_name="",
        security_warnings=security_warnings,
        fields=fields,
        missing_required_fields=missing,
        cross_check=cross_check,
        clause_risks=clause_risks,
    )


def cross_validate_quote(
    quantity: int,
    unit_price_vnd: int,
    payment_schedule: List[Dict[str, Any]],
) -> QuoteCrossCheckResult:
    """
    QuoteCrossValidator: Kiểm tra sum(payment_schedule) == quantity * unit_price.
    Trả về cảnh báo chênh lệch rõ ràng khi không khớp.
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
                f"CẢNH BÁO LỆCH TỔNG TIỀN: Chênh lệch {abs(discrepancy):,} VND. "
                f"Tổng thanh toán theo lịch ({actual_sum:,} VND) {'nhiều hơn' if discrepancy > 0 else 'ít hơn'} "
                f"giá trị đơn hàng ({expected_total:,} VND = {quantity:,} x {unit_price_vnd:,} VND). "
                f"Yêu cầu kiểm tra lại phí vận chuyển, thuế hoặc lịch thanh toán."
            ),
        )
