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
    if any(marker in text for marker in ("VND", "VNĐ", "₫", "ĐỒNG", "DONG")):
        return "VND"
    if re.search(r"(?:^|[\s\d.,])Đ(?:$|[\s\d])", text):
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


def _parse_calendar_date(val: Any) -> date | None:
    """Phân tích ngày lịch thực từ ô dữ liệu mà không kẹp ngày quá khứ về 0."""
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    val_str = str(val).strip()
    if not val_str:
        return None
    date_part = val_str.split(" ")[0].split("T")[0]
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(date_part, fmt).date()
        except ValueError:
            continue
    return None


def _parse_day_offset(val: Any) -> int:
    """Tính khoảng cách ngày so với hôm nay (>= 0)."""
    if val is None:
        return 1
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        return max(0, int(val))
    parsed_date = _parse_calendar_date(val)
    if parsed_date is not None:
        return max(0, (parsed_date - date.today()).days)
    return 1


_SHOPEE_HEADER_HINTS = {
    "order_id": ["mã đơn", "order id", "đơn hàng", "order number", "order no", "mã giao dịch"],
    "date": [
        "ngày thanh toán", "ngày đối soát", "thời gian hoàn tất", "ngày hoàn thành",
        "settlement date", "order settling time", "payout date", "transaction date", "date", "period", "kỳ",
    ],
    "net_amount": [
        "tiền thanh toán", "số tiền nhận", "thực nhận", "net amount", "tổng tiền thanh toán",
        "tổng tiền đã thanh toán", "total settlement amount", "payout amount", "số tiền quyết toán",
    ],
}

_TIKTOK_HEADER_HINTS = {
    "order_id": ["order id", "mã đơn", "order number", "order no", "mã giao dịch"],
    "date": [
        "settlement time", "ngày đối soát", "ngày thanh toán", "ngày hoàn thành",
        "order settling time", "payout date", "thời gian", "date", "period", "kỳ",
    ],
    "net_amount": [
        "settlement amount", "tiền thực nhận", "net amount", "tổng thực nhận",
        "total settlement amount", "payout amount", "tiền thanh toán", "số tiền quyết toán",
    ],
}


def _parse_settlement_rows(
    rows: List[Tuple[Any, ...]],
    platform: str,
    header_hints: Dict[str, List[str]],
    cny_rate: int = 0,
    default_currency: str = "VND",
) -> Tuple[List[Dict[str, Any]], List[str], bool]:
    """Đọc chuẩn hóa từng dòng từ file đối soát sàn, giữ nguyên ngày lịch để phục vụ gom nhóm & dự phóng."""
    if not rows:
        return [], ["File rỗng."], False

    header_idx = -1
    col_map: Dict[str, Any] = {}
    for r_i, row in enumerate(rows[:10]):
        row_lower = [_normalize_header(c) for c in row]
        for c_i, h in enumerate(row_lower):
            if any(k in h for k in header_hints["order_id"]):
                col_map["order_id"] = c_i
            elif any(k in h for k in header_hints["date"]):
                col_map["date"] = c_i
            elif any(k in h for k in header_hints["net_amount"]):
                col_map["net_amount"] = c_i
            elif any(k in h for k in ["doanh thu", "tổng giá trị", "gross amount", "giá gốc"]):
                col_map["gross_amount"] = c_i
        _set_currency_column(row_lower, col_map)
        if "net_amount" in col_map or "order_id" in col_map:
            header_idx = r_i
            break

    if header_idx == -1:
        header_idx = 0
        col_map = {"order_id": 0, "date": 1, "net_amount": 2}

    has_date_col = "date" in col_map
    platform_label = "Shopee" if platform == "shopee" else "TikTok Shop"
    entries: List[Dict[str, Any]] = []
    rejected: List[str] = []

    for row_idx, row in enumerate(rows[header_idx + 1:], start=header_idx + 2):
        if not any(row):
            continue
        try:
            order_idx = col_map.get("order_id", 0)
            order_id = str((row[order_idx] if order_idx < len(row) else None) or f"{platform_label}-{row_idx}").strip()
            date_val = row[col_map["date"]] if has_date_col and col_map["date"] < len(row) else None
            actual_date = _parse_calendar_date(date_val)
            day = _parse_day_offset(date_val)

            amount_idx = col_map.get("net_amount", 2)
            amount_raw = row[amount_idx] if amount_idx < len(row) else 0
            currency_raw = row[col_map["currency"]] if "currency" in col_map and col_map["currency"] < len(row) else None
            amount_header = (
                rows[header_idx][col_map["net_amount"]]
                if "net_amount" in col_map and col_map["net_amount"] < len(rows[header_idx])
                else ""
            )
            amount_vnd = _amount_in_vnd(amount_raw, currency_raw, str(amount_header or ""), default_currency, cny_rate)

            if amount_vnd <= 0:
                rejected.append(f"Dòng {row_idx}: Số tiền không hợp lệ ({amount_raw})")
                continue

            day_key = (
                actual_date.isoformat()
                if actual_date is not None
                else (str(date_val).strip() if date_val not in (None, "") else f"day-{day}")
            )
            entries.append({
                "inflow": SettlementInflow(
                    day=day,
                    amount_vnd=amount_vnd,
                    label=f"{platform_label}: {order_id}",
                    platform=platform,
                    source_row=row_idx,
                ),
                "actual_date": actual_date,
                "day_key": day_key,
            })
        except Exception as e:
            rejected.append(f"Dòng {row_idx}: Lỗi đọc ({str(e)})")

    return entries, rejected, has_date_col


