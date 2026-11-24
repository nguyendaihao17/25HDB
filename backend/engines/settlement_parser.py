"""
backend/engines/settlement_parser.py — Bộ phân tích file đối soát sàn Shopee & TikTok Shop.
Trích xuất dòng tiền thực nhận (inflows) để nạp vào động cơ MORPHOS và Runway.
Toàn bộ tính toán tiền mặt là số nguyên VND (int).
"""

import io
import csv
from datetime import datetime, date
from typing import List, Dict, Any, Tuple
import openpyxl

from backend.ai.schemas import SettlementInflow, SettlementParseResponse


def _normalize_header(h: Any) -> str:
    if h is None:
        return ""
    return str(h).strip().lower()


def _parse_amount(val: Any) -> int:
    """Chuyển chuỗi hoặc số thành VND nguyên."""
    if val is None:
        return 0
    if isinstance(val, (int, float)):
        return int(round(val))
    cleaned = str(val).replace(",", "").replace(".", "").replace("₫", "").replace("VND", "").replace(" ", "").strip()
    try:
        return int(cleaned)
    except (ValueError, TypeError):
        return 0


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


def parse_shopee_excel(file_bytes: bytes, cny_rate: int = 0) -> Tuple[List[SettlementInflow], List[str]]:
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
            amount_vnd = _parse_amount(amount_raw)

            if cny_rate > 0 and 0 < amount_vnd < 100000:
                amount_vnd = amount_vnd * cny_rate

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


def parse_tiktok_csv(file_bytes: bytes, cny_rate: int = 0) -> Tuple[List[SettlementInflow], List[str]]:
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
            amount_vnd = _parse_amount(amount_raw)

            if cny_rate > 0 and 0 < amount_vnd < 100000:
                amount_vnd = amount_vnd * cny_rate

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


def parse_settlement_file(file_bytes: bytes, filename: str, cny_rate: int = 0) -> SettlementParseResponse:
    """Nhận diện định dạng và phân tích file đối soát."""
    fn_lower = filename.lower()
    is_xlsx = fn_lower.endswith(".xlsx") or fn_lower.endswith(".xls")

    if is_xlsx:
        platform = "shopee"
        inflows, rejected = parse_shopee_excel(file_bytes, cny_rate)
    else:
        platform = "tiktok"
        inflows, rejected = parse_tiktok_csv(file_bytes, cny_rate)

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
