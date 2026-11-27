"""
backend/engines/quote_validator.py — QuoteCrossValidator & Rule-based Parser.
Trích xuất thông tin báo giá theo từng dòng và kiểm tra tính nhất quán số học.
"""

import re
import json
import hashlib
import logging
import unicodedata
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Dict, List, Any, Optional

from backend.ai.gemini_gateway import gateway
from backend.ai.prompts import QUOTE_EXTRACTION_PROMPT
from backend.ai.schemas import (
    ExtractedField,
    QuoteCrossCheckResult,
    QuoteExtractionResponse,
    RawImageQuoteExtraction,
)
from backend.config import detect_prompt_injection

logger = logging.getLogger(__name__)


def compute_quote_hash(data: Dict[str, Any]) -> str:
    """
    Tính hash ổn định (SHA256) từ các trường cốt lõi của báo giá để xác thực tính toàn vẹn (HITL Snapshot).
    Bao phủ cả đơn giá, số lượng, MOQ, lịch thanh toán, cước vận chuyển, thuế VAT, chi phí khác và giá trả ngay.
    """
    norm_schedule = []
    raw_schedule = data.get("payment_schedule") or []
    for item in raw_schedule:
        if isinstance(item, (list, tuple)):
            if len(item) < 2:
                raise ValueError("Mỗi đợt thanh toán dạng danh sách phải có ít nhất 2 phần tử: [ngày, số tiền].")
            norm_schedule.append({"day": int(item[0]), "amount_vnd": int(item[1])})
        elif isinstance(item, dict):
            amt = item.get("amount_vnd", item.get("amount", 0))
            norm_schedule.append({"day": int(item.get("day", 0)), "amount_vnd": int(amt or 0)})
        elif hasattr(item, "day") and hasattr(item, "amount_vnd"):
            norm_schedule.append({"day": int(item.day), "amount_vnd": int(item.amount_vnd)})
    norm_schedule.sort(key=lambda x: (x["day"], x["amount_vnd"]))

    core = {
        "sku": str(data.get("sku", "")).strip(),
        "quantity": int(data.get("quantity") or 0),
        "moq": int(data.get("moq") or 0),
        "base_unit_price_vnd": int(data.get("base_unit_price_vnd") or 0),
        "shipping_fee_vnd": int(data.get("shipping_fee_vnd") or data.get("shipping_vnd") or 0),
        "tax_vnd": int(data.get("tax_vnd") or data.get("vat_vnd") or 0),
        "other_cost_vnd": int(data.get("other_cost_vnd") or data.get("other_fees_vnd") or 0),
        "spot_total_price_vnd": int(data.get("spot_total_price_vnd") or 0),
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


_VI_CURRENCY_MULTIPLIERS: Dict[str, int] = {
    "k": 1_000,
    "nghin": 1_000,
    "ngan": 1_000,
    "canh": 1_000,
    "lit": 100_000,
    "tr": 1_000_000,
    "trieu": 1_000_000,
    "cu": 1_000_000,
    "ty": 1_000_000_000,
    "toi": 1_000_000_000,
    "vnd": 1,
    "d": 1,
    "dong": 1,
}

_CURRENCY_EXPR_RE = re.compile(
    r"^\s*([\d.,\s]+?)\s*(k|nghìn|ngàn|cành|lít|lit|tr(?:iệu)?|triệu|củ|tỷ|tỏi|vnđ|vnd|đồng|đ)?\s*$",
    re.IGNORECASE,
)


def _strip_accents(text: str) -> str:
    normalized = unicodedata.normalize("NFD", text.replace("đ", "d").replace("Đ", "D"))
    return "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn")


