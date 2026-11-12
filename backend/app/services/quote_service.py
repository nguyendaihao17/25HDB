"""
Dịch vụ Trích xuất Báo giá (Quote Intelligence Service)
Thực hiện trích xuất thực thể theo JSON Schema, bóc tách đoạn trích nguồn (source_snippet)
và bắt buộc quy trình Human-in-the-loop (confirmed=False).
"""

import re
from typing import Dict, Any, List, Optional
from backend.app.models.schemas import ExtractedField, QuoteExtractionResponse
from backend.app.core.security import detect_prompt_injection


def extract_quote_fields_rule_based(raw_text: str, document_name: str = "quote.txt") -> QuoteExtractionResponse:
    """Bộ trích xuất cục bộ bằng quy tắc kết hợp kiểm tra an toàn."""
    security_warnings = detect_prompt_injection(raw_text)
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    extracted: Dict[str, ExtractedField] = {}

    def find_line(pattern: str) -> Optional[re.Match]:
        for ln in lines:
            m = re.search(pattern, ln, flags=re.IGNORECASE)
            if m:
                return m
        return None

    # 1. Mã SKU
    m_sku = find_line(r"(?:SKU|Mã\s*SP|Mã\s*hàng)\s*[:\-]?\s*([A-Z0-9\-_]+)")
    if m_sku:
        extracted["sku"] = ExtractedField(
            field_name="sku",
            value=m_sku.group(1).upper(),
            source_snippet=m_sku.string,
            confirmed=False,
            required=True
        )
    else:
        extracted["sku"] = ExtractedField(
            field_name="sku",
            value=None,
            source_snippet="Không tìm thấy mã SKU trong văn bản",
            confirmed=False,
            required=True
        )

    # 2. Tên sản phẩm
    m_name = find_line(r"(?:Sản\s*phẩm|Mặt\s*hàng|Tên\s*hàng)\s*[:\-]?\s*(.+)")
    if m_name:
        extracted["product_name"] = ExtractedField(
            field_name="product_name",
            value=m_name.group(1).strip(),
            source_snippet=m_name.string,
            confirmed=False,
            required=True
        )
    else:
        extracted["product_name"] = ExtractedField(
            field_name="product_name",
            value="Hộp bao bì TMĐT",
            source_snippet=lines[0] if lines else "Mặc định",
            confirmed=False,
            required=True
        )

    # 3. Số lượng đặt (Quantity)
    m_qty = find_line(r"(?:Số\s*lượng(?:\s*đặt)?|SL)\s*[:\-]?\s*([\d\.,]+)\s*(hộp|cái|thùng|chiếc)?")
    if m_qty:
        qty_val = int(re.sub(r"[^\d]", "", m_qty.group(1)))
        unit_val = (m_qty.group(2) or "hộp").strip()
        extracted["quantity"] = ExtractedField(
            field_name="quantity",
            value=qty_val,
            source_snippet=m_qty.string,
            confirmed=False,
            required=True
        )
        extracted["unit"] = ExtractedField(
            field_name="unit",
            value=unit_val,
            source_snippet=m_qty.string,
            confirmed=False,
            required=False
        )
    else:
        extracted["quantity"] = ExtractedField(
            field_name="quantity",
            value=None,
            source_snippet="Không tìm thấy số lượng đặt",
            confirmed=False,
            required=True
        )
        extracted["unit"] = ExtractedField(
            field_name="unit",
            value="hộp",
            source_snippet="Mặc định",
            confirmed=False,
            required=False
        )

    # 4. MOQ
    m_moq = find_line(r"(?:MOQ|Số\s*lượng\s*tối\s*thiểu)\s*[:\-]?\s*([\d\.,]+)")
    if m_moq:
        moq_val = int(re.sub(r"[^\d]", "", m_moq.group(1)))
        extracted["moq"] = ExtractedField(
            field_name="moq",
            value=moq_val,
            source_snippet=m_moq.string,
            confirmed=False,
            required=True
        )
    else:
        extracted["moq"] = ExtractedField(
            field_name="moq",
            value=None,
            source_snippet="Không tìm thấy MOQ",
            confirmed=False,
            required=True
        )

    # 5. Đơn giá cơ sở (Unit Price VND)
    m_price = find_line(r"(?:Đơn\s*giá|Giá\s*bán)\s*[:\-]?\s*([\d\.,]+)\s*(?:đồng|VND|đ)")
    if m_price:
        price_val = int(re.sub(r"[^\d]", "", m_price.group(1)))
        extracted["base_unit_price_vnd"] = ExtractedField(
            field_name="base_unit_price_vnd",
            value=price_val,
            source_snippet=m_price.string,
            confirmed=False,
            required=True,
            unit_or_currency="VND"
        )
    else:
        extracted["base_unit_price_vnd"] = ExtractedField(
            field_name="base_unit_price_vnd",
            value=None,
            source_snippet="Không tìm thấy đơn giá",
            confirmed=False,
            required=True,
            unit_or_currency="VND"
        )

    # 6. Thời hạn hiệu lực báo giá
    m_valid = find_line(r"(?:Hiệu\s*lực\s*báo\s*giá|Thời\s*hạn\s*báo\s*giá)\s*[:\-]?\s*(?:ngày\s*)?(\d+)")
    if m_valid:
        extracted["quote_valid_until_day"] = ExtractedField(
            field_name="quote_valid_until_day",
            value=int(m_valid.group(1)),
            source_snippet=m_valid.string,
            confirmed=False,
            required=True
        )
    else:
        extracted["quote_valid_until_day"] = ExtractedField(
            field_name="quote_valid_until_day",
            value=None,
            source_snippet="Không nêu thời hạn hiệu lực",
            confirmed=False,
            required=True
        )

    # 7. Lịch thanh toán
    schedule_items = []
    schedule_snips = []
    for ln in lines:
        m_sched = re.search(
            r"(?:Đợt\s*\d+.*?)?[Nn]gày\s*(\d+)\s*[:\-]?\s*(?:thanh\s*toán\s*|trả\s*)?([\d\.,]+)\s*(triệu\s*đồng|triệu|đồng|VND)",
            ln,
            flags=re.IGNORECASE
        )
        if m_sched:
            day_num = int(m_sched.group(1))
            raw_num = float(m_sched.group(2).replace(".", "").replace(",", "."))
            unit_str = m_sched.group(3).lower()
            if "triệu" in unit_str:
                amt = int(round(raw_num * 1_000_000))
            else:
                amt = int(round(int(re.sub(r"[^\d]", "", m_sched.group(2)))))
            schedule_items.append({"day": day_num, "amount_vnd": amt, "label": f"Thanh toán ngày {day_num}"})
            schedule_snips.append(ln)

    extracted["payment_schedule"] = ExtractedField(
        field_name="payment_schedule",
        value=schedule_items,
        source_snippet=" | ".join(schedule_snips) if schedule_snips else "Không tìm thấy lịch thanh toán chi tiết",
        confirmed=False,
        required=True
    )

    missing = [
        k for k, v in extracted.items()
        if v.required and (v.value is None or v.value == [])
    ]

    return QuoteExtractionResponse(
        document_name=document_name,
        security_warnings=security_warnings,
        engine_used="RULE_BASED_PARSER_WITH_HUMAN_IN_THE_LOOP",
        fields=extracted,
        missing_required_fields=missing,
    )