def parse_shopee_excel(
    file_bytes: bytes,
    cny_rate: int = 0,
    default_currency: str = "VND",
) -> Tuple[List[SettlementInflow], List[str]]:
    """Phân tích file đối soát Shopee (.xlsx)."""
    wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True, read_only=True)
    try:
        sheet = wb.active
        rows = [tuple(r) for r in sheet.iter_rows(values_only=True)]
    finally:
        wb.close()
    entries, rejected, _ = _parse_settlement_rows(
        rows=rows,
        platform="shopee",
        header_hints=_SHOPEE_HEADER_HINTS,
        cny_rate=cny_rate,
        default_currency=default_currency,
    )
    return [e["inflow"] for e in entries], rejected


def parse_tiktok_csv(
    file_bytes: bytes,
    cny_rate: int = 0,
    default_currency: str = "VND",
) -> Tuple[List[SettlementInflow], List[str]]:
    """Phân tích file đối soát TikTok Shop (.csv)."""
    text = file_bytes.decode("utf-8-sig", errors="ignore")
    rows = [tuple(r) for r in csv.reader(io.StringIO(text))]
    entries, rejected, _ = _parse_settlement_rows(
        rows=rows,
        platform="tiktok",
        header_hints=_TIKTOK_HEADER_HINTS,
        cny_rate=cny_rate,
        default_currency=default_currency,
    )
    return [e["inflow"] for e in entries], rejected


