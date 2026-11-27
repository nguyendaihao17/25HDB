"""Import and normalize user-supplied market observation files."""

import csv
import hashlib
import io
import math
import re
import unicodedata
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any
from urllib.parse import urlparse

from openpyxl import load_workbook


MAX_MARKET_IMPORT_ROWS = 50_000
MARKET_METRICS = {"gmv", "orders", "price"}
DATA_LABELS = {"actual", "assumption", "synthetic"}

_HEADER_ALIASES = {
    "period": {"period", "date", "month", "year", "time_period", "period_start", "thoi_gian", "ky", "ngay"},
    "metric": {"metric", "indicator", "chi_so", "chi_tieu"},
    "value": {"value", "amount", "metric_value", "gia_tri", "so_lieu"},
    "platform": {"platform", "marketplace", "nen_tang", "san"},
    "region": {"region", "area", "khu_vuc", "tinh_thanh"},
    "category": {"category", "industry", "nganh_hang", "danh_muc"},
    "product_id": {"product_id", "sku", "ma_san_pham"},
    "product_name": {"product_name", "product", "ten_san_pham"},
    "seller_id": {"seller_id", "shop_id", "ma_shop"},
    "seller_name": {"seller_name", "shop_name", "ten_shop"},
    "currency": {"currency", "currency_code", "tien_te", "ma_tien_te"},
    "unit": {"unit", "don_vi"},
    "source_ref": {"source_ref", "source", "source_name", "nguon", "ten_nguon"},
    "source_url": {"source_url", "url", "source_link", "link_nguon"},
    "data_label": {"data_label", "label", "nhan_du_lieu"},
}

_METRIC_ALIASES = {
    "gmv": {"gmv", "gross_merchandise_value", "revenue", "doanh_thu", "tong_gia_tri_giao_dich"},
    "orders": {"orders", "order_count", "orders_count", "so_don", "don_hang"},
    "price": {"price", "unit_price", "average_price", "gia", "gia_ban", "gia_trung_binh"},
}


class MarketObservationImportError(ValueError):
    def __init__(self, message: str, errors: list[dict[str, Any]] | None = None):
        super().__init__(message)
        self.errors = errors or []


def _normalize_text(value: Any) -> str:
    text = str(value or "").strip().lower().replace("đ", "d")
    text = unicodedata.normalize("NFKD", text)
    text = "".join(char for char in text if not unicodedata.combining(char))
    return re.sub(r"[^a-z0-9]+", "_", text).strip("_")


def _normalize_headers(values: list[Any]) -> dict[str, int]:
    aliases = {
        alias: canonical
        for canonical, names in _HEADER_ALIASES.items()
        for alias in names
    }
    columns: dict[str, int] = {}
    for index, value in enumerate(values):
        normalized = _normalize_text(value)
        canonical = aliases.get(normalized)
        if canonical:
            columns[canonical] = index
    return columns


def _period_bounds(value: Any) -> tuple[str, str, str]:
    if isinstance(value, datetime):
        parsed_date = value.date()
        return parsed_date.isoformat(), parsed_date.isoformat(), "day"
    if isinstance(value, date):
        return value.isoformat(), value.isoformat(), "day"

    text = str(value or "").strip()
    if re.fullmatch(r"\d{4}", text):
        year = int(text)
        if year < 1900 or year > 2200:
            raise ValueError("năm ngoài phạm vi 1900–2200")
        return f"{year:04d}-01-01", f"{year:04d}-12-31", "year"
    if re.fullmatch(r"\d{4}-\d{2}", text):
        year, month = map(int, text.split("-"))
        start = date(year, month, 1)
        if month == 12:
            end = date(year + 1, 1, 1)
        else:
            end = date(year, month + 1, 1)
        return start.isoformat(), date.fromordinal(end.toordinal() - 1).isoformat(), "month"
    try:
        parsed_date = date.fromisoformat(text[:10])
    except ValueError as exc:
        raise ValueError("kỳ phải có dạng YYYY, YYYY-MM hoặc YYYY-MM-DD") from exc
    return parsed_date.isoformat(), parsed_date.isoformat(), "day"


def _number(value: Any) -> float:
    text = str(value if value is not None else "").strip().replace(" ", "")
    if not text:
        raise ValueError("thiếu giá trị")
    if "," in text and "." in text:
        if text.rfind(",") > text.rfind(".") and re.search(r",\d{1,2}$", text):
            text = text.replace(".", "").replace(",", ".")
        else:
            text = text.replace(",", "")
    elif "," in text:
        if re.fullmatch(r"-?\d{1,3}(,\d{3})+", text):
            text = text.replace(",", "")
        elif text.count(",") == 1:
            text = text.replace(",", ".")
    else:
        if re.fullmatch(r"-?\d{1,3}(?:[.,]\d{3})+", text):
            text = text.replace(".", "").replace(",", "")
        elif re.fullmatch(r"-?\d{1,3}[.,]\d{3}", text):
            text = text.replace(".", "").replace(",", "")
        elif text.count(".") > 1 and re.fullmatch(r"-?\d{1,3}(?:\.\d{3})+", text):
            text = text.replace(".", "")
        else:
            text = text.replace(",", ".") if text.count(",") == 1 else text.replace(",", "")
    try:
        number = Decimal(text)
    except InvalidOperation as exc:
        raise ValueError("giá trị không phải số hợp lệ") from exc
    if not number.is_finite() or number < 0:
        raise ValueError("giá trị phải là số hữu hạn lớn hơn hoặc bằng 0")
    result = float(number)
    if not math.isfinite(result):
        raise ValueError("giá trị vượt phạm vi cho phép")
    return result


