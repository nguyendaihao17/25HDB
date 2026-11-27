"""
backend/engines/settlement_parser.py — Bộ phân tích file đối soát sàn Shopee & TikTok Shop.
Trích xuất dòng tiền thực nhận (inflows) để nạp vào động cơ MORPHOS và Runway.
Toàn bộ tính toán tiền mặt là số nguyên VND (int).
"""

import io
import csv
from datetime import datetime, date
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import re
from typing import List, Dict, Any, Tuple
import openpyxl

from backend.ai.schemas import SettlementInflow, SettlementParseResponse

MAX_SETTLEMENT_INFLOW_ITEMS = 100


def _normalize_header(h: Any) -> str:
    if h is None:
        return ""
    return str(h).strip().lower()


def _currency_code(value: Any) -> str | None:
    text = str(value or "").strip().upper()
    if any(marker in text for marker in ("CNY", "RMB", "CNH", "人民币", "¥", "￥", "元")):
        return "CNY"
    if any(marker in text for marker in ("VND", "VNĐ", "₫", "ĐỒNG", "DONG", "Đ")):
        return "VND"
    return None


def _parse_amount(val: Any) -> Decimal:
    """Parse common Vietnamese and international separators without guessing a currency."""
    if val is None or isinstance(val, bool):
        raise ValueError("thiếu số tiền")
    if isinstance(val, (int, float, Decimal)):
        amount = Decimal(str(val))
    else:
        text = str(val).strip().replace("\u00a0", "").replace(" ", "")
        text = re.sub(r"(?i)CNY|RMB|CNH|VND|VNĐ|人民币|đồng|dong|元", "", text)
        text = text.replace("₫", "").replace("¥", "").replace("￥", "").replace("đ", "").replace("Đ", "")
        if not text or not re.fullmatch(r"[+-]?\d[\d.,]*", text):
            raise ValueError("số tiền không hợp lệ")

        if "," in text and "." in text:
            decimal_separator = "," if text.rfind(",") > text.rfind(".") else "."
            decimal_digits = len(text) - text.rfind(decimal_separator) - 1
            if decimal_digits in (1, 2):
                grouping_separator = "." if decimal_separator == "," else ","
                text = text.replace(grouping_separator, "")
                text = text.replace(decimal_separator, ".")
            else:
                text = text.replace(",", "").replace(".", "")
        elif "," in text or "." in text:
            separator = "," if "," in text else "."
            if re.fullmatch(rf"[+-]?\d{{1,3}}(?:{re.escape(separator)}\d{{3}})+", text):
                text = text.replace(separator, "")
            elif text.count(separator) == 1:
                whole, fraction = text.split(separator)
                if len(fraction) == 3 and len(whole.lstrip("+-")) <= 3:
                    text = whole + fraction
                else:
                    text = whole + "." + fraction
            else:
                raise ValueError("định dạng phân tách số không hợp lệ")
        try:
            amount = Decimal(text)
        except InvalidOperation as exc:
            raise ValueError("số tiền không hợp lệ") from exc

    if not amount.is_finite() or amount < 0:
        raise ValueError("số tiền phải hữu hạn và không âm")
    return amount