def parse_vietnamese_currency_vnd(expr: Optional[str]) -> Optional[int]:
    """
    Quy đổi tất định chuỗi tiền tệ tiếng Việt (kể cả tiếng lóng) sang VND nguyên đồng (int).
    - "k", "nghìn", "ngàn", "cành" -> x1.000
    - "lít" -> x100.000 (ví dụ: "2 lít" -> 200.000, "2,5 lít" -> 250.000)
    - "tr", "triệu", "củ" -> x1.000.000
    - "tỷ", "tỏi" -> x1.000.000.000
    - Không có đơn vị nhân hoặc VND/đ/đồng -> parse_vnd_int.
    """
    if not expr:
        return None
    cleaned_expr = unicodedata.normalize("NFC", expr).strip()
    match = _CURRENCY_EXPR_RE.match(cleaned_expr)
    if not match:
        return None

    num_raw = match.group(1).strip()
    unit_raw = (match.group(2) or "").strip()
    unit_norm = _strip_accents(unit_raw).lower()
    multiplier = _VI_CURRENCY_MULTIPLIERS.get(unit_norm, 1)

    if multiplier == 1:
        return parse_vnd_int(num_raw)

    # With an explicit multiplier (k, cành, lít, tr, củ, tỷ), support decimals like "1,5tr" or "2.5 lít"
    compact = re.sub(r"\s+", "", num_raw)
    if not compact or not re.match(r"^[\d.,]+$", compact):
        return None

    # If exact 3-digit thousand-grouped integer (e.g. "1.000k"), treat as 1000 * multiplier
    grouped_int = parse_vnd_int(compact)
    if grouped_int is not None and ("." in compact or "," in compact):
        dec_val = Decimal(grouped_int)
    else:
        if "." in compact and "," in compact:
            return None
        sep = "." if "." in compact else ("," if "," in compact else None)
        if sep:
            parts = compact.split(sep)
            if len(parts) != 2 or not parts[0].isdigit() or not parts[1].isdigit():
                return None
            dec_str = f"{parts[0]}.{parts[1]}"
        else:
            dec_str = compact
        try:
            dec_val = Decimal(dec_str)
        except InvalidOperation:
            return None

    if dec_val <= 0:
        return None
    vnd_exact = (dec_val * Decimal(multiplier)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    return int(vnd_exact)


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
            spot_match = re.search(
                r"([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ)?)",
                line_clean,
                re.IGNORECASE,
            )
            if spot_match:
                spot_val = parse_vietnamese_currency_vnd(spot_match.group(1))
                if spot_val is not None and spot_val > 0:
                    fields["spot_total_price_vnd"] = ExtractedField(
                        field_name="spot_total_price_vnd",
                        value=spot_val,
                        source_snippet=line_clean,
                        required=False,
                    )
            continue

        # --- 2. Đợt thanh toán (payment_schedule) ---
        # Hỗ trợ "Đợt 1 (Ngày 0): 35.000.000 VND", "Đợt 1: Ngày 0 thanh toán 35tr", "Đợt 1: 5 lít"
        batch_match = re.search(r"Đợt\s*(\d+)", line_clean, re.IGNORECASE)
        if batch_match:
            batch_num = int(batch_match.group(1))
            # Tìm ngày
            day_match = re.search(r"Ngày\s*(\d+)", line_clean, re.IGNORECASE)
            day_val = int(day_match.group(1)) if day_match else (0 if batch_num == 1 else None)
            
            # Tìm số tiền trước đơn vị tiền / tiếng lóng
            amt_match = re.search(
                r"([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ))",
                line_clean,
                re.IGNORECASE,
            )
            amt_val = parse_vietnamese_currency_vnd(amt_match.group(1)) if amt_match else None

            if day_val is not None and amt_val is not None:
                schedule.append({
                    "day": day_val,
                    "amount_vnd": amt_val,
                    "label": f"Đợt {batch_num}",
                })
            continue

        # --- 3. Đơn giá (base_unit_price_vnd) ---
        # Chỉ lấy từ nhãn "Đơn giá" hoặc "Giá/đơn vị" (tránh "Giá ... trả ngay")
        unit_price_match = re.match(
            r"^(?:Đơn giá|Giá/đơn vị)[:\s]*([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ)?)",
            line_clean,
            re.IGNORECASE,
        )
        if unit_price_match:
            price_val = parse_vietnamese_currency_vnd(unit_price_match.group(1))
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
                unit_str = qty_match.group(2)
                if unit_str:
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

    # --- 9. Bổ sung nhận diện văn phong trao đổi tự do (Zalo / Chat / Email) nếu còn thiếu trường ---
    if "quantity" not in fields:
        informal_qty = re.search(r"(?:báo\s*)?(\d+)\s*(hộp|cái|chiếc|thùng|bộ|kg|túi)\s+([^,;:\n]+?)(?:\s+giá|\s*,|\s*$)", raw_text, re.IGNORECASE)
        if informal_qty:
            q_val = int(informal_qty.group(1))
            fields["quantity"] = ExtractedField(
                field_name="quantity",
                value=q_val,
                source_snippet=informal_qty.group(0).strip(),
            )
            u_val = informal_qty.group(2).strip()
            fields["unit"] = ExtractedField(
                field_name="unit",
                value=u_val,
                source_snippet=u_val,
                required=False,
            )
            p_val = informal_qty.group(3).strip()
            if "product_name" not in fields and p_val:
                fields["product_name"] = ExtractedField(
                    field_name="product_name",
                    value=p_val,
                    source_snippet=p_val,
                )

    if "base_unit_price_vnd" not in fields:
        informal_price = re.search(
            r"(?:giá|đơn giá)[:\s]*([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ))(?:\s*/\s*([^\s,;]+))?",
            raw_text,
            re.IGNORECASE,
        )
        if informal_price:
            p_int = parse_vietnamese_currency_vnd(informal_price.group(1))
            if p_int is not None and p_int > 0:
                fields["base_unit_price_vnd"] = ExtractedField(
                    field_name="base_unit_price_vnd",
                    value=p_int,
                    source_snippet=informal_price.group(0).strip(),
                )

    if not schedule:
        dep_match = re.search(
            r"cọc\s*([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ))(?:\s*ngày\s*(\d+))?",
            raw_text,
            re.IGNORECASE,
        )
        if dep_match:
            d_amt = parse_vietnamese_currency_vnd(dep_match.group(1))
            d_day = int(dep_match.group(2)) if dep_match.group(2) else 0
            if d_amt is not None and d_amt > 0:
                schedule.append({"day": d_day, "amount_vnd": d_amt, "label": "Cọc ngày 0"})
        
        rem_match = re.search(
            r"(?:còn lại|đợt\s*2)\s*([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ)).*?(?:sau\s*(\d+)\s*ngày|ngày\s*(\d+))",
            raw_text,
            re.IGNORECASE,
        )
        if rem_match:
            r_amt = parse_vietnamese_currency_vnd(rem_match.group(1))
            r_day = int(rem_match.group(2) or rem_match.group(3) or 14)
            if r_amt is not None and r_amt > 0:
                schedule.append({"day": r_day, "amount_vnd": r_amt, "label": f"Còn lại (Ngày {r_day})"})

    if schedule and "payment_schedule" not in fields:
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


def convert_raw_quote_to_fields(
    extracted_raw: RawImageQuoteExtraction,
    default_snippet: str = "AI trích xuất",
) -> Dict[str, ExtractedField]:
    """
    Chuyển đổi dữ liệu RawImageQuoteExtraction thành Dict[str, ExtractedField].
    ĐẢM BẢO BẤT BIẾN: Mọi trường trích xuất luôn có confirmed=False.
    """
    fields: Dict[str, ExtractedField] = {}
    prod_name = str(extracted_raw.product_name or "").strip()
    if prod_name:
        fields["product_name"] = ExtractedField(
            field_name="product_name",
            value=prod_name,
            source_snippet=prod_name,
            confirmed=False,
        )

    sku = str(extracted_raw.sku or "").strip()
    if sku:
        fields["sku"] = ExtractedField(
            field_name="sku",
            value=sku,
            source_snippet=sku,
            confirmed=False,
        )

    qty = extracted_raw.quantity
    if qty is not None and qty > 0:
        quantity_snippet = f"{qty:,}"
        if extracted_raw.unit and extracted_raw.unit.strip():
            quantity_snippet += f" {extracted_raw.unit.strip()}"
        fields["quantity"] = ExtractedField(
            field_name="quantity",
            value=int(qty),
            source_snippet=quantity_snippet,
            confirmed=False,
        )

    unit = str(extracted_raw.unit or "").strip()
    if unit:
        fields["unit"] = ExtractedField(
            field_name="unit",
            value=unit,
            source_snippet=unit,
            confirmed=False,
            required=False,
        )

    moq = extracted_raw.moq
    if moq is not None and moq > 0:
        fields["moq"] = ExtractedField(
            field_name="moq",
            value=int(moq),
            source_snippet=f"MOQ: {moq:,}",
            confirmed=False,
        )

    price = extracted_raw.base_unit_price_vnd
    if price is not None and price > 0:
        fields["base_unit_price_vnd"] = ExtractedField(
            field_name="base_unit_price_vnd",
            value=int(price),
            source_snippet=f"Đơn giá: {price:,} VND",
            confirmed=False,
        )

    valid_day = extracted_raw.quote_valid_until_day
    if valid_day is not None and valid_day >= 0:
        fields["quote_valid_until_day"] = ExtractedField(
            field_name="quote_valid_until_day",
            value=int(valid_day),
            source_snippet=f"Hiệu lực: Ngày {valid_day}",
            confirmed=False,
        )

    if extracted_raw.spot_total_price_vnd is not None and extracted_raw.spot_total_price_vnd > 0:
        fields["spot_total_price_vnd"] = ExtractedField(
            field_name="spot_total_price_vnd",
            value=int(extracted_raw.spot_total_price_vnd),
            source_snippet=f"Giá trả ngay: {extracted_raw.spot_total_price_vnd:,} VND",
            confirmed=False,
            required=False,
        )

    if extracted_raw.shipping_fee_vnd is not None and extracted_raw.shipping_fee_vnd >= 0:
        fields["shipping_fee_vnd"] = ExtractedField(
            field_name="shipping_fee_vnd",
            value=int(extracted_raw.shipping_fee_vnd),
            source_snippet=f"Cước vận chuyển: {extracted_raw.shipping_fee_vnd:,} VND",
            confirmed=False,
            required=False,
        )

    if extracted_raw.tax_vnd is not None and extracted_raw.tax_vnd >= 0:
        fields["tax_vnd"] = ExtractedField(
            field_name="tax_vnd",
            value=int(extracted_raw.tax_vnd),
            source_snippet=f"Thuế/VAT: {extracted_raw.tax_vnd:,} VND",
            confirmed=False,
            required=False,
        )

    if extracted_raw.other_cost_vnd is not None and extracted_raw.other_cost_vnd >= 0:
        fields["other_cost_vnd"] = ExtractedField(
            field_name="other_cost_vnd",
            value=int(extracted_raw.other_cost_vnd),
            source_snippet=f"Chi phí khác: {extracted_raw.other_cost_vnd:,} VND",
            confirmed=False,
            required=False,
        )

    schedule_list = []
    for item in extracted_raw.payment_schedule:
        if item.amount_vnd > 0:
            schedule_list.append({
                "day": int(item.day),
                "amount_vnd": int(item.amount_vnd),
                "label": item.label or f"Đợt (Ngày {item.day})",
            })
    if schedule_list:
        schedule_list.sort(key=lambda x: x["day"])
        fields["payment_schedule"] = ExtractedField(
            field_name="payment_schedule",
            value=schedule_list,
            source_snippet=f"{len(schedule_list)} đợt thanh toán",
            confirmed=False,
        )

    # Đảm bảo tuyệt đối bất biến: Tất cả trường confirmed=False
    for f in fields.values():
        f.confirmed = False

    return fields


def extract_quote_hybrid(raw_text: str, document_name: str = "") -> QuoteExtractionResponse:
    """
    Trích xuất báo giá kết hợp 2 bước:
    - Bước 1: Regex / Rule-based (nhanh, chi phí 0đ).
    - Bước 2: Nếu thiếu trường bắt buộc (< 5 trường) và Gemini khả dụng, tự động gọi gateway.generate_structured() với QUOTE_EXTRACTION_PROMPT.
    - Mọi trường trả về đều có confirmed=False.
    """
    res = extract_quote_fields_rule_based(raw_text)
    res.document_name = document_name

    # Đếm số trường bắt buộc đã trích xuất được
    required_found = len([f for f in REQUIRED_QUOTE_FIELDS if f in res.fields])

    if required_found < 5 and gateway.api_key and gateway.client is not None:
        try:
            extracted_raw: RawImageQuoteExtraction = gateway.generate_structured(
                system_instruction=QUOTE_EXTRACTION_PROMPT,
                user_prompt=raw_text,
                response_schema=RawImageQuoteExtraction,
            )
            ai_fields = convert_raw_quote_to_fields(extracted_raw, default_snippet="AI trích xuất")
            for k, field_obj in ai_fields.items():
                if k not in res.fields or res.fields[k].value is None:
                    res.fields[k] = field_obj

            res.missing_required_fields = [f for f in REQUIRED_QUOTE_FIELDS if f not in res.fields]

            if "quantity" in res.fields and "base_unit_price_vnd" in res.fields and "payment_schedule" in res.fields:
                res.cross_check = cross_validate_quote(
                    quantity=res.fields["quantity"].value,
                    unit_price_vnd=res.fields["base_unit_price_vnd"].value,
                    payment_schedule=res.fields["payment_schedule"].value,
                )

            from backend.engines.clause_risks import evaluate_clause_risks
            res.clause_risks = evaluate_clause_risks(
                raw_text=raw_text,
                fields=res.fields,
                ai_risk_notes=extracted_raw.ai_risk_notes,
            )
        except Exception as exc:
            logger.warning("Gemini structured quote extraction fallback failed: %s", exc)

    # Đảm bảo tuyệt đối bất biến: Tất cả trường confirmed=False
    for f in res.fields.values():
        f.confirmed = False

    return res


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