def _canonical_metric(value: Any) -> str:
    normalized = _normalize_text(value)
    for metric, aliases in _METRIC_ALIASES.items():
        if normalized in aliases:
            return metric
    raise ValueError("metric chỉ nhận GMV, orders hoặc price")


def _cell(row: tuple[Any, ...], columns: dict[str, int], name: str) -> Any:
    index = columns.get(name)
    return row[index] if index is not None and index < len(row) else None


def _rows_from_file(filename: str, content: bytes) -> list[tuple[Any, ...]]:
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if extension == "csv":
        try:
            text = content.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise MarketObservationImportError("CSV phải được mã hóa UTF-8.") from exc
        return list(csv.reader(io.StringIO(text)))
    if extension in {"xlsx", "xlsm"}:
        try:
            workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
            try:
                worksheet = workbook.active
                return [tuple(row) for row in worksheet.iter_rows(values_only=True)]
            finally:
                workbook.close()
        except Exception as exc:
            raise MarketObservationImportError("Không đọc được bảng tính Excel.") from exc
    raise MarketObservationImportError("Chỉ hỗ trợ tệp CSV, XLSX hoặc XLSM cho nhập số liệu.")


def parse_market_observations(
    filename: str,
    content: bytes,
    default_data_label: str = "assumption",
) -> list[dict[str, Any]]:
    """Validate a complete import before any database rows are written."""
    if default_data_label not in DATA_LABELS:
        raise MarketObservationImportError("Nhãn dữ liệu mặc định không hợp lệ.")
    rows = _rows_from_file(filename, content)
    if not rows:
        raise MarketObservationImportError("Tệp không có dữ liệu.")
    if len(rows) - 1 > MAX_MARKET_IMPORT_ROWS:
        raise MarketObservationImportError(
            f"Tệp vượt giới hạn {MAX_MARKET_IMPORT_ROWS:,} dòng dữ liệu."
        )

    columns = _normalize_headers(list(rows[0]))
    required = {"period", "metric", "value", "source_ref"}
    missing = sorted(required - columns.keys())
    if missing:
        raise MarketObservationImportError(
            "Thiếu cột bắt buộc: " + ", ".join(missing) + "."
        )

    observations: list[dict[str, Any]] = []
    errors: list[dict[str, Any]] = []
    invalid_count = 0
    for row_number, row in enumerate(rows[1:], start=2):
        if not any(value is not None and str(value).strip() for value in row):
            continue
        try:
            metric = _canonical_metric(_cell(row, columns, "metric"))
            period_start, period_end, granularity = _period_bounds(_cell(row, columns, "period"))
            value = _number(_cell(row, columns, "value"))
            source_ref = str(_cell(row, columns, "source_ref") or "").strip()
            if not source_ref:
                raise ValueError("thiếu source_ref")

            currency = str(_cell(row, columns, "currency") or "").strip().upper()
            if metric in {"gmv", "price"} and not re.fullmatch(r"[A-Z]{3}", currency):
                raise ValueError("GMV và price cần mã tiền tệ ISO-4217, ví dụ VND")
            if metric == "orders" and not value.is_integer():
                raise ValueError("orders phải là số nguyên")

            source_url = str(_cell(row, columns, "source_url") or "").strip()
            if source_url:
                parsed_url = urlparse(source_url)
                if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
                    raise ValueError("source_url phải bắt đầu bằng http:// hoặc https://")

            data_label = str(_cell(row, columns, "data_label") or default_data_label).strip().lower()
            if data_label not in DATA_LABELS:
                raise ValueError("data_label chỉ nhận actual, assumption hoặc synthetic")

            unit = str(_cell(row, columns, "unit") or "").strip()
            if not unit:
                unit = currency if metric in {"gmv", "price"} else "orders"

            observations.append({
                "metric": metric,
                "metric_value": value,
                "unit": unit[:40],
                "currency": currency,
                "period_start": period_start,
                "period_end": period_end,
                "period_granularity": granularity,
                "platform": str(_cell(row, columns, "platform") or "other").strip()[:60] or "other",
                "region": str(_cell(row, columns, "region") or "").strip()[:120],
                "category": str(_cell(row, columns, "category") or "").strip()[:160],
                "product_id": str(_cell(row, columns, "product_id") or "").strip()[:120],
                "product_name": str(_cell(row, columns, "product_name") or "").strip()[:240],
                "seller_id": str(_cell(row, columns, "seller_id") or "").strip()[:120],
                "seller_name": str(_cell(row, columns, "seller_name") or "").strip()[:240],
                "source_ref": source_ref[:240],
                "source_url": source_url[:1000],
                "data_label": data_label,
                "row_number": row_number,
            })
        except ValueError as exc:
            invalid_count += 1
            if len(errors) < 50:
                errors.append({"row": row_number, "message": str(exc)})

    if invalid_count:
        raise MarketObservationImportError(
            f"Tệp có {invalid_count} dòng không hợp lệ; không có dữ liệu nào được nhập.",
            errors,
        )
    if not observations:
        raise MarketObservationImportError("Không tìm thấy dòng dữ liệu hợp lệ.")

    for observation in observations:
        identity = "|".join(str(observation[key]) for key in (
            "platform", "source_ref", "metric", "period_start", "period_end",
            "currency", "region", "category", "product_id", "product_name",
            "seller_id",
        ))
        observation["observation_key"] = hashlib.sha256(identity.encode("utf-8")).hexdigest()
    return observations
