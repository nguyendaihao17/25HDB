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
    "period": {
        "period", "date", "month", "year", "time_period", "period_start",
        "thoi_gian", "ky", "ngay", "thang", "ky_bao_cao", "thang_nam", "quarter", "quy",
    },
    "metric": {"metric", "indicator", "chi_so", "chi_tieu", "loai_chi_so"},
    "value": {"value", "amount", "metric_value", "gia_tri", "so_lieu"},
    "platform": {
        "platform", "marketplace", "nen_tang", "san", "kenh_ban",
        "san_tmdt", "ecommerce_platform", "channel",
    },
    "region": {
        "region", "area", "khu_vuc", "tinh_thanh", "dia_phuong",
        "location", "warehouse_location", "kho_hang",
    },
    "category": {
        "category", "industry", "nganh_hang", "danh_muc", "nhom_hang",
        "sub_category", "nganh_con", "phan_khuc",
    },
    "category_l1": {"category_l1", "nganh_cap_1", "danh_muc_cap_1"},
    "category_l2": {"category_l2", "nganh_cap_2", "danh_muc_cap_2"},
    "product_id": {
        "product_id", "sku", "ma_san_pham", "ma_sp", "item_id",
        "ma_phan_loai", "parent_sku", "model_id", "asin", "barcode",
    },
    "product_name": {
        "product_name", "product", "ten_san_pham", "ten_sp",
        "ten_mat_hang", "item_name", "title", "ten_hang",
    },
    "seller_id": {"seller_id", "shop_id", "ma_shop", "store_id", "merchant_id"},
    "seller_name": {
        "seller_name", "shop_name", "ten_shop", "gian_hang",
        "thuong_hieu", "brand", "brand_name", "store_name",
    },
    "currency": {"currency", "currency_code", "tien_te", "ma_tien_te", "don_vi_tien"},
    "unit": {"unit", "don_vi", "dvt"},
    "source_ref": {"source_ref", "source", "source_name", "nguon", "ten_nguon", "bao_cao"},
    "source": {"source_type", "data_source", "nguon_du_lieu", "loai_nguon"},
    "units": {"units", "unit_count", "so_luong", "san_luong"},
    "source_url": {"source_url", "url", "source_link", "link_nguon", "product_url"},
    "data_label": {"data_label", "label", "nhan_du_lieu", "loai_du_lieu"},
    "traffic_channel": {
        "traffic_channel", "content_channel", "kenh_traffic", "kenh_noi_dung",
        "nguon_traffic", "nguon_don", "loai_kenh", "traffic_source",
    },
    "creator_count": {
        "creator_count", "creators", "koc_count", "kol_count",
        "so_koc", "so_creator", "nha_sang_tao", "affiliate_creators",
    },
    "commission_pct": {
        "commission_pct", "commission_rate", "affiliate_pct", "hoa_hong",
        "hoa_hong_pct", "ty_le_hoa_hong", "ty_le_affiliate",
    },
    "ad_spend_vnd": {
        "ad_spend_vnd", "ad_spend", "ads_cost", "chi_phi_ads",
        "chi_phi_quang_cao", "ngan_sach_ads", "gmv_max_spend",
    },
    "shop_type": {
        "shop_type", "loai_shop", "loai_gian_hang", "mall_flag",
        "is_mall", "shop_tier", "hang_shop",
    },
    "variant_name": {
        "variant_name", "variant", "phan_loai", "ten_phan_loai",
        "bien_the", "mau_size", "sku_variant",
    },
    "list_price_vnd": {
        "list_price_vnd", "list_price", "gia_niem_yet_goc",
        "gia_goc_niem_yet", "original_price",
    },
    "promo_type": {
        "promo_type", "promotion", "khuyen_mai", "chuong_trinh",
        "campaign_type", "flash_sale", "voucher_type",
    },
}

_SHOP_TYPE_ALIASES = {
    "mall": {"mall", "official", "chinh_hang", "lazmall", "shopee_mall", "tiktok_mall", "true", "yes", "1"},
    "preferred": {"preferred", "yeu_thich", "shop_yeu_thich", "star_shop"},
    "cross_border": {"cross_border", "quoc_te", "nuoc_ngoai", "global"},
    "normal": {"normal", "thuong", "shop_thuong", "standard", "false", "0"},
}


