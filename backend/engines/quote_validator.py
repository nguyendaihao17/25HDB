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
    ClauseRisk,
    ExtractedField,
    QuoteAuditSummary,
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


def _parse_foreign_currency_and_amount(expr: str) -> Optional[tuple[str, float]]:
    """Nhận diện ngoại tệ CNY/RMB hoặc USD từ chuỗi giá (ví dụ '¥18.5', '18.5 CNY', '$2.4', '2.4 USD')."""
    if not expr:
        return None
    s = expr.strip()
    cny_prefix = re.match(r"^(?:¥|RMB|CNY)\s*([\d.,]+)$", s, re.IGNORECASE)
    cny_suffix = re.match(r"^([\d.,]+)\s*(?:¥|CNY|RMB|nhân dân tệ|tệ)\b", s, re.IGNORECASE)
    usd_prefix = re.match(r"^(?:\$|USD)\s*([\d.,]+)$", s, re.IGNORECASE)
    usd_suffix = re.match(r"^([\d.,]+)\s*(?:\$|USD|đô)\b", s, re.IGNORECASE)

    currency = None
    num_raw = None
    if cny_prefix:
        currency, num_raw = "CNY", cny_prefix.group(1)
    elif cny_suffix:
        currency, num_raw = "CNY", cny_suffix.group(1)
    elif usd_prefix:
        currency, num_raw = "USD", usd_prefix.group(1)
    elif usd_suffix:
        currency, num_raw = "USD", usd_suffix.group(1)
    if not currency or not num_raw:
        return None

    clean_num = num_raw.replace(",", ".") if num_raw.count(",") == 1 and "." not in num_raw else num_raw.replace(",", "")
    try:
        val = float(clean_num)
    except ValueError:
        return None
    if val <= 0:
        return None
    return currency, val


def _extract_exchange_rate_vnd(raw_text: str) -> Optional[int]:
    """Trích xuất tỷ giá quy đổi sang VND nếu được ghi rõ trong báo giá."""
    if not raw_text:
        return None
    norm = _strip_accents(raw_text)
    m_pair = re.search(
        r"(?:1\s*(?:CNY|RMB|USD|¥|\$|te)\s*=\s*|ty\s*gia(?:\s*(?:CNY|RMB|USD|te|do))?[:\s=]*)([\d.,]+)\s*(?:VND|vnd|d)?",
        norm,
        re.IGNORECASE,
    )
    if not m_pair:
        return None
    rate_val = parse_vnd_int(m_pair.group(1))
    if rate_val is not None and 500 <= rate_val <= 100_000:
        return rate_val
    return None


def _extract_price_tiers(raw_text: str, exchange_rate_vnd: Optional[int] = None) -> List[Dict[str, Any]]:
    """Trích xuất bảng giá bậc thang theo số lượng (MOQ tiers)."""
    tiers: List[Dict[str, Any]] = []
    if not raw_text:
        return tiers
    for line in raw_text.splitlines():
        ln = line.strip()
        if not ln:
            continue
        m_range = re.match(
            r"^(?:từ\s*)?(\d[\d.,]*)\s*(?:-|~|đến)\s*(\d[\d.,]*)\s*(?:cái|chiếc|hộp|sp|pcs|bộ|đơn vị)?\s*[:\-–]\s*(.+)$",
            ln,
            re.IGNORECASE,
        )
        m_open = re.match(
            r"^(?:>=|từ|trên)\s*(\d[\d.,]*)\s*\+?\s*(?:cái|chiếc|hộp|sp|pcs|bộ|đơn vị)?\s*[:\-–]\s*(.+)$",
            ln,
            re.IGNORECASE,
        )
        m_plus = re.match(
            r"^(\d[\d.,]*)\+\s*(?:cái|chiếc|hộp|sp|pcs|bộ|đơn vị)?\s*[:\-–]\s*(.+)$",
            ln,
            re.IGNORECASE,
        )
        min_q: Optional[int] = None
        max_q: Optional[int] = None
        price_part = ""
        if m_range:
            min_q = parse_vnd_int(m_range.group(1))
            max_q = parse_vnd_int(m_range.group(2))
            price_part = m_range.group(3).strip()
        elif m_open:
            min_q = parse_vnd_int(m_open.group(1))
            price_part = m_open.group(2).strip()
        elif m_plus:
            min_q = parse_vnd_int(m_plus.group(1))
            price_part = m_plus.group(2).strip()
        if min_q is None or min_q <= 0 or not price_part:
            continue

        price_token = re.split(r"[/|;]", price_part)[0].strip()
        foreign = _parse_foreign_currency_and_amount(price_token)
        if foreign:
            curr, f_val = foreign
            tier_obj: Dict[str, Any] = {
                "min_qty": min_q,
                "max_qty": max_q,
                "unit_price": f_val,
                "currency": curr,
            }
            if exchange_rate_vnd:
                tier_obj["unit_price_vnd"] = int(round(f_val * exchange_rate_vnd))
            tiers.append(tier_obj)
            continue

        vnd_val = parse_vietnamese_currency_vnd(price_token)
        if vnd_val is not None and vnd_val > 0:
            tiers.append({
                "min_qty": min_q,
                "max_qty": max_q,
                "unit_price": vnd_val,
                "unit_price_vnd": vnd_val,
                "currency": "VND",
            })
    return tiers