def parse_settlement_file(
    file_bytes: bytes,
    filename: str,
    cny_rate: int = 0,
    default_currency: str = "VND",
) -> SettlementParseResponse:
    """Nhận diện định dạng, tự động gom nhóm theo ngày + sàn trước khi kiểm tra ngưỡng 100 khoản thu và tính dự phóng."""
    default_currency = default_currency.strip().upper()
    if default_currency not in {"VND", "CNY"}:
        raise ValueError("Tiền tệ mặc định phải là VND hoặc CNY.")
    fn_lower = filename.lower()
    if fn_lower.endswith(".xls") and not fn_lower.endswith(".xlsx"):
        raise ValueError("Định dạng .xls cũ không được hỗ trợ trực tiếp; vui lòng lưu lại thành .xlsx hoặc .csv.")
    is_xlsx = fn_lower.endswith(".xlsx")

    if is_xlsx:
        platform = "shopee"
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True, read_only=True)
        try:
            rows = [tuple(r) for r in wb.active.iter_rows(values_only=True)]
        finally:
            wb.close()
        entries, rejected, has_date_col = _parse_settlement_rows(
            rows=rows,
            platform="shopee",
            header_hints=_SHOPEE_HEADER_HINTS,
            cny_rate=cny_rate,
            default_currency=default_currency,
        )
    else:
        platform = "tiktok"
        text = file_bytes.decode("utf-8-sig", errors="ignore")
        rows = [tuple(r) for r in csv.reader(io.StringIO(text))]
        entries, rejected, has_date_col = _parse_settlement_rows(
            rows=rows,
            platform="tiktok",
            header_hints=_TIKTOK_HEADER_HINTS,
            cny_rate=cny_rate,
            default_currency=default_currency,
        )

    raw_valid_count = len(entries)
    platform_label = "Shopee" if platform == "shopee" else "TikTok Shop"

    if has_date_col and entries:
        # Gom nhóm theo (period/ngày + sàn) trước khi kiểm tra giới hạn 100 khoản thu
        grouped: Dict[Tuple[str, str], Dict[str, Any]] = {}
        for item in entries:
            inf: SettlementInflow = item["inflow"]
            key = (item["day_key"], inf.platform)
            bucket = grouped.get(key)
            if bucket is None:
                grouped[key] = {
                    "day": inf.day,
                    "day_key": item["day_key"],
                    "platform": inf.platform,
                    "amount_vnd": inf.amount_vnd,
                    "count": 1,
                    "source_row": inf.source_row,
                    "single_label": inf.label,
                }
            else:
                bucket["amount_vnd"] += inf.amount_vnd
                bucket["count"] += 1

        inflows = [
            SettlementInflow(
                day=b["day"],
                amount_vnd=b["amount_vnd"],
                label=(
                    b["single_label"]
                    if b["count"] == 1
                    else f"{platform_label} ({b['day_key']}: {b['count']} đơn)"
                ),
                platform=b["platform"],
                source_row=b["source_row"],
            )
            for b in sorted(grouped.values(), key=lambda x: (x["day"], x["day_key"]))
        ]
    else:
        inflows = [item["inflow"] for item in entries]

    if len(inflows) > MAX_SETTLEMENT_INFLOW_ITEMS:
        raise ValueError(
            f"File có hơn {MAX_SETTLEMENT_INFLOW_ITEMS} khoản thu hợp lệ; hãy chia nhỏ file trước khi nhập."
        )

    # Chế độ Projection: ước lượng run-rate/ngày và dòng thu dự phóng tương lai từ dữ liệu lịch sử
    dated_items = [(item["actual_date"], item["inflow"].amount_vnd) for item in entries if item["actual_date"] is not None]
    estimated_daily_net_vnd = 0
    projected_inflows: List[SettlementInflow] = []
    if dated_items:
        min_dt = min(d for d, _ in dated_items)
        max_dt = max(d for d, _ in dated_items)
        span_days = max(1, (max_dt - min_dt).days + 1)
        total_dated = sum(amt for _, amt in dated_items)
        estimated_daily_net_vnd = int(round(total_dated / span_days))
        if estimated_daily_net_vnd > 0:
            for week_idx in range(1, 13):
                proj_amt = estimated_daily_net_vnd * 7
                projected_inflows.append(SettlementInflow(
                    day=week_idx * 7,
                    amount_vnd=proj_amt,
                    label=f"Dự phóng {platform_label} tuần {week_idx} (~{estimated_daily_net_vnd:,}đ/ngày)",
                    platform=platform,
                    source_row=0,
                ))

    total_expected = sum(i.amount_vnd for i in inflows)
    earliest = min((i.day for i in inflows), default=0)
    latest = max((i.day for i in inflows), default=0)

    avg_order_value_vnd = int(round(total_expected / raw_valid_count)) if raw_valid_count > 0 else 0
    extra_fields = {
        "aggregated_count": len(inflows),
        "projected_inflows": projected_inflows,
        "estimated_daily_net_vnd": estimated_daily_net_vnd,
        "avg_order_value_vnd": avg_order_value_vnd,
        "parsed_orders_count": raw_valid_count,
    }
    filtered_extra = {k: v for k, v in extra_fields.items() if k in SettlementParseResponse.model_fields}

    return SettlementParseResponse(
        platform=platform,
        total_rows=raw_valid_count + len(rejected),
        parsed_inflows=inflows,
        rejected_rows=rejected[:20],  # giới hạn 20 dòng lỗi để tránh quá tải
        total_expected_vnd=total_expected,
        earliest_day=earliest,
        latest_day=latest,
        **filtered_extra,
    )