def _canonical_shop_type(value: Any) -> str:
    raw = str(value or "").strip()
    if not raw:
        return ""
    norm = _normalize_text(raw)
    for canonical, aliases in _SHOP_TYPE_ALIASES.items():
        if norm in aliases:
            return canonical
    return norm[:40]


def _canonical_promo_type(value: Any) -> str:
    raw = str(value or "").strip()
    if not raw:
        return ""
    return _normalize_text(raw)[:60]

_TRAFFIC_CHANNEL_ALIASES = {
    "live": {"live", "livestream", "live_stream", "phien_live", "megalive"},
    "video": {"video", "short_video", "shoppable_video", "clip", "review_video"},
    "search": {"search", "tim_kiem", "san_search", "ads_search", "tu_khoa"},
    "affiliate": {"affiliate", "koc", "kol", "tiep_thi_lien_ket", "creator"},
    "shop": {"shop", "gian_hang", "mall", "shop_card", "trung_bay"},
}


def _canonical_traffic_channel(value: Any) -> str:
    raw = str(value or "").strip()
    if not raw:
        return ""
    norm = _normalize_text(raw)
    for canonical, aliases in _TRAFFIC_CHANNEL_ALIASES.items():
        if norm in aliases:
            return canonical
    return raw[:40].lower()