def build_few_shot_prompt_suffix(few_shot_examples: Optional[List[Dict[str, Any]]]) -> str:
    """Xây dựng ví dụ few-shot an toàn từ lịch sử telemetry sửa lỗi của người dùng."""
    if not few_shot_examples:
        return ""
    lines: List[str] = []
    for idx, ex in enumerate(few_shot_examples[:3], start=1):
        if not isinstance(ex, dict):
            continue
        try:
            ai_raw = ex.get("ai_suggested_json")
            user_raw = ex.get("user_confirmed_json")
            if isinstance(ai_raw, str) and isinstance(user_raw, str):
                if detect_prompt_injection(ai_raw) or detect_prompt_injection(user_raw):
                    continue
                ai_obj = json.loads(ai_raw)
                user_obj = json.loads(user_raw)
                diffs = []
                for k, u_val in user_obj.items():
                    if ai_obj.get(k) != u_val and u_val is not None:
                        diffs.append(f"{k}: AI={ai_obj.get(k)!r} -> Chuẩn={u_val!r}")
                if diffs:
                    lines.append(f"- Ví dụ sửa lỗi #{idx}: " + "; ".join(diffs[:4]))
            elif ex.get("field") and "user_value" in ex:
                snippet = f"- Ví dụ sửa lỗi #{idx}: trường {ex.get('field')} (AI={ex.get('ai_value')!r} -> Chuẩn={ex.get('user_value')!r})"
                if not detect_prompt_injection(snippet):
                    lines.append(snippet)
        except Exception:
            continue
    if not lines:
        return ""
    return (
        "\n\n<vi_du_hieu_chinh_telemetry>\n"
        "Các lỗi bóc tách người dùng hay sửa gần đây (tránh lặp lại):\n"
        + "\n".join(lines)
        + "\n</vi_du_hieu_chinh_telemetry>"
    )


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

    lines = raw_text.replace("\t", "\n").splitlines()
    for line in lines:
        line_clean = line.strip()
        if not line_clean:
            continue

        # --- 1. Giá trả ngay (spot_total_price_vnd) ---
        # Hỗ trợ cả dòng riêng ("Giá 60.000.000 VND nếu trả ngay") lẫn trong ngoặc cạnh Đơn giá ("Đơn giá: 65.000 VND (Giá trả ngay 1 lần: 60.000.000 VND)")
        if re.search(r"(?:trả ngay|thanh toán ngay)", line_clean, re.IGNORECASE):
            spot_after = re.search(
                r"(?:trả ngay|thanh toán ngay)(?:\s*\d+\s*lần)?[^:\d\n]*[:\s]*([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ)?)",
                line_clean,
                re.IGNORECASE,
            )
            spot_before = re.search(
                r"([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ)?)\s*(?:nếu\s+)?(?:trả ngay|thanh toán ngay)",
                line_clean,
                re.IGNORECASE,
            )
            raw_spot_expr = (
                spot_after.group(1) if spot_after and re.search(r"\d", spot_after.group(1))
                else (spot_before.group(1) if spot_before else None)
            )
            if raw_spot_expr:
                spot_val = parse_vietnamese_currency_vnd(raw_spot_expr)
                if spot_val is not None and spot_val > 0:
                    fields["spot_total_price_vnd"] = ExtractedField(
                        field_name="spot_total_price_vnd",
                        value=spot_val,
                        source_snippet=line_clean,
                        required=False,
                    )
            if not re.match(r"^(?:Đơn giá|Giá/đơn vị)\b", line_clean, re.IGNORECASE):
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
        sku_match = re.match(
            r"^(?:Mã\s*SP|Mã\s*hàng(?:\s*\(SKU\))?|SKU|Mã sản phẩm)[:\s]*([A-Za-z0-9\-_]+)",
            line_clean,
            re.IGNORECASE,
        )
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

        # --- 8b. Cước vận chuyển / Thuế VAT / Chi phí khác (hỗ trợ nhiều mục phân tách bởi '|') ---
        segments = [seg.strip() for seg in line_clean.split("|") if seg.strip()]
        matched_surcharge = False
        for seg in segments:
            if re.search(r"\b(?:freeship|free\s*ship|miễn\s*phí\s*(?:vận chuyển|giao hàng|ship))\b", seg, re.IGNORECASE):
                fields["shipping_fee_vnd"] = ExtractedField(
                    field_name="shipping_fee_vnd",
                    value=0,
                    source_snippet=seg,
                    required=False,
                )
                matched_surcharge = True

            ship_m = re.search(
                r"(?:cước vận chuyển|phí vận chuyển|vận chuyển nội địa|phí giao hàng|phí ship)[^:\d\n]*[:\s]*([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ)?)(?!\s*%)",
                seg,
                re.IGNORECASE,
            )
            if ship_m:
                s_val = parse_vietnamese_currency_vnd(ship_m.group(1))
                if s_val is not None and s_val >= 0:
                    fields["shipping_fee_vnd"] = ExtractedField(
                        field_name="shipping_fee_vnd",
                        value=s_val,
                        source_snippet=seg,
                        required=False,
                    )
                    matched_surcharge = True

            vat_m = re.search(
                r"(?:thuế\s*vat|thuế\s*gtgt|tiền thuế gtgt|tiền thuế vat|\bvat\b)[^:\d\n]*[:\s]*([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ)?)(?!\s*%)",
                seg,
                re.IGNORECASE,
            )
            if vat_m:
                v_val = parse_vietnamese_currency_vnd(vat_m.group(1))
                if v_val is not None and v_val >= 0:
                    fields["tax_vnd"] = ExtractedField(
                        field_name="tax_vnd",
                        value=v_val,
                        source_snippet=seg,
                        required=False,
                    )
                    matched_surcharge = True

            other_m = re.search(
                r"(?:chi phí khác|phụ phí khác|phí bốc xếp)[^:\d\n]*[:\s]*([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ)?)(?!\s*%)",
                seg,
                re.IGNORECASE,
            )
            if other_m:
                o_val = parse_vietnamese_currency_vnd(other_m.group(1))
                if o_val is not None and o_val >= 0:
                    fields["other_cost_vnd"] = ExtractedField(
                        field_name="other_cost_vnd",
                        value=o_val,
                        source_snippet=seg,
                        required=False,
                    )
                    matched_surcharge = True

        if matched_surcharge:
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
            r"cọc(?:\s*ngày\s*(\d+))?[:\s]*([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ))(?:\s*ngày\s*(\d+))?",
            raw_text,
            re.IGNORECASE,
        )
        if dep_match:
            d_amt = parse_vietnamese_currency_vnd(dep_match.group(2))
            d_day = int(dep_match.group(1) or dep_match.group(3) or 0)
            if d_amt is not None and d_amt > 0:
                schedule.append({"day": d_day, "amount_vnd": d_amt, "label": f"Cọc ngày {d_day}"})

        rem_match = re.search(
            r"(?:còn lại|đợt\s*2)\s*([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ)).*?(?:sau\s*(\d+)\s*ngày|ngày\s*(\d+))",
            raw_text,
            re.IGNORECASE,
        )
        if not rem_match:
            rem_match_alt = re.search(
                r"(?:còn lại|thanh toán|tất toán|đợt\s*2)\s*(?:sau\s*(\d+)\s*ngày|ngày\s*(\d+))[:\s]*([\d.,]+\s*(?:k|nghìn|ngàn|cành|lít|tr(?:iệu)?|củ|tỷ|tỏi|VND|đồng|đ))",
                raw_text,
                re.IGNORECASE,
            )
            if rem_match_alt:
                r_amt = parse_vietnamese_currency_vnd(rem_match_alt.group(3))
                r_day = int(rem_match_alt.group(1) or rem_match_alt.group(2) or 14)
                if r_amt is not None and r_amt > 0:
                    schedule.append({"day": r_day, "amount_vnd": r_amt, "label": f"Còn lại (Ngày {r_day})"})
        else:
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

    # --- 9b. Nhận diện ngoại tệ (CNY/USD), tỷ giá, Incoterms và bậc thang giá (price_tiers) ---
    detected_rate = _extract_exchange_rate_vnd(raw_text)
    if detected_rate is not None:
        fields["exchange_rate_to_vnd"] = ExtractedField(
            field_name="exchange_rate_to_vnd",
            value=detected_rate,
            source_snippet=f"Tỷ giá: {detected_rate:,} VND",
            required=False,
        )

    inco_match = re.search(r"\b(EXW|FOB|CIF|DDP|DAP)\b", raw_text, re.IGNORECASE)
    if inco_match:
        fields["incoterms"] = ExtractedField(
            field_name="incoterms",
            value=inco_match.group(1).upper(),
            source_snippet=inco_match.group(0),
            required=False,
        )

    foreign_price_match = re.search(
        r"(?:đơn\s*giá|giá(?:/đơn\s*vị)?|price)[:\s]*((?:¥|RMB|CNY|\$|USD)\s*[\d.,]+|[\d.,]+\s*(?:¥|CNY|RMB|USD|tệ|nhân dân tệ|đô))",
        raw_text,
        re.IGNORECASE,
    )
    if foreign_price_match:
        parsed_fx = _parse_foreign_currency_and_amount(foreign_price_match.group(1))
        if parsed_fx:
            fx_curr, fx_amt = parsed_fx
            fields["currency"] = ExtractedField(
                field_name="currency",
                value=fx_curr,
                source_snippet=foreign_price_match.group(0).strip(),
                required=False,
            )
            if detected_rate is not None and "base_unit_price_vnd" not in fields:
                converted_vnd = int(round(fx_amt * detected_rate))
                if converted_vnd > 0:
                    fields["base_unit_price_vnd"] = ExtractedField(
                        field_name="base_unit_price_vnd",
                        value=converted_vnd,
                        source_snippet=f"{foreign_price_match.group(1).strip()} x {detected_rate:,} = {converted_vnd:,} VND",
                    )

    tiers = _extract_price_tiers(raw_text, exchange_rate_vnd=detected_rate)
    if tiers:
        fields["price_tiers"] = ExtractedField(
            field_name="price_tiers",
            value=tiers,
            source_snippet=f"{len(tiers)} bậc thang giá",
            required=False,
        )
        if "currency" not in fields and tiers[0].get("currency") in ("CNY", "USD"):
            fields["currency"] = ExtractedField(
                field_name="currency",
                value=tiers[0]["currency"],
                source_snippet=f"Tiền tệ bảng giá: {tiers[0]['currency']}",
                required=False,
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
    audit_summary = compute_quote_audit_summary(
        fields=fields,
        cross_check=cross_check,
        clause_risks=clause_risks,
        raw_text=raw_text,
    )

    return QuoteExtractionResponse(
        document_name="",
        extraction_mode="rule_based",
        security_warnings=security_warnings,
        fields=fields,
        missing_required_fields=missing,
        cross_check=cross_check,
        clause_risks=clause_risks,
        audit_summary=audit_summary,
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

    supplier_name = str(getattr(extracted_raw, "supplier_name", "") or "").strip()
    if supplier_name:
        fields["supplier_name"] = ExtractedField(
            field_name="supplier_name",
            value=supplier_name,
            source_snippet=supplier_name,
            confirmed=False,
            required=False,
        )

    currency = str(getattr(extracted_raw, "currency", "") or "").strip().upper()
    if currency in ("CNY", "USD", "VND") and currency != "VND":
        fields["currency"] = ExtractedField(
            field_name="currency",
            value=currency,
            source_snippet=f"Tiền tệ: {currency}",
            confirmed=False,
            required=False,
        )

    ex_rate = getattr(extracted_raw, "exchange_rate_to_vnd", None)
    if ex_rate is not None and int(ex_rate) > 0:
        fields["exchange_rate_to_vnd"] = ExtractedField(
            field_name="exchange_rate_to_vnd",
            value=int(ex_rate),
            source_snippet=f"Tỷ giá: {int(ex_rate):,} VND",
            confirmed=False,
            required=False,
        )

    incoterms = str(getattr(extracted_raw, "incoterms", "") or "").strip().upper()
    if incoterms:
        fields["incoterms"] = ExtractedField(
            field_name="incoterms",
            value=incoterms,
            source_snippet=f"Incoterms: {incoterms}",
            confirmed=False,
            required=False,
        )

    price_tiers = getattr(extracted_raw, "price_tiers", None)
    if isinstance(price_tiers, list) and price_tiers:
        fields["price_tiers"] = ExtractedField(
            field_name="price_tiers",
            value=[tier.model_dump() if hasattr(tier, "model_dump") else tier for tier in price_tiers],
            source_snippet=f"{len(price_tiers)} bậc thang giá",
            confirmed=False,
            required=False,
        )

    line_items = getattr(extracted_raw, "line_items", None)
    if isinstance(line_items, list) and line_items:
        fields["line_items"] = ExtractedField(
            field_name="line_items",
            value=[item.model_dump() if hasattr(item, "model_dump") else item for item in line_items],
            source_snippet=f"{len(line_items)} dòng sản phẩm",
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


def extract_quote_hybrid(
    raw_text: str,
    document_name: str = "",
    few_shot_examples: Optional[List[Dict[str, Any]]] = None,
) -> QuoteExtractionResponse:
    """
    Trích xuất báo giá kết hợp 2 bước:
    - Bước 1: Regex / Rule-based (nhanh, chi phí 0đ).
    - Bước 2: Nếu thiếu trường bắt buộc (< 5 trường) và Gemini khả dụng, tự động gọi gateway.generate_structured() với QUOTE_EXTRACTION_PROMPT (kèm few_shot_examples từ extraction_telemetry nếu có).
    - Mọi trường trả về đều có confirmed=False.
    """
    res = extract_quote_fields_rule_based(raw_text)
    res.document_name = document_name

    # Đếm số trường bắt buộc đã trích xuất được
    required_found = len([f for f in REQUIRED_QUOTE_FIELDS if f in res.fields])

    if required_found < 5 and not res.security_warnings and gateway.api_key and gateway.client is not None:
        try:
            sys_prompt = QUOTE_EXTRACTION_PROMPT + build_few_shot_prompt_suffix(few_shot_examples)
            extracted_raw: RawImageQuoteExtraction = gateway.generate_structured(
                system_instruction=sys_prompt,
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
            res.extraction_mode = "hybrid_ai"
        except Exception as exc:
            logger.warning("Gemini structured quote extraction fallback failed: %s", exc)

    # Đảm bảo tuyệt đối bất biến: Tất cả trường confirmed=False
    for f in res.fields.values():
        f.confirmed = False

    res.audit_summary = compute_quote_audit_summary(
        fields=res.fields,
        cross_check=res.cross_check,
        clause_risks=res.clause_risks,
        raw_text=raw_text,
    )

    return res


def _detect_supplier_name(raw_text: str) -> Optional[str]:
    if not raw_text:
        return None
    for line in raw_text.splitlines()[:8]:
        clean = line.strip()
        if not clean:
            continue
        m_sup = re.search(
            r"(?:nhà cung cấp|ncc|đơn vị cung cấp)\s*[:\-]\s*([^\n(|]+)",
            clean,
            re.IGNORECASE,
        )
        if m_sup:
            candidate = m_sup.group(1).strip(" :-–—")
            if 3 <= len(candidate) <= 80:
                return candidate
        m_header = re.search(r"BÁO GIÁ(?:\s+(?:CỦA|TỪ))?\s+([^\n(|]+)", clean, re.IGNORECASE)
        if m_header:
            candidate = m_header.group(1).strip(" :-–—")
            if 3 <= len(candidate) <= 80:
                return candidate
    return None


def compute_quote_audit_summary(
    fields: Dict[str, ExtractedField],
    cross_check: Optional[QuoteCrossCheckResult],
    clause_risks: Optional[List[ClauseRisk]] = None,
    raw_text: str = "",
) -> QuoteAuditSummary:
    """
    Tổng hợp phân tích tài chính & rủi ro báo giá chuyên sâu:
    100% tính toán tất định bằng số nguyên VND, không bịa số ngoài văn bản trích xuất.
    """
    def _int_val(key: str) -> int:
        f = fields.get(key)
        if not f or f.value is None or f.value == "":
            return 0
        try:
            return max(0, int(f.value))
        except (TypeError, ValueError):
            return 0

    qty = _int_val("quantity")
    unit_price = _int_val("base_unit_price_vnd")
    shipping = _int_val("shipping_fee_vnd")
    tax = _int_val("tax_vnd")
    other = _int_val("other_cost_vnd")
    spot_total = _int_val("spot_total_price_vnd")

    merchandise_total = qty * unit_price if qty > 0 and unit_price > 0 else 0
    surcharge_total = shipping + tax + other
    total_landed = merchandise_total + surcharge_total
    effective_unit_landed = (total_landed // qty) if qty > 0 and total_landed > 0 else unit_price
    hidden_surcharge_pct = (
        round((surcharge_total * 100.0) / merchandise_total, 2)
        if merchandise_total > 0 and surcharge_total > 0
        else 0.0
    )

    spot_spread_vnd: Optional[int] = None
    spot_spread_pct: Optional[float] = None
    if spot_total > 0 and merchandise_total > 0:
        reference_total = total_landed if total_landed > merchandise_total else merchandise_total
        spot_spread_vnd = reference_total - spot_total
        spot_spread_pct = round((spot_spread_vnd * 100.0) / spot_total, 2)

    day0_upfront_pct: Optional[float] = None
    sched_field = fields.get("payment_schedule")
    sched_items = getattr(sched_field, "value", None) if sched_field else None
    if isinstance(sched_items, list) and len(sched_items) > 0:
        sched_sum = sum(max(0, int(item.get("amount_vnd", 0) or 0)) for item in sched_items if isinstance(item, dict))
        day0_sum = sum(
            max(0, int(item.get("amount_vnd", 0) or 0))
            for item in sched_items
            if isinstance(item, dict) and int(item.get("day", 0) or 0) == 0
        )
        if sched_sum > 0:
            day0_upfront_pct = round((day0_sum * 100.0) / sched_sum, 1)

    risks = clause_risks or []
    risk_score = 0
    for r in risks:
        sev = getattr(r, "severity", "warning")
        if sev == "high":
            risk_score += 25
        elif sev == "warning":
            risk_score += 12
        else:
            risk_score += 5

    missing_req = [f for f in REQUIRED_QUOTE_FIELDS if f not in fields]
    risk_score += len(missing_req) * 8

    if cross_check is not None and not cross_check.is_consistent:
        risk_score += 20
    if day0_upfront_pct is not None and day0_upfront_pct >= 70.0:
        risk_score += 15
    if hidden_surcharge_pct >= 12.0:
        risk_score += 10

    risk_score = min(100, risk_score)

    if len(missing_req) >= 4:
        verdict = "THIẾU DỮ LIỆU"
    elif risk_score >= 45 or any(getattr(r, "severity", "") == "high" for r in risks):
        verdict = "RỦI RO CAO"
    elif risk_score >= 20:
        verdict = "CẦN ĐÀM PHÁN"
    else:
        verdict = "AN TOÀN"

    actions: List[str] = []
    if cross_check is not None and not cross_check.is_consistent:
        diff = abs(cross_check.discrepancy_vnd or 0)
        actions.append(
            f"Yêu cầu nhà cung cấp giải trình khoản lệch {diff:,} VND giữa tổng tiền hàng và tổng lịch trả các đợt."
        )
    if spot_spread_vnd is not None and spot_spread_vnd > 0:
        actions.append(
            f"Trả chậm đội chi phí thêm {spot_spread_vnd:,} VND (+{spot_spread_pct}%) so với giá trả ngay — cân đối trong MORPHOS xem có nên vay ngắn hạn trả ngay."
        )
    if day0_upfront_pct is not None and day0_upfront_pct >= 50.0:
        actions.append(
            f"Tỷ lệ ứng trước Ngày 0 đang ở mức {day0_upfront_pct:.0f}% — đề xuất đàm phán giảm cọc xuống 30% và dời phần còn lại sau khi nghiệm thu."
        )
    for r in risks[:3]:
        if getattr(r, "code", "") in {"VAT_NOT_MENTIONED", "SHIPPING_NOT_MENTIONED", "NO_WARRANTY_OR_RETURN"}:
            actions.append(f"Bổ sung văn bản xác nhận: {r.message}")
    if not actions:
        actions.append("Cấu trúc báo giá tương đối minh bạch. Duyệt từng trường và đẩy sang MORPHOS để kiểm tra dòng tiền.")

    return QuoteAuditSummary(
        merchandise_total_vnd=merchandise_total,
        surcharge_total_vnd=surcharge_total,
        total_landed_cost_vnd=total_landed,
        effective_unit_landed_cost_vnd=effective_unit_landed,
        hidden_surcharge_pct=hidden_surcharge_pct,
        spot_vs_installment_spread_vnd=spot_spread_vnd,
        spot_vs_installment_spread_pct=spot_spread_pct,
        day0_upfront_pct=day0_upfront_pct,
        risk_score=risk_score,
        audit_verdict=verdict,
        detected_supplier_name=_detect_supplier_name(raw_text),
        action_items=actions[:5],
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


def build_quote_deep_audit(
    req: Any,
    business_context: Optional[Dict[str, Any]] = None,
    ai_gateway: Optional[Any] = None,
) -> Dict[str, Any]:
    """
    Kiểm toán chuyên sâu báo giá & sinh 3 kịch bản đàm phán thực chiến (Zalo/Email).
    Toàn bộ con số VND tính toán tất định; Gemini (nếu bật) làm giàu lập luận & câu chữ đàm phán.
    """
    from backend.engines.clause_risks import evaluate_clause_risks

    qty = max(1, int(getattr(req, "quantity", 1) or 1))
    unit_price = max(0, int(getattr(req, "base_unit_price_vnd", 0) or 0))
    ship = max(0, int(getattr(req, "shipping_fee_vnd", 0) or 0))
    tax = max(0, int(getattr(req, "tax_vnd", 0) or 0))
    other = max(0, int(getattr(req, "other_cost_vnd", 0) or 0))
    spot = getattr(req, "spot_total_price_vnd", None)
    raw_text = str(getattr(req, "raw_text", "") or "")
    supplier = str(getattr(req, "supplier_name", None) or _detect_supplier_name(raw_text) or "Quý Đối tác / Xưởng")
    product_name = str(getattr(req, "product_name", "") or getattr(req, "sku", "") or "lô hàng")
    sched_items = [
        {"day": int(getattr(p, "day", 0)), "amount_vnd": int(getattr(p, "amount_vnd", 0)), "label": getattr(p, "label", "")}
        for p in (getattr(req, "payment_schedule", None) or [])
    ]

    pseudo_fields: Dict[str, ExtractedField] = {
        "quantity": ExtractedField(field_name="quantity", value=qty),
        "base_unit_price_vnd": ExtractedField(field_name="base_unit_price_vnd", value=unit_price),
        "shipping_fee_vnd": ExtractedField(field_name="shipping_fee_vnd", value=ship, required=False),
        "tax_vnd": ExtractedField(field_name="tax_vnd", value=tax, required=False),
        "other_cost_vnd": ExtractedField(field_name="other_cost_vnd", value=other, required=False),
        "payment_schedule": ExtractedField(field_name="payment_schedule", value=sched_items),
    }
    if spot is not None and int(spot) > 0:
        pseudo_fields["spot_total_price_vnd"] = ExtractedField(field_name="spot_total_price_vnd", value=int(spot), required=False)
    valid_day = getattr(req, "quote_valid_until_day", None)
    if valid_day is not None:
        pseudo_fields["quote_valid_until_day"] = ExtractedField(field_name="quote_valid_until_day", value=int(valid_day))

    cross_check = cross_validate_quote(qty, unit_price, sched_items) if sched_items else None
    clause_risks = evaluate_clause_risks(raw_text, pseudo_fields)
    summary = compute_quote_audit_summary(pseudo_fields, cross_check, clause_risks, raw_text=raw_text)

    ctx = business_context or {}
    init_cash = int(ctx.get("initial_cash_vnd", 50_000_000) or 50_000_000)
    min_reserve = int(ctx.get("min_reserve_vnd", 10_000_000) or 10_000_000)
    safe_day0_cap = max(0, init_cash - min_reserve)

    day0_required = sum(item["amount_vnd"] for item in sched_items if item["day"] == 0)
    hidden_findings: List[str] = list(summary.action_items)
    if day0_required > safe_day0_cap:
        deficit = day0_required - safe_day0_cap
        hidden_findings.insert(
            0,
            f"CẢNH BÁO THANH KHOẢN: Khoản cọc Ngày 0 ({day0_required:,} VND) vượt hạn mức tiền mặt khả dụng ({safe_day0_cap:,} VND) tới {deficit:,} VND."
        )

    half_qty = max(1, qty // 2)
    target_deposit = max(1, min(day0_required or summary.total_landed_cost_vnd // 2, (summary.total_landed_cost_vnd * 30) // 100))
    target_spot_offer = int(summary.total_landed_cost_vnd * 94 // 100)

    scripts = [
        {
            "script_id": "DEFER_AND_REDUCE_DEPOSIT",
            "title": "Kịch bản 1 — Giảm cọc Ngày 0 xuống 30% & Giữ nguyên đơn giá",
            "goal": "Bảo vệ tiền mặt trong 14 ngày đầu trước khi tiền sàn về",
            "message_text": (
                f"Chào {supplier}, bên mình chốt nhập {qty:,} {product_name} theo đơn giá {unit_price:,} VND. "
                f"Để tối ưu quy trình giải ngân lô đầu, bên mình đề xuất đặt cọc {target_deposit:,} VND (~30%) tại Ngày 0, "
                f"70% còn lại tất toán ngay sau khi kiểm phẩm nhập kho (Ngày 18–21). Nếu anh/chị xác nhận điều khoản đổi trả hàng lỗi và VAT/giao nhận bằng văn bản, bên mình lên đơn ngay hôm nay."
            ),
        },
        {
            "script_id": "SPLIT_BATCH_KEEP_MOQ",
            "title": "Kịch bản 2 — Chia 2 đợt giao hàng (giữ đơn giá MOQ cả lô)",
            "goal": "Giảm 50% áp lực vốn & tránh tồn kho chết",
            "message_text": (
                f"Chào {supplier}, bên mình cam kết lấy đủ tổng {qty:,} {product_name} trong tháng này với giá {unit_price:,} VND, "
                f"nhưng xin phép giao làm 2 đợt ({half_qty:,} sản phẩm/đợt cách nhau 21 ngày) để phù hợp công suất kho. Thanh toán theo từng đợt giao thực tế."
            ),
        },
        {
            "script_id": "SPOT_DISCOUNT_OFFER",
            "title": "Kịch bản 3 — Đề xuất chiết khấu trả ngay (-6%)",
            "goal": "Ép chi phí về kho xuống mức tối ưu nếu cân đối được vốn",
            "message_text": (
                f"Chào {supplier}, nếu bên anh/chị hỗ trợ mức tổng thanh toán trọn gói {target_spot_offer:,} VND (bao gồm giao nhận và hóa đơn VAT), "
                f"bên mình cân đối chuyển khoản thanh toán gọn 1 lần sau nghiệm thu kiểm hàng."
            ),
        },
    ]

    det_summary = (
        f"Báo giá từ {supplier} có tổng tiền hàng {summary.merchandise_total_vnd:,} VND, phụ phí {summary.surcharge_total_vnd:,} VND "
        f"(giá về kho thực ~{summary.effective_unit_landed_cost_vnd:,} VND/đv, điểm rủi ro {summary.risk_score}/100 — mức {summary.audit_verdict}). "
        + (f"Tiền mặt khả dụng hiện có {safe_day0_cap:,} VND so với cọc Ngày 0 {day0_required:,} VND." if day0_required > 0 else "")
    )

    mode = "deterministic"
    final_summary = det_summary
    if ai_gateway and getattr(ai_gateway, "client", None) and getattr(ai_gateway, "api_key", None):
        try:
            prompt = (
                "Bạn là Chuyên gia Kiểm toán Hợp đồng & Thu mua TMĐT Việt Nam. "
                "Dựa TUYỆT ĐỐI vào dữ liệu đã tính toán dưới đây (tuyệt đối không bịa số ngoài dữ liệu), viết nhận định kiểm toán súc tích 120–160 chữ bằng tiếng Việt "
                "chỉ rõ: 1) Đánh giá tổng thể giá về kho & độ an toàn thanh khoản; 2) Rủi ro hợp đồng cần chặn ngay; 3) Kịch bản đàm phán tối ưu nhất nên chọn.\n\n"
                f"NCC: {supplier} | Sản phẩm: {product_name} | SL: {qty:,} | Đơn giá: {unit_price:,} VND | Giá về kho thực/đv: {summary.effective_unit_landed_cost_vnd:,} VND\n"
                f"Tổng về kho: {summary.total_landed_cost_vnd:,} VND | Điểm rủi ro: {summary.risk_score}/100 ({summary.audit_verdict})\n"
                f"Vốn khả dụng DN: {safe_day0_cap:,} VND | Cần cọc Ngày 0: {day0_required:,} VND\n"
                f"Các cảnh báo phát hiện: {'; '.join(hidden_findings)}"
            )
            generated = ai_gateway.generate_text(prompt=prompt, temperature=0.2)
            if generated and generated.strip():
                final_summary = generated.strip()
                mode = "gemini_live"
        except Exception as exc:
            logger.warning("Fallback Quote Deep Audit deterministic: %s", exc)

    return {
        "mode": mode,
        "verdict": summary.audit_verdict,
        "risk_score": summary.risk_score,
        "executive_summary": final_summary,
        "hidden_cost_findings": hidden_findings,
        "negotiation_scripts": scripts,
    }