def _amount_in_vnd(
    amount_value: Any,
    currency_value: Any,
    amount_header: str,
    default_currency: str,
    cny_rate: int,
) -> int:
    currency_text = str(currency_value or "").strip()
    row_currency = _currency_code(currency_text) if currency_text else None
    if currency_text and row_currency is None:
        raise ValueError(f"mã tiền tệ không được hỗ trợ: {currency_text}")
    header_currency = _currency_code(amount_header)
    amount_currency = _currency_code(amount_value)
    currency = row_currency or header_currency or amount_currency or default_currency

    for raw_currency in (currency_value, amount_header, amount_value):
        if raw_currency not in (None, "") and re.search(r"(?i)\b(?:USD|EUR|JPY|KRW|THB|SGD|AUD|CAD)\b", str(raw_currency)):
            raise ValueError(f"không hỗ trợ tiền tệ trong dữ liệu: {raw_currency}")

    amount = _parse_amount(amount_value)
    if currency == "CNY":
        if cny_rate <= 0:
            raise ValueError("Dòng CNY cần tỷ giá CNY/VND lớn hơn 0")
        amount *= Decimal(cny_rate)
    return int(amount.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def _set_currency_column(row_lower: List[str], col_map: Dict[str, Any]) -> None:
    for col_idx, header in enumerate(row_lower):
        if any(key in header for key in ("currency", "currency code", "mã tiền tệ", "đơn vị tiền")):
            col_map["currency"] = col_idx


def _parse_day_offset(val: Any) -> int:
    """Tính khoảng cách ngày so với hôm nay (>= 0)."""
    if val is None:
        return 1
    if isinstance(val, (int, float)):
        return max(0, int(val))
    if isinstance(val, (datetime, date)):
        target_date = val.date() if isinstance(val, datetime) else val
        today = date.today()
        diff = (target_date - today).days
        return max(0, diff)
    
    val_str = str(val).strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%Y/%m/%d", "%d/%m/%Y %H:%M:%S", "%Y-%m-%d %H:%M:%S"):
        try:
            dt = datetime.strptime(val_str.split(" ")[0], fmt.split(" ")[0]).date()
            diff = (dt - date.today()).days
            return max(0, diff)
        except (ValueError, IndexError):
            continue
    return 1


def parse_shopee_excel(
    file_bytes: bytes,
    cny_rate: int = 0,
    default_currency: str = "VND",
) -> Tuple[List[SettlementInflow], List[str]]:
    """Phân tích file đối soát Shopee (.xlsx)."""
    wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
    sheet = wb.active
    rows = list(sheet.iter_rows(values_only=True))
    if not rows:
        return [], ["File rỗng."]

    # Tìm hàng header
    header_idx = -1
    col_map = {}
    for r_i, row in enumerate(rows[:10]):
        row_lower = [_normalize_header(c) for c in row]
        for c_i, h in enumerate(row_lower):
            if any(k in h for k in ["mã đơn", "order id", "đơn hàng"]):
                col_map["order_id"] = c_i
            elif any(k in h for k in ["ngày thanh toán", "ngày đối soát", "thời gian hoàn tất", "settlement date", "date"]):
                col_map["date"] = c_i
            elif any(k in h for k in ["tiền thanh toán", "số tiền nhận", "thực nhận", "net amount", "tổng tiền thanh toán"]):
                col_map["net_amount"] = c_i
            elif any(k in h for k in ["doanh thu", "tổng giá trị", "gross amount"]):
                col_map["gross_amount"] = c_i
        _set_currency_column(row_lower, col_map)
        if "net_amount" in col_map or "order_id" in col_map:
            header_idx = r_i
            break

    if header_idx == -1:
        # Fallback vị trí cột mặc định
        header_idx = 0
        col_map = {"order_id": 0, "date": 1, "net_amount": 2}

    inflows: List[SettlementInflow] = []
    rejected: List[str] = []

    for row_idx, row in enumerate(rows[header_idx + 1:], start=header_idx + 2):
        if not any(row):
            continue
        try:
            order_id = str(row[col_map.get("order_id", 0)] or f"Shopee-{row_idx}").strip()
            date_val = row[col_map.get("date", 1)] if "date" in col_map else None
            day = _parse_day_offset(date_val)

            amount_raw = row[col_map.get("net_amount", 2)] if "net_amount" in col_map else 0
            currency_raw = row[col_map["currency"]] if "currency" in col_map and col_map["currency"] < len(row) else None
            amount_header = rows[header_idx][col_map["net_amount"]] if "net_amount" in col_map else ""
            amount_vnd = _amount_in_vnd(amount_raw, currency_raw, str(amount_header or ""), default_currency, cny_rate)

            if amount_vnd <= 0:
                rejected.append(f"Dòng {row_idx}: Số tiền không hợp lệ ({amount_raw})")
                continue

            inflows.append(SettlementInflow(
                day=day,
                amount_vnd=amount_vnd,
                label=f"Shopee: {order_id}",
                platform="shopee",
                source_row=row_idx,
            ))
        except Exception as e:
            rejected.append(f"Dòng {row_idx}: Lỗi đọc ({str(e)})")

    return inflows, rejected


def parse_tiktok_csv(
    file_bytes: bytes,
    cny_rate: int = 0,
    default_currency: str = "VND",
) -> Tuple[List[SettlementInflow], List[str]]:
    """Phân tích file đối soát TikTok Shop (.csv)."""
    text = file_bytes.decode("utf-8-sig", errors="ignore")
    reader = csv.reader(io.StringIO(text))
    rows = list(reader)
    if not rows:
        return [], ["File rỗng."]

    header_idx = -1
    col_map = {}
    for r_i, row in enumerate(rows[:10]):
        row_lower = [_normalize_header(c) for c in row]
        for c_i, h in enumerate(row_lower):
            if any(k in h for k in ["order id", "mã đơn"]):
                col_map["order_id"] = c_i
            elif any(k in h for k in ["settlement time", "ngày đối soát", "thời gian", "date"]):
                col_map["date"] = c_i
            elif any(k in h for k in ["settlement amount", "tiền thực nhận", "net amount", "tổng thực nhận"]):
                col_map["net_amount"] = c_i
        _set_currency_column(row_lower, col_map)
        if "net_amount" in col_map or "order_id" in col_map:
            header_idx = r_i
            break

    if header_idx == -1:
        header_idx = 0
        col_map = {"order_id": 0, "date": 1, "net_amount": 2}

    inflows: List[SettlementInflow] = []
    rejected: List[str] = []

    for row_idx, row in enumerate(rows[header_idx + 1:], start=header_idx + 2):
        if not any(row):
            continue
        try:
            order_id = str(row[col_map.get("order_id", 0)] or f"TikTok-{row_idx}").strip()
            date_val = row[col_map.get("date", 1)] if "date" in col_map and col_map["date"] < len(row) else None
            day = _parse_day_offset(date_val)

            amount_raw = row[col_map.get("net_amount", 2)] if "net_amount" in col_map and col_map["net_amount"] < len(row) else 0
            currency_raw = row[col_map["currency"]] if "currency" in col_map and col_map["currency"] < len(row) else None
            amount_header = rows[header_idx][col_map["net_amount"]] if "net_amount" in col_map else ""
            amount_vnd = _amount_in_vnd(amount_raw, currency_raw, str(amount_header or ""), default_currency, cny_rate)

            if amount_vnd <= 0:
                rejected.append(f"Dòng {row_idx}: Số tiền không hợp lệ ({amount_raw})")
                continue

            inflows.append(SettlementInflow(
                day=day,
                amount_vnd=amount_vnd,
                label=f"TikTok Shop: {order_id}",
                platform="tiktok",
                source_row=row_idx,
            ))
        except Exception as e:
            rejected.append(f"Dòng {row_idx}: Lỗi đọc ({str(e)})")

    return inflows, rejected


def parse_settlement_file(
    file_bytes: bytes,
    filename: str,
    cny_rate: int = 0,
    default_currency: str = "VND",
) -> SettlementParseResponse:
    """Nhận diện định dạng và phân tích file đối soát."""
    default_currency = default_currency.strip().upper()
    if default_currency not in {"VND", "CNY"}:
        raise ValueError("Tiền tệ mặc định phải là VND hoặc CNY.")
    fn_lower = filename.lower()
    is_xlsx = fn_lower.endswith(".xlsx") or fn_lower.endswith(".xls")

    if is_xlsx:
        platform = "shopee"
        inflows, rejected = parse_shopee_excel(file_bytes, cny_rate, default_currency)
    else:
        platform = "tiktok"
        inflows, rejected = parse_tiktok_csv(file_bytes, cny_rate, default_currency)

    if len(inflows) > MAX_SETTLEMENT_INFLOW_ITEMS:
        raise ValueError(
            f"File có hơn {MAX_SETTLEMENT_INFLOW_ITEMS} khoản thu hợp lệ; hãy chia nhỏ file trước khi nhập."
        )

    total_expected = sum(i.amount_vnd for i in inflows)
    earliest = min((i.day for i in inflows), default=0)
    latest = max((i.day for i in inflows), default=0)

    return SettlementParseResponse(
        platform=platform,
        total_rows=len(inflows) + len(rejected),
        parsed_inflows=inflows,
        rejected_rows=rejected[:20],  # giới hạn 20 dòng lỗi để tránh quá tải
        total_expected_vnd=total_expected,
        earliest_day=earliest,
        latest_day=latest,
    )