_METRIC_ALIASES = {
    "gmv": {
        "gmv", "gross_merchandise_value", "revenue", "doanh_thu", "tong_gia_tri_giao_dich",
        "doanh_so", "doanh_so_vnd", "doanh_thu_vnd", "tong_doanh_thu", "sales", "total_sales",
        "gmv_vnd", "doanh_thu_thuan", "gia_tri_ban", "thanh_tien",
    },
    "orders": {
        "orders", "order_count", "orders_count", "so_don", "don_hang",
        "da_ban", "luot_ban", "so_luong_da_ban", "units_sold", "sold",
        "san_luong", "so_luong_ban", "luot_mua", "quantity_sold", "total_orders",
    },
    "price": {
        "price", "unit_price", "average_price", "gia", "gia_ban", "gia_trung_binh",
        "gia_niem_yet", "selling_price", "gia_ban_vnd", "avg_price", "gia_tb", "don_gia",
    },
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


_CATEGORY_ALIASES = {
    "nha_cua_doi_song": "Nhà cửa & Đời sống",
    "nha_cua_va_doi_song": "Nhà cửa & Đời sống",
    "nha_cua_va_gia_dung": "Nhà cửa & Đời sống",
    "lam_dep_cham_soc_da": "Làm đẹp & Chăm sóc da",
    "lam_dep_va_cham_soc_da": "Làm đẹp & Chăm sóc da",
}
_SOURCE_ALIASES = {
    "kalodata": "kalodata",
    "shopee": "shopee",
    "tiktok": "tiktok",
    "tiktok_shop": "tiktok",
    "manual": "manual",
    "thu_cong": "manual",
    "user_upload": "manual",
}


def _canonical_category(value: Any) -> str:
    raw = str(value or "").strip()
    normalized = _normalize_text(raw)
    return _CATEGORY_ALIASES.get(normalized, raw[:160])


def _canonical_source(value: Any, source_ref: str, platform: str) -> str:
    for candidate in (value, source_ref, platform):
        normalized = _normalize_text(candidate)
        if normalized in _SOURCE_ALIASES:
            return _SOURCE_ALIASES[normalized]
        if "kalodata" in normalized:
            return "kalodata"
        if "shopee" in normalized:
            return "shopee"
        if "tiktok" in normalized:
            return "tiktok"
    return "manual"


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
    # Hỗ trợ định dạng Quý: Q1/2026, 2026-Q1, Quý 1 2026
    q_match = re.fullmatch(r"(?:[qQ]|qu[yý]\s*)([1-4])[\s/-]*(\d{4})|(\d{4})[\s/-]*[qQ]([1-4])", text)
    if q_match:
        q_num = int(q_match.group(1) or q_match.group(4))
        year = int(q_match.group(2) or q_match.group(3))
        start_month = (q_num - 1) * 3 + 1
        end_month = start_month + 2
        start = date(year, start_month, 1)
        end_next = date(year + 1, 1, 1) if end_month == 12 else date(year, end_month + 1, 1)
        return start.isoformat(), date.fromordinal(end_next.toordinal() - 1).isoformat(), "quarter"
    # Hỗ trợ định dạng Tháng tiếng Việt: Tháng 03/2026, T3/2026, T03-2026
    vn_m_match = re.fullmatch(r"(?:th[aá]ng|t)\s*(\d{1,2})[\s/-]+(\d{4})", text, flags=re.IGNORECASE)
    if vn_m_match:
        month, year = int(vn_m_match.group(1)), int(vn_m_match.group(2))
        start = date(year, month, 1)
        end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
        return start.isoformat(), date.fromordinal(end.toordinal() - 1).isoformat(), "month"
    if re.fullmatch(r"\d{4}[-/]\d{1,2}", text):
        year, month = map(int, re.split(r"[-/]", text))
        start = date(year, month, 1)
        end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
        return start.isoformat(), date.fromordinal(end.toordinal() - 1).isoformat(), "month"
    if re.fullmatch(r"\d{1,2}[/-]\d{4}", text):
        month, year = map(int, re.split(r"[-/]", text))
        start = date(year, month, 1)
        end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
        return start.isoformat(), date.fromordinal(end.toordinal() - 1).isoformat(), "month"
    if re.fullmatch(r"\d{1,2}[/-]\d{1,2}[/-]\d{4}", text):
        day_num, month, year = map(int, re.split(r"[-/]", text))
        parsed_date = date(year, month, day_num)
        return parsed_date.isoformat(), parsed_date.isoformat(), "day"
    try:
        parsed_date = date.fromisoformat(text[:10])
    except ValueError as exc:
        raise ValueError("kỳ phải có dạng YYYY, YYYY-MM, MM/YYYY, YYYY-MM-DD hoặc DD/MM/YYYY") from exc
    return parsed_date.isoformat(), parsed_date.isoformat(), "day"


def _number(value: Any) -> float:
    raw_text = str(value if value is not None else "").strip()
    if not raw_text:
        raise ValueError("thiếu giá trị")
    lower = raw_text.lower().replace("₫", "").replace("vnd", "").replace("đồng", "").replace("đ", "").strip()
    multiplier = 1.0
    suffix_match = re.fullmatch(r"(-?[0-9.,]+)\s*(tỷ|ty|triệu|trieu|tr|nghìn|nghin|ngàn|ngan|k)", lower)
    if suffix_match:
        lower = suffix_match.group(1)
        unit_word = suffix_match.group(2)
        if unit_word in {"tỷ", "ty"}:
            multiplier = 1_000_000_000.0
        elif unit_word in {"triệu", "trieu", "tr"}:
            multiplier = 1_000_000.0
        elif unit_word in {"nghìn", "nghin", "ngàn", "ngan", "k"}:
            multiplier = 1_000.0
    text = lower.replace(" ", "")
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
        number = Decimal(text) * Decimal(str(multiplier))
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
    wide_metric_cols: dict[str, int] = {}
    for idx, raw_header in enumerate(rows[0]):
        norm_h = _normalize_text(raw_header)
        for metric_key, aliases in _METRIC_ALIASES.items():
            if norm_h in aliases and metric_key not in wide_metric_cols:
                wide_metric_cols[metric_key] = idx

    is_wide_export = (
        "metric" not in columns
        and "value" not in columns
        and "period" in columns
        and bool(wide_metric_cols)
    )
    if is_wide_export:
        unpivoted_rows: list[tuple[Any, ...]] = [
            (
                "period", "metric", "value", "currency", "platform", "region",
                "category", "category_l1", "category_l2", "product_id", "product_name", "seller_id",
                "seller_name", "source_ref", "source_url", "traffic_channel",
                "source_type", "units", "creator_count", "commission_pct", "ad_spend_vnd", "data_label", "unit",
                "shop_type", "variant_name", "list_price_vnd", "promo_type",
            )
        ]
        default_source = f"SELLER-EXPORT-{filename}"
        for raw_row in rows[1:]:
            if not any(v is not None and str(v).strip() for v in raw_row):
                continue
            period_val = _cell(raw_row, columns, "period")
            curr_val = _cell(raw_row, columns, "currency") or "VND"
            plat_val = _cell(raw_row, columns, "platform") or "Shopee"
            reg_val = _cell(raw_row, columns, "region") or ""
            cat_val = _cell(raw_row, columns, "category") or ""
            cat_l1_val = _cell(raw_row, columns, "category_l1") or cat_val
            cat_l2_val = _cell(raw_row, columns, "category_l2") or ""
            pid_val = _cell(raw_row, columns, "product_id") or ""
            pname_val = _cell(raw_row, columns, "product_name") or ""
            sid_val = _cell(raw_row, columns, "seller_id") or ""
            sname_val = _cell(raw_row, columns, "seller_name") or ""
            sref_val = _cell(raw_row, columns, "source_ref") or default_source
            source_val = _cell(raw_row, columns, "source") or ""
            units_val = _cell(raw_row, columns, "units") or ""
            surl_val = _cell(raw_row, columns, "source_url") or ""
            tch_val = _cell(raw_row, columns, "traffic_channel") or ""
            cc_val = _cell(raw_row, columns, "creator_count") or ""
            comm_val = _cell(raw_row, columns, "commission_pct") or ""
            ad_val = _cell(raw_row, columns, "ad_spend_vnd") or ""
            dlabel_val = _cell(raw_row, columns, "data_label") or default_data_label
            unit_val = _cell(raw_row, columns, "unit") or ""
            stype_val = _cell(raw_row, columns, "shop_type") or ""
            vname_val = _cell(raw_row, columns, "variant_name") or ""
            lprice_val = _cell(raw_row, columns, "list_price_vnd") or ""
            ptype_val = _cell(raw_row, columns, "promo_type") or ""

            for m_key, m_col_idx in wide_metric_cols.items():
                cell_val = raw_row[m_col_idx] if m_col_idx < len(raw_row) else None
                if cell_val is None or str(cell_val).strip() == "":
                    continue
                unpivoted_rows.append((
                    period_val,
                    m_key,
                    cell_val,
                    curr_val if m_key in {"gmv", "price"} else "",
                    plat_val,
                    reg_val,
                    cat_val,
                    cat_l1_val,
                    cat_l2_val,
                    pid_val,
                    pname_val,
                    sid_val,
                    sname_val,
                    sref_val,
                    surl_val,
                    tch_val,
                    source_val,
                    units_val,
                    cc_val,
                    comm_val,
                    ad_val,
                    dlabel_val,
                    unit_val,
                    stype_val,
                    vname_val,
                    lprice_val,
                    ptype_val,
                ))
        rows = unpivoted_rows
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
            if currency == "VND" and metric in {"gmv", "price"}:
                value = float(round(value))
            if metric == "orders" and not value.is_integer():
                raise ValueError("orders phải là số nguyên")
            raw_units = _cell(row, columns, "units")
            units = _number(raw_units) if raw_units is not None and str(raw_units).strip() else 0
            if not units.is_integer():
                raise ValueError("units phải là số nguyên không âm")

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

            traffic_channel = _canonical_traffic_channel(_cell(row, columns, "traffic_channel"))
            platform = str(_cell(row, columns, "platform") or "other").strip()[:60] or "other"
            category = str(_cell(row, columns, "category") or "").strip()[:160]
            category_l1 = _canonical_category(_cell(row, columns, "category_l1") or category)
            category_l2 = str(_cell(row, columns, "category_l2") or "").strip()[:160]
            source = _canonical_source(_cell(row, columns, "source"), source_ref, platform)
            raw_creators = _cell(row, columns, "creator_count")
            creator_count = 0
            if raw_creators is not None and str(raw_creators).strip() != "":
                c_val = _number(raw_creators)
                if not c_val.is_integer():
                    raise ValueError("creator_count phải là số nguyên không âm")
                creator_count = int(c_val)

            raw_comm = _cell(row, columns, "commission_pct")
            commission_pct = 0.0
            if raw_comm is not None and str(raw_comm).strip() != "":
                commission_pct = _number(str(raw_comm).replace("%", ""))
                if commission_pct > 100.0:
                    raise ValueError("commission_pct phải nằm trong khoảng 0 đến 100")

            raw_ads = _cell(row, columns, "ad_spend_vnd")
            ad_spend_vnd = 0.0
            if raw_ads is not None and str(raw_ads).strip() != "":
                ad_spend_vnd = round(_number(raw_ads))

            shop_type = _canonical_shop_type(_cell(row, columns, "shop_type"))
            variant_name = str(_cell(row, columns, "variant_name") or "").strip()[:160]
            raw_list_price = _cell(row, columns, "list_price_vnd")
            list_price_vnd = 0.0
            if raw_list_price is not None and str(raw_list_price).strip() != "":
                list_price_vnd = round(_number(raw_list_price))
            promo_type = _canonical_promo_type(_cell(row, columns, "promo_type"))

            observations.append({
                "metric": metric,
                "metric_value": value,
                "unit": unit[:40],
                "currency": currency,
                "period": (
                    period_start[:4]
                    if granularity == "year"
                    else period_start[:7]
                    if granularity == "month"
                    else f"{period_start[:4]}-Q{((int(period_start[5:7]) - 1) // 3) + 1}"
                    if granularity == "quarter"
                    else period_start
                ),
                "period_start": period_start,
                "period_end": period_end,
                "period_granularity": granularity,
                "platform": platform,
                "region": str(_cell(row, columns, "region") or "").strip()[:120],
                "category": category,
                "category_l1": category_l1,
                "category_l2": category_l2,
                "product_id": str(_cell(row, columns, "product_id") or "").strip()[:120],
                "product_name": str(_cell(row, columns, "product_name") or "").strip()[:240],
                "seller_id": str(_cell(row, columns, "seller_id") or "").strip()[:120],
                "shop_id": str(_cell(row, columns, "seller_id") or "").strip()[:120],
                "seller_name": str(_cell(row, columns, "seller_name") or "").strip()[:240],
                "source_ref": source_ref[:240],
                "source": source,
                "units": int(units),
                "source_url": source_url[:1000],
                "traffic_channel": traffic_channel,
                "creator_count": creator_count,
                "commission_pct": round(commission_pct, 2),
                "ad_spend_vnd": int(ad_spend_vnd),
                "shop_type": shop_type,
                "variant_name": variant_name,
                "list_price_vnd": int(list_price_vnd),
                "promo_type": promo_type,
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
        identity_parts = [
            str(observation[key])
            for key in (
                "platform", "source_ref", "metric", "period_start", "period_end",
                "currency", "region", "category", "product_id", "product_name",
                "seller_id",
            )
        ]
        if observation["variant_name"] or observation["shop_type"]:
            identity_parts.extend([observation["variant_name"], observation["shop_type"]])
        if observation.get("traffic_channel") or observation.get("promo_type"):
            identity_parts.extend([str(observation.get("traffic_channel") or ""), str(observation.get("promo_type") or "")])
        identity = "|".join(identity_parts)
        observation["observation_key"] = hashlib.sha256(identity.encode("utf-8")).hexdigest()
    return observations


SAMPLE_MARKET_SOURCE_REF = "VIETBIZ-SAMPLE-TMDT-2026"


def build_sample_market_observations_csv() -> bytes:
    """Return a rich 216-observation Kalodata-grade Vietnamese e-commerce dataset (TikTok Shop, Shopee, Lazada, Tiki)."""
    headers = (
        "period,metric,value,currency,platform,region,category,"
        "product_id,product_name,seller_id,seller_name,source_ref,data_label,"
        "traffic_channel,creator_count,commission_pct,ad_spend_vnd,shop_type,promo_type"
    )
    # Synthetic dataset: 18 SKUs, 15 shops, 4 platforms, 6 consecutive months.
    sku_specs = [
        # (sku, name, platform, region, category, seller_id, seller_name, channel, comm_pct, shop_type, promo_type, price_vnd, monthly_orders, ad_ratio, koc_base)
        ("TT-SERUM-B5", "Serum B5 Phục Hồi Da Cấp Ẩm 30ml", "TikTok Shop", "TP.HCM", "Làm đẹp & Chăm sóc da", "SHOP-BM01", "BeautyLab Official VN", "live", 12.0, "mall", "megalive", 245000, [920, 1150, 1420, 1680], 0.14, 42),
        ("TT-KCN-OIL", "Kem Chống Nắng Kiềm Dầu SPF50+ 50ml", "TikTok Shop", "TP.HCM", "Làm đẹp & Chăm sóc da", "SHOP-BM02", "DermaCare Skin Studio", "affiliate", 15.0, "normal", "flash_sale", 185000, [1100, 1340, 1620, 1890], 0.09, 68),
        ("SP-NTT-400", "Nước Tẩy Trang Micellar Dịu Nhẹ 400ml", "Shopee", "TP.HCM", "Làm đẹp & Chăm sóc da", "SHOP-BM01", "BeautyLab Official VN", "search", 8.0, "mall", "voucher", 159000, [1450, 1580, 1790, 2050], 0.11, 24),
        ("TT-SON-VEL", "Son Kem Lì Nhung Mịn Lâu Trôi", "TikTok Shop", "Hà Nội", "Làm đẹp & Chăm sóc da", "SHOP-BM03", "Velvet Lip Cosmetics", "video", 14.0, "normal", "combo", 139000, [850, 1020, 1280, 1540], 0.10, 55),
        ("SP-BINH-316", "Bình Giữ Nhiệt Inox 316 Hiển Thị Nhiệt Độ 800ml", "Shopee", "TP.HCM", "Nhà cửa & Đời sống", "SHOP-GD01", "Gia Dụng Việt Official", "search", 8.5, "normal", "flash_sale", 189000, [780, 940, 1180, 1460], 0.10, 19),
        ("TT-BINH-316", "Bình Giữ Nhiệt Inox 316 Cao Cấp Kèm Ống Hút", "TikTok Shop", "TP.HCM", "Nhà cửa & Đời sống", "SHOP-GD02", "EcoLife Home Vietnam", "video", 12.0, "normal", "freeship", 168000, [620, 810, 1050, 1320], 0.11, 48),
        ("SP-DEN-LED", "Đèn Bàn Học LED Chống Cận Cảm Ứng Sạc USB", "Shopee", "Hà Nội", "Nhà cửa & Đời sống", "SHOP-GD03", "HomeTech Smart Living", "search", 9.0, "mall", "voucher", 328000, [410, 490, 580, 690], 0.12, 22),
        ("SP-HOP-THUCPHAM", "Bộ 6 Hộp Bảo Quản Thực Phẩm Tủ Lạnh Kháng Khuẩn", "Shopee", "TP.HCM", "Nhà cửa & Đời sống", "SHOP-GD01", "Gia Dụng Việt Official", "shop", 7.5, "normal", "combo", 145000, [950, 1080, 1240, 1390], 0.08, 14),
        ("TT-DAM-MIDI", "Đầm Midi Công Sở Dáng Xòe Thiết Kế", "TikTok Shop", "TP.HCM", "Thời trang nữ", "SHOP-FS01", "Linh Chic Boutique", "live", 13.5, "normal", "megalive", 275000, [680, 840, 1060, 1290], 0.13, 36),
        ("TT-CARDIGAN-LEN", "Áo Khoác Cardigan Len Mỏng Hàn Quốc", "TikTok Shop", "Hà Nội", "Thời trang nữ", "SHOP-FS02", "Mây Closet Studio", "video", 14.5, "normal", "freeship", 155000, [920, 1100, 1350, 1580], 0.09, 52),
        ("SP-SET-DUI", "Set Bộ Đũi Nữ Ống Rộng Thoáng Mát", "Shopee", "TP.HCM", "Thời trang nữ", "SHOP-FS01", "Linh Chic Boutique", "affiliate", 11.0, "normal", "voucher", 215000, [540, 630, 760, 890], 0.09, 31),
        ("TT-TEE-250", "Áo Thun Cotton 250gsm Form Boxy Unisex", "TikTok Shop", "TP.HCM", "Thời trang Basic & Nam", "SHOP-MN01", "Local Tee Studio", "live", 12.5, "normal", "megalive", 159000, [880, 1080, 1320, 1560], 0.13, 46),
        ("SP-POLO-PIQ", "Áo Polo Nam Cá Sấu Pique Co Giãn 4 Chiều", "Shopee", "Hà Nội", "Thời trang Basic & Nam", "SHOP-MN02", "Basic Wear Official", "affiliate", 10.0, "mall", "voucher", 210000, [610, 720, 860, 1010], 0.10, 29),
        ("SP-NOI-MINI", "Nồi Cơm Điện Mini 1.2L Đa Năng Chống Dính", "Shopee", "TP.HCM", "Điện gia dụng & Thiết bị", "SHOP-EL01", "SunHome Appliances Mall", "shop", 8.0, "mall", "mall_day", 389000, [460, 530, 640, 750], 0.10, 18),
        ("TT-MAY-XAY", "Máy Xay Sinh Tố Cầm Tay Sạc Pin 6 Lưỡi Dao", "TikTok Shop", "Hà Nội", "Điện gia dụng & Thiết bị", "SHOP-EL02", "SmartKitchen VN", "video", 11.5, "normal", "flash_sale", 259000, [520, 670, 840, 1020], 0.11, 39),
        ("LZ-AM-INOX", "Ấm Siêu Tốc Inox 304 2 Lớp Cách Nhiệt 1.8L", "Lazada", "TP.HCM", "Điện gia dụng & Thiết bị", "SHOP-EL03", "ElectroMart Flagship", "shop", 7.0, "mall", "mall_day", 229000, [310, 350, 410, 460], 0.09, 12),
        ("SP-KHAN-UOT", "Thùng 10 Gói Khăn Ướt Hữu Cơ Cho Bé Không Mùi", "Shopee", "TP.HCM", "Mẹ & Bé / FMCG", "SHOP-MB01", "BabyCare Official Store", "search", 7.5, "mall", "combo", 175000, [1120, 1280, 1450, 1640], 0.08, 25),
        ("TK-HOP-CARTON", "Combo 50 Hộp Carton Sóng E Đóng Hàng TMĐT", "Tiki", "TP.HCM", "Nhà cửa & Đời sống", "SHOP-BB01", "Xưởng Bao Bì Nam Sài Gòn", "search", 5.5, "normal", "freeship", 65000, [650, 720, 810, 890], 0.07, 8),
    ]
    periods = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]
    rows: list[str] = []
    for (
        sku, name, plat, reg, cat, sid, sname, ch, comm, stype, ptype,
        base_price, ord_series, ad_ratio, koc_base
    ) in sku_specs:
        for idx, per in enumerate(periods):
            if idx < len(ord_series):
                orders = ord_series[idx]
            else:
                previous = ord_series[-1]
                before_previous = ord_series[-2]
                growth_rate = (previous / before_previous) - 1.0 if before_previous > 0 else 0.0
                orders = max(0, int(round(previous * (1.0 + growth_rate) ** (idx - len(ord_series) + 1))))
            # Slight realistic price drift (+0% to +2% across months)
            price = int(round(base_price * (1.0 + (idx - 1) * 0.005) / 1000.0)) * 1000
            gmv = orders * price
            ad_spend = int(round(gmv * ad_ratio))
            kocs = max(3, int(round(koc_base * (0.85 + idx * 0.10))))
            rows.append(
                f"{per},gmv,{gmv},VND,{plat},{reg},{cat},{sku},{name},{sid},{sname},{SAMPLE_MARKET_SOURCE_REF},synthetic,{ch},{kocs},{comm},{ad_spend},{stype},{ptype}"
            )
            rows.append(
                f"{per},orders,{orders},,{plat},{reg},{cat},{sku},{name},{sid},{sname},{SAMPLE_MARKET_SOURCE_REF},synthetic,{ch},{kocs},{comm},0,{stype},{ptype}"
            )
            rows.append(
                f"{per},price,{price},VND,{plat},{reg},{cat},{sku},{name},{sid},{sname},{SAMPLE_MARKET_SOURCE_REF},synthetic,{ch},{kocs},{comm},0,{stype},{ptype}"
            )
    return "\n".join([headers, *rows]).encode("utf-8")
