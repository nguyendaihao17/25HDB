"""Deterministic market analytics computations on normalized market_observations."""

import math
import statistics
from calendar import monthrange
from datetime import date, datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple


def _next_period_label(last_period: str, granularity: Optional[str], step: int = 1) -> str:
    """Compute forward period label for probabilistic forecast fan."""
    text = str(last_period or "").strip()
    if not text:
        return f"T+{step}"
    g = (granularity or "").lower()
    if g == "month" or (len(text) == 7 and text[4] == "-"):
        try:
            year, month = map(int, text[:7].split("-"))
            total_m = (year * 12 + (month - 1)) + step
            return f"{total_m // 12:04d}-{(total_m % 12) + 1:02d}"
        except ValueError:
            pass
    if g == "year" or (len(text) == 4 and text.isdigit()):
        try:
            return f"{int(text) + step:04d}"
        except ValueError:
            pass
    if g == "quarter":
        try:
            dt = datetime.strptime(text[:10], "%Y-%m-%d")
            month_index = dt.year * 12 + dt.month - 1 + (step * 3)
            year, month = divmod(month_index, 12)
            return f"{year:04d}-{month + 1:02d}-01"
        except ValueError:
            pass
    if len(text) == 10 and text[4] == "-" and text[7] == "-":
        try:
            dt = datetime.strptime(text, "%Y-%m-%d") + timedelta(days=step)
            return dt.strftime("%Y-%m-%d")
        except ValueError:
            pass
    return f"{text} (+{step})"


def _compute_damped_forecast_fan(
    period_totals: List[Tuple[str, float]],
    granularity: Optional[str],
    horizons: int = 2,
) -> Tuple[Optional[float], Optional[float], List[Dict[str, Any]]]:
    """Compute Exponential Damped Trend (phi=0.82) P10/P50/P90 probabilistic forecast fan."""
    if len(period_totals) < 6:
        return None, None, []
    ys = [max(0.0, float(v)) for _, v in period_totals]
    phi = 0.82
    alpha_h, beta_h = 0.55, 0.35
    level = ys[0]
    trend = (ys[1] - ys[0]) * 0.75
    fitted = [level]
    for actual_y in ys[1:]:
        one_step = max(0.0, level + phi * trend)
        fitted.append(one_step)
        next_level = alpha_h * actual_y + (1.0 - alpha_h) * one_step
        next_trend = beta_h * (next_level - level) + (1.0 - beta_h) * (phi * trend)
        level, trend = next_level, next_trend

    residuals = [a - f for a, f in zip(ys[1:], fitted[1:])]
    rmse = math.sqrt(sum(r * r for r in residuals) / max(1, len(residuals)))
    sigma = max(rmse, ys[-1] * 0.06)
    last_label = period_totals[-1][0]
    fan: List[Dict[str, Any]] = []
    for h in range(1, horizons + 1):
        damping = sum(phi ** j for j in range(1, h + 1))
        p50 = max(0.0, level + damping * trend)
        half_width = 1.2816 * sigma * math.sqrt(h)
        p10 = max(0.0, p50 - half_width)
        p90 = max(0.0, p50 + half_width)
        fan.append({
            "period_start": _next_period_label(last_label, granularity, h),
            "horizon": h,
            "p10": round(p10, 2),
            "p50": round(p50, 2),
            "p90": round(p90, 2),
        })
    proj_next = fan[0]["p50"]
    latest_y = ys[-1]
    proj_change = round(((proj_next - latest_y) / latest_y) * 100.0, 1) if latest_y > 0 else None
    return proj_next, proj_change, fan


def _periods_are_consecutive(periods: List[str], granularity: Optional[str]) -> bool:
    if len(periods) < 2:
        return False
    g = (granularity or "").lower()
    for previous, current in zip(periods, periods[1:]):
        try:
            if g == "year":
                expected = int(previous[:4]) + 1
                if int(current[:4]) != expected:
                    return False
            elif g == "month":
                year, month = map(int, previous[:7].split("-"))
                expected = year * 12 + month
                current_year, current_month = map(int, current[:7].split("-"))
                if current_year * 12 + current_month - 1 != expected:
                    return False
            elif g == "quarter":
                prior = datetime.strptime(previous[:10], "%Y-%m-%d")
                next_start = datetime.strptime(current[:10], "%Y-%m-%d")
                expected_index = prior.year * 4 + (prior.month - 1) // 3 + 1
                actual_index = next_start.year * 4 + (next_start.month - 1) // 3
                if actual_index != expected_index:
                    return False
            else:
                prior = datetime.strptime(previous[:10], "%Y-%m-%d")
                following = datetime.strptime(current[:10], "%Y-%m-%d")
                if (following - prior).days != 1:
                    return False
        except (ValueError, TypeError):
            return False
    return True


def _date_range_is_aligned(
    from_date: Optional[str],
    to_date: Optional[str],
    granularity: Optional[str],
) -> bool:
    if not from_date and not to_date:
        return True
    g = (granularity or "").lower()
    if g == "day":
        return True
    try:
        start = date.fromisoformat(from_date) if from_date else None
        end = date.fromisoformat(to_date) if to_date else None
        if g == "year":
            return (start is None or (start.month == 1 and start.day == 1)) and (
                end is None or (end.month == 12 and end.day == 31)
            )
        if g == "quarter":
            return (start is None or (start.month in {1, 4, 7, 10} and start.day == 1)) and (
                end is None
                or (
                    end.month in {3, 6, 9, 12}
                    and end.day == monthrange(end.year, end.month)[1]
                )
            )
        if g == "month":
            return (start is None or start.day == 1) and (
                end is None or end.day == monthrange(end.year, end.month)[1]
            )
    except ValueError:
        return False
    return False


def _growth_if_valid(previous: float, latest: float, metric: str) -> Optional[float]:
    minimum_baseline = 10.0 if metric == "orders" else 10_000.0
    if previous < minimum_baseline:
        return None
    growth = ((latest - previous) / previous) * 100.0
    if growth < -500.0 or growth > 500.0:
        return None
    return round(growth, 2)


def _confidence(observation_count: int, period_count: int) -> str:
    if observation_count >= 12 and period_count >= 6:
        return "Cao"
    if observation_count >= 6 and period_count >= 4:
        return "Vừa"
    if observation_count >= 2 and period_count >= 2:
        return "Thấp"
    return "Không đủ dữ liệu"


# Chuẩn phí sàn TMĐT Việt Nam 2026 (Phí cố định % + Phí hạ tầng 3.000đ/đơn + Thanh toán + Thuế khấu trừ HKD 1.5% NĐ 117/2025)
PLATFORM_FEE_BENCHMARKS: Dict[str, Dict[str, Any]] = {
    "shopee": {
        "take_rate_pct": 14.5,
        "mall_take_rate_pct": 16.5,
        "normal_take_rate_pct": 13.5,
        "fixed_fee_per_order_vnd": 3000,
        "tax_rate_pct": 1.5,
        "settlement_delay_days": 7,
        "return_rate_benchmark_pct": 5.5,
        "label": "Shopee Mall / Thường (Phí cố định ngành + Thanh toán + Hạ tầng 3.000đ/đơn)",
    },
    "tiktok shop": {
        "take_rate_pct": 13.0,
        "mall_take_rate_pct": 15.5,
        "normal_take_rate_pct": 12.5,
        "fixed_fee_per_order_vnd": 3000,
        "tax_rate_pct": 1.5,
        "settlement_delay_days": 8,
        "return_rate_benchmark_pct": 7.5,
        "label": "TikTok Shop Mall / Thường (Phí sàn + Thanh toán + Hạ tầng 3.000đ/đơn)",
    },
    "lazada": {
        "take_rate_pct": 12.5,
        "mall_take_rate_pct": 14.5,
        "normal_take_rate_pct": 12.0,
        "fixed_fee_per_order_vnd": 3000,
        "tax_rate_pct": 1.5,
        "settlement_delay_days": 7,
        "return_rate_benchmark_pct": 5.0,
        "label": "Lazada Mall / Thường (Phí cố định + Thanh toán + Hạ tầng 3.000đ/đơn)",
    },
    "tiki": {
        "take_rate_pct": 12.0,
        "mall_take_rate_pct": 13.5,
        "normal_take_rate_pct": 11.5,
        "fixed_fee_per_order_vnd": 3000,
        "tax_rate_pct": 1.5,
        "settlement_delay_days": 10,
        "return_rate_benchmark_pct": 3.5,
        "label": "Tiki Trading / Marketplace (Phí sàn + Hạ tầng 3.000đ/đơn)",
    },
}


def _platform_benchmark(platform_name: str, shop_type: Optional[str] = None) -> Dict[str, Any]:
    norm = (platform_name or "").strip().lower()
    st_norm = (shop_type or "").strip().lower()
    matched: Optional[Dict[str, Any]] = None
    for key, bench in PLATFORM_FEE_BENCHMARKS.items():
        if key in norm:
            matched = dict(bench)
            break
    if matched is None:
        matched = {
            "take_rate_pct": 13.5,
            "mall_take_rate_pct": 15.5,
            "normal_take_rate_pct": 13.0,
            "fixed_fee_per_order_vnd": 3000,
            "tax_rate_pct": 1.5,
            "settlement_delay_days": 7,
            "return_rate_benchmark_pct": 5.5,
            "label": "Sàn TMĐT tiêu chuẩn (Phí sàn + Thanh toán + Hạ tầng 3.000đ/đơn)",
        }
    if "mall" in st_norm:
        matched["take_rate_pct"] = matched["mall_take_rate_pct"]
    elif "normal" in st_norm:
        matched["take_rate_pct"] = matched["normal_take_rate_pct"]
    return matched


def _get_market_observation_columns(db: Any) -> set[str]:
    try:
        rows = db.execute("PRAGMA table_info(market_observations)")
        return {str(r["name"]) for r in rows if "name" in r.keys()} if rows else set()
    except Exception:
        return set()


def _concentration_tier(cr4_pct: Optional[float]) -> str:
    if cr4_pct is None:
        return "UNKNOWN"
    if cr4_pct >= 70.0:
        return "CONCENTRATED"
    if cr4_pct >= 40.0:
        return "MODERATE"
    return "FRAGMENTED"


def _format_vnd_compact(value: float) -> str:
    if value >= 1_000_000:
        millions = value / 1_000_000
        return f"{millions:.1f}tr" if millions % 1 else f"{int(millions)}tr"
    if value >= 1_000:
        thousands = value / 1_000
        return f"{thousands:.0f}k"
    return f"{int(round(value))}"


def _build_price_buckets(
    db: Any,
    workspace: str,
    common_where_sql: str,
    common_params: List[Any],
    currency: Optional[str],
    currencies: List[str],
) -> List[Dict[str, Any]]:
    """Group observed products into price tiers without mixing currencies."""
    resolved_currency = currency or (currencies[0] if len(currencies) == 1 else None)
    if not resolved_currency and currencies:
        return []

    price_where = f"{common_where_sql} AND metric = 'price'"
    price_params = list(common_params)
    if resolved_currency:
        price_where += " AND currency = ?"
        price_params.append(resolved_currency)

    product_prices = db.execute(
        f"""
        SELECT CASE WHEN product_id != '' THEN product_id ELSE product_name END AS item_key,
               AVG(metric_value) AS avg_price,
               COUNT(*) AS observation_count
        FROM market_observations_valid
        WHERE {price_where}
          AND COALESCE(NULLIF(product_id, ''), NULLIF(product_name, '')) IS NOT NULL
        GROUP BY item_key
        """,
        tuple(price_params),
    )
    if not product_prices:
        return []

    # Map order volume & GMV per item_key under the same non-metric filters
    order_rows = db.execute(
        f"""
        SELECT CASE WHEN product_id != '' THEN product_id ELSE product_name END AS item_key,
               SUM(metric_value) AS total_orders
        FROM market_observations_valid
        WHERE {common_where_sql} AND metric = 'orders'
          AND COALESCE(NULLIF(product_id, ''), NULLIF(product_name, '')) IS NOT NULL
        GROUP BY item_key
        """,
        tuple(common_params),
    )
    orders_by_item = {row["item_key"]: float(row["total_orders"] or 0) for row in order_rows}

    gmv_where = f"{common_where_sql} AND metric = 'gmv'"
    gmv_params = list(common_params)
    if resolved_currency:
        gmv_where += " AND currency = ?"
        gmv_params.append(resolved_currency)
    gmv_rows = db.execute(
        f"""
        SELECT CASE WHEN product_id != '' THEN product_id ELSE product_name END AS item_key,
               SUM(metric_value) AS total_gmv
        FROM market_observations_valid
        WHERE {gmv_where}
          AND COALESCE(NULLIF(product_id, ''), NULLIF(product_name, '')) IS NOT NULL
        GROUP BY item_key
        """,
        tuple(gmv_params),
    )
    gmv_by_item = {row["item_key"]: float(row["total_gmv"] or 0) for row in gmv_rows}
    total_bucketed_gmv = sum(gmv_by_item.values())

    prices = sorted(float(row["avg_price"]) for row in product_prices if row["avg_price"] is not None)
    if not prices:
        return []

    min_p, max_p = prices[0], prices[-1]
    if max_p <= min_p:
        boundaries = [(min_p, max_p)]
    else:
        span = max_p - min_p
        step = span / 4.0
        boundaries = [
            (min_p + step * idx, min_p + step * (idx + 1))
            for idx in range(4)
        ]

    buckets: List[Dict[str, Any]] = []
    for idx, (low, high) in enumerate(boundaries):
        is_last = idx == len(boundaries) - 1
        label = (
            _format_vnd_compact(low)
            if low == high
            else f"{_format_vnd_compact(low)} – {_format_vnd_compact(high)}"
        )
        matched_items = [
            row
            for row in product_prices
            if (float(row["avg_price"]) >= low and (float(row["avg_price"]) <= high if is_last else float(row["avg_price"]) < high))
        ]
        if not matched_items and len(boundaries) > 1:
            buckets.append({
                "label": label,
                "min_price": round(low, 2),
                "max_price": round(high, 2),
                "currency": resolved_currency or "",
                "product_count": 0,
                "observation_count": 0,
                "total_orders": 0,
                "total_gmv": 0.0,
                "gmv_share_pct": 0.0,
                "avg_price": round((low + high) / 2.0, 2),
            })
            continue

        avg_bucket_price = (
            sum(float(r["avg_price"]) for r in matched_items) / len(matched_items)
            if matched_items
            else 0.0
        )
        total_orders = sum(orders_by_item.get(r["item_key"], 0.0) for r in matched_items)
        total_gmv = sum(gmv_by_item.get(r["item_key"], 0.0) for r in matched_items)
        gmv_share_pct = round((total_gmv / total_bucketed_gmv) * 100.0, 1) if total_bucketed_gmv > 0 else 0.0
        buckets.append({
            "label": label,
            "min_price": round(low, 2),
            "max_price": round(high, 2),
            "currency": resolved_currency or "",
            "product_count": len(matched_items),
            "observation_count": sum(int(r["observation_count"] or 0) for r in matched_items),
            "total_orders": int(round(total_orders)),
            "total_gmv": round(total_gmv, 2),
            "gmv_share_pct": gmv_share_pct,
            "avg_price": round(avg_bucket_price, 2),
        })
    return buckets


def _build_category_scorecards(
    db: Any,
    common_where_sql: str,
    common_params: List[Any],
    resolved_currency: Optional[str],
    from_date: Optional[str],
    to_date: Optional[str],
) -> List[Dict[str, Any]]:
    """Compute Category Opportunity Scorecards."""
    cat_expr = "COALESCE(NULLIF(m.category_l1, ''), m.category)"
    cat_where = f"{common_where_sql} AND {cat_expr} != ''"
    rows = db.execute(
        f"""
        SELECT
            {cat_expr} AS category,
            MAX(CASE WHEN currency != '' THEN currency ELSE '' END) AS currency,
            SUM(CASE WHEN metric = 'gmv' THEN metric_value ELSE 0 END) AS gmv_total,
            SUM(CASE WHEN metric = 'orders' THEN metric_value ELSE 0 END) AS orders_total,
            SUM(CASE WHEN metric = 'orders' AND EXISTS (
                SELECT 1
                FROM market_observations_valid AS gmv_observation
                WHERE gmv_observation.workspace_id = m.workspace_id
                  AND gmv_observation.metric = 'gmv'
                  AND gmv_observation.metric_value > 0
                  AND gmv_observation.platform = m.platform
                  AND gmv_observation.period_start = m.period_start
                  AND gmv_observation.period_end = m.period_end
                  AND gmv_observation.period_granularity = m.period_granularity
                  AND COALESCE(NULLIF(gmv_observation.product_id, ''), NULLIF(gmv_observation.product_name, '')) =
                      COALESCE(NULLIF(m.product_id, ''), NULLIF(m.product_name, ''))
                  AND COALESCE(NULLIF(gmv_observation.category_l1, ''), gmv_observation.category) =
                      COALESCE(NULLIF(m.category_l1, ''), m.category)
            ) THEN metric_value ELSE 0 END) AS paired_orders_total,
            AVG(CASE WHEN metric = 'price' THEN metric_value ELSE NULL END) AS avg_price,
            COUNT(DISTINCT NULLIF(CASE WHEN product_id != '' THEN product_id ELSE product_name END, '')) AS product_count,
            COUNT(DISTINCT NULLIF(CASE WHEN seller_id != '' THEN seller_id ELSE seller_name END, '')) AS seller_count,
            COUNT(*) AS observation_count
        FROM market_observations_valid AS m
        WHERE {cat_where}
        GROUP BY {cat_expr}
        ORDER BY gmv_total DESC, orders_total DESC
        """,
        tuple(common_params),
    )
    if not rows:
        return []

    period_rows = db.execute(
        f"""
        SELECT {cat_expr} AS category, m.period_start, m.period_granularity,
               SUM(CASE WHEN metric = 'gmv' THEN metric_value ELSE 0 END) AS period_gmv,
               SUM(CASE WHEN metric = 'orders' THEN metric_value ELSE 0 END) AS period_orders
        FROM market_observations_valid AS m
        WHERE {cat_where}
        GROUP BY {cat_expr}, period_start, period_granularity
        ORDER BY category ASC, period_start ASC
        """,
        tuple(common_params),
    )
    cat_periods: Dict[str, List[Tuple[str, str, float, float]]] = {}
    for prow in period_rows:
        cat_periods.setdefault(str(prow["category"]), []).append(
            (
                str(prow["period_start"]),
                str(prow["period_granularity"]),
                float(prow["period_gmv"] or 0),
                float(prow["period_orders"] or 0),
            )
        )

    seller_cat_rows = db.execute(
        f"""
        SELECT {cat_expr} AS category,
               COALESCE(NULLIF(seller_id, ''), NULLIF(seller_name, '')) AS seller_key,
               SUM(CASE WHEN metric = 'gmv' THEN metric_value ELSE 0 END) AS seller_gmv,
               SUM(CASE WHEN metric = 'orders' THEN metric_value ELSE 0 END) AS seller_orders
        FROM market_observations_valid AS m
        WHERE {cat_where} AND COALESCE(NULLIF(seller_id, ''), NULLIF(seller_name, '')) IS NOT NULL
        GROUP BY {cat_expr}, seller_key
        ORDER BY category ASC, seller_gmv DESC, seller_orders DESC
        """,
        tuple(common_params),
    )
    sellers_by_cat: Dict[str, List[Tuple[float, float]]] = {}
    for srow in seller_cat_rows:
        seller_gmv = float(srow["seller_gmv"] or 0)
        seller_orders = float(srow["seller_orders"] or 0)
        if seller_gmv > 0 or seller_orders > 0:
            sellers_by_cat.setdefault(str(srow["category"]), []).append((seller_gmv, seller_orders))

    plat_rows = db.execute(
        f"""
        SELECT {cat_expr} AS category, m.platform, SUM(CASE WHEN metric = 'gmv' THEN metric_value ELSE 0 END) AS plat_gmv
        FROM market_observations_valid AS m
        WHERE {cat_where}
        GROUP BY {cat_expr}, platform
        ORDER BY category ASC, plat_gmv DESC
        """,
        tuple(common_params),
    )
    top_plat_by_cat: Dict[str, str] = {}
    for prow in plat_rows:
        c = str(prow["category"])
        if c not in top_plat_by_cat:
            top_plat_by_cat[c] = str(prow["platform"] or "Shopee")

    total_all_gmv = sum(float(r["gmv_total"] or 0) for r in rows)
    total_all_orders = sum(float(r["orders_total"] or 0) for r in rows)

    scorecards: List[Dict[str, Any]] = []
    for row in rows:
        cat_name = str(row["category"])
        gmv_val = float(row["gmv_total"] or 0)
        orders_val = int(round(float(row["orders_total"] or 0)))
        paired_orders = int(round(float(row["paired_orders_total"] or 0)))
        aov_val = round(gmv_val / paired_orders) if paired_orders > 0 and gmv_val > 0 else None

        hist = cat_periods.get(cat_name, [])
        cat_growth: Optional[float] = None
        history_granularity = hist[-1][1] if hist else ""
        consecutive_history = (
            len(hist) >= 2
            and all(item[1] == history_granularity for item in hist)
            and _periods_are_consecutive([item[0] for item in hist], history_granularity)
            and _date_range_is_aligned(from_date, to_date, history_granularity)
        )
        if consecutive_history:
            prev_g, last_g = hist[-2][2], hist[-1][2]
            prev_o, last_o = hist[-2][3], hist[-1][3]
            if prev_g > 0 and last_g >= 0:
                cat_growth = _growth_if_valid(prev_g, last_g, "gmv")
            elif prev_o > 0 and last_o >= 0:
                cat_growth = _growth_if_valid(prev_o, last_o, "orders")

        seller_metrics = sellers_by_cat.get(cat_name, [])
        use_gmv_for_category_share = sum(metric_values[0] for metric_values in seller_metrics) > 0
        s_vals = sorted(
            (
                metric_values[0] if use_gmv_for_category_share else metric_values[1]
                for metric_values in seller_metrics
            ),
            reverse=True,
        )
        cat_cr4: Optional[float] = None
        if len(s_vals) >= 5 and sum(s_vals) > 0:
            cat_cr4 = round((sum(s_vals[:4]) / sum(s_vals)) * 100.0, 1)

        # Opportunity Score (0-100): Demand share (35) + Growth momentum (40) + Entry room / fragmentation (25)
        demand_share = (gmv_val / total_all_gmv) if total_all_gmv > 0 else ((orders_val / total_all_orders) if total_all_orders > 0 else 0.0)
        demand_pts = min(35.0, demand_share * 110.0)
        growth_pts = min(40.0, max(0.0, 20.0 + (cat_growth * 0.65))) if cat_growth is not None else 0.0
        entry_room = (100.0 - cat_cr4) / 100.0 if cat_cr4 is not None else 0.0
        entry_pts = min(25.0, max(5.0, entry_room * 35.0))
        score_available = cat_growth is not None and cat_cr4 is not None and (gmv_val > 0 or orders_val > 0)
        opp_score = (
            int(round(min(99.0, max(0.0, demand_pts + growth_pts + entry_pts))))
            if score_available
            else None
        )

        if opp_score is None:
            strategy = "Chưa đủ dữ liệu để chấm điểm"
        elif opp_score >= 75:
            strategy = "Ưu tiên thâm nhập (Nhu cầu & Đà tăng cao)"
        elif opp_score >= 55:
            strategy = "Tiềm năng ổn định (Cạnh tranh bằng giá vốn/USP)"
        else:
            strategy = "Thị trường hẹp / Bão hòa — cân nhắc kỹ"

        scorecards.append({
            "category": cat_name,
            "currency": row["currency"] or (resolved_currency or "VND"),
            "gmv_total": round(gmv_val, 2),
            "orders_total": orders_val,
            "aov": aov_val,
            "product_count": int(row["product_count"] or 0),
            "seller_count": int(row["seller_count"] or 0),
            "growth_pct": cat_growth,
            "cr4_pct": cat_cr4,
            "dominant_platform": top_plat_by_cat.get(cat_name, "Shopee"),
            "opportunity_score": opp_score,
            "score_components": {
                "demand": round(demand_pts, 1),
                "growth": round(growth_pts, 1) if cat_growth is not None else None,
                "competition": round(entry_pts, 1) if cat_cr4 is not None else None,
            },
            "strategy_label": strategy,
            "confidence": _confidence(int(row["observation_count"] or 0), len(hist)),
            "sparkline": [
                {"period": point[0], "gmv": point[2], "orders": point[3]}
                for point in hist
            ],
        })
    scorecards.sort(key=lambda x: (x["opportunity_score"] is None, -(x["opportunity_score"] or 0), -x["gmv_total"]))
    return scorecards[:12]


def compute_extended_market_analytics(
    db: Any,
    workspace: str,
    metric: str,
    granularity: Optional[str],
    platform: Optional[str],
    category: Optional[str],
    region: Optional[str],
    currency: Optional[str],
    from_date: Optional[str],
    to_date: Optional[str],
    currencies: List[str],
    series: List[Dict[str, Any]],
    platforms: List[Dict[str, Any]],
    available_granularities: List[str],
    business_context: Optional[Dict[str, Any]] = None,
    product_limit: int = 50,
) -> Dict[str, Any]:
    """Compute cross-metric KPIs, growth, concentration, price tiers, leaderboards, and Enterprise Fit."""
    from backend.engines.true_margin_calculator import (
        calculate_sku_true_margin,
        estimate_recommended_max_cogs,
    )
    from backend.ai.schemas import SkuMarginInput

    if business_context is None and hasattr(db, "get_business_context"):
        try:
            business_context = db.get_business_context(workspace)
        except Exception:
            business_context = None

    obs_cols = _get_market_observation_columns(db)
    # Common filters WITHOUT metric constraint so we can pair GMV, orders, and price cleanly
    common_where = "workspace_id = ?"
    common_params: List[Any] = [workspace]
    for column, value in (
        ("period_granularity", granularity),
        ("platform", platform),
        ("region", region),
    ):
        if value:
            common_where += f" AND {column} = ?"
            common_params.append(value)
    if category:
        common_where += " AND COALESCE(NULLIF(category_l1, ''), category) = ?"
        common_params.append(category)
    if currency:
        common_where += " AND (currency = ? OR (metric = 'orders' AND currency = ''))"
        common_params.append(currency)
    if from_date:
        common_where += " AND period_end >= ?"
        common_params.append(from_date)
    if to_date:
        common_where += " AND period_start <= ?"
        common_params.append(to_date)

    resolved_currency = currency or (currencies[0] if len(currencies) == 1 else None)
    currency_ambiguous = not currency and len(set(currencies)) > 1
    unambiguous_currency = metric == "orders" or resolved_currency is not None
    unambiguous_granularity = bool(granularity) or len(available_granularities) <= 1

    # Detect mixed macro-summary rows (no product_id & no product_name) vs SKU-level rows
    sku_cond = "COALESCE(NULLIF(product_id, ''), NULLIF(product_name, '')) IS NOT NULL"
    macro_cond = "COALESCE(NULLIF(product_id, ''), NULLIF(product_name, '')) IS NULL"
    row_mix = db.execute(
        f"""
        SELECT
            SUM(CASE WHEN {sku_cond} THEN 1 ELSE 0 END) AS sku_cnt,
            SUM(CASE WHEN {macro_cond} THEN 1 ELSE 0 END) AS macro_cnt,
            SUM(CASE WHEN {macro_cond} AND metric = 'gmv' THEN metric_value ELSE 0 END) AS macro_gmv
        FROM market_observations
        WHERE {common_where}
        """,
        tuple(common_params),
    )
    sku_row_count = int(row_mix[0]["sku_cnt"] or 0) if row_mix else 0
    macro_row_count = int(row_mix[0]["macro_cnt"] or 0) if row_mix else 0
    macro_gmv_total = float(row_mix[0]["macro_gmv"] or 0) if row_mix else 0.0
    has_sku_rows = sku_row_count > 0
    has_macro_rows = macro_row_count > 0
    sku_where = f"{common_where} AND {sku_cond}"

    # When both macro summary rows and SKU rows exist, isolate SKU-level series & platforms
    # so macro aggregates (e.g. 429,700 tỷ VND with 0 orders) do not crush SKU charts/KPIs.
    effective_series = series
    effective_platforms = platforms
    sku_series_for_chart: Optional[List[Dict[str, Any]]] = None
    if has_macro_rows:
        agg_expr = "AVG(metric_value)" if metric == "price" else "SUM(metric_value)"
        sku_metric_where = f"{sku_where} AND metric = ?"
        sku_metric_params: List[Any] = list(common_params) + [metric]
        if currency:
            sku_metric_where += " AND currency = ?"
            sku_metric_params.append(currency)

        effective_series = []
        effective_platforms = []
        sku_series_for_chart = []
        if has_sku_rows:
            sku_series_rows = db.execute(
                f"""
                SELECT period_start, period_end, period_granularity, currency, platform,
                       {agg_expr} AS metric_value, COUNT(*) AS observation_count,
                       COUNT(DISTINCT NULLIF(CASE WHEN product_id != '' THEN product_id ELSE product_name END, '')) AS product_count
                FROM market_observations_valid
                WHERE {sku_metric_where}
                GROUP BY period_start, period_end, period_granularity, currency, platform
                ORDER BY period_start ASC, platform ASC, currency ASC
                LIMIT 240
                """,
                tuple(sku_metric_params),
            )
            sku_series_for_chart = [
                {
                    "period_start": r["period_start"],
                    "period_end": r["period_end"],
                    "granularity": r["period_granularity"],
                    "currency": r["currency"],
                    "platform": r["platform"],
                    "value": r["metric_value"],
                    "observation_count": r["observation_count"],
                    "product_count": r["product_count"],
                }
                for r in sku_series_rows
            ]
            effective_series = sku_series_for_chart

            sku_plat_rows = db.execute(
                f"""
                SELECT platform, currency, {agg_expr} AS metric_value, COUNT(*) AS observation_count
                FROM market_observations_valid
                WHERE {sku_metric_where}
                GROUP BY platform, currency
                ORDER BY metric_value DESC, platform ASC
                LIMIT 12
                """,
                tuple(sku_metric_params),
            )
            effective_platforms = [dict(r) for r in sku_plat_rows]
        else:
            # Macro rows (market totals without SKU/product identifiers) are valid data.
            # Keep them for the chart and platform share instead of replacing them
            # with an empty result as if the workspace had no observations.
            effective_series = series
            effective_platforms = platforms

    if currency_ambiguous:
        effective_platforms = []
        if metric != "orders":
            effective_series = []
            sku_series_for_chart = []

    # 1. Total metric value & period-over-period growth
    period_totals: List[Tuple[str, float]] = []
    if unambiguous_currency and effective_series:
        target_gran = (
            granularity
            if unambiguous_granularity
            else ("month" if "month" in (available_granularities or []) else (available_granularities[0] if available_granularities else None))
        )
        by_period: Dict[str, List[float]] = {}
        for point in effective_series:
            if target_gran and point.get("granularity") and point.get("granularity") != target_gran:
                continue
            by_period.setdefault(point["period_start"], []).append(float(point["value"]))
        for period_key in sorted(by_period.keys()):
            vals = by_period[period_key]
            agg_val = (sum(vals) / len(vals)) if metric == "price" else sum(vals)
            period_totals.append((period_key, agg_val))

    total_metric_value: Optional[float] = None
    if period_totals:
        if metric == "price":
            total_metric_value = round(sum(v for _, v in period_totals) / len(period_totals), 2)
        else:
            total_metric_value = round(sum(v for _, v in period_totals), 2)

    growth_pct: Optional[float] = None
    cagr_pct: Optional[float] = None
    volatility_cv_pct: Optional[float] = None
    period_count = len(period_totals)
    latest_period: Optional[str] = period_totals[-1][0] if period_totals else None
    previous_period: Optional[str] = period_totals[-2][0] if len(period_totals) >= 2 else None
    latest_value: Optional[float] = round(period_totals[-1][1], 2) if period_totals else None
    previous_value: Optional[float] = round(period_totals[-2][1], 2) if len(period_totals) >= 2 else None
    forecast_granularity: Optional[str] = granularity
    if not forecast_granularity and unambiguous_granularity and available_granularities:
        forecast_granularity = available_granularities[0]
    consecutive_periods = _periods_are_consecutive(
        [period for period, _ in period_totals],
        forecast_granularity,
    ) and _date_range_is_aligned(from_date, to_date, forecast_granularity)
    if (
        len(period_totals) >= 2
        and consecutive_periods
        and previous_value is not None
        and latest_value is not None
    ):
        growth_pct = _growth_if_valid(previous_value, latest_value, metric)
    projected_next_value: Optional[float] = None
    projected_change_pct: Optional[float] = None
    forecast_fan: List[Dict[str, Any]] = []
    peak_period: Optional[str] = None
    peak_value: Optional[float] = None
    if period_count >= 2:
        first_val = period_totals[0][1]
        last_val = period_totals[-1][1]
        if period_count >= 6 and consecutive_periods and first_val > 0 and last_val > 0:
            minimum_baseline = 10.0 if metric == "orders" else 10_000.0
            candidate_cagr = ((last_val / first_val) ** (1.0 / (period_count - 1)) - 1.0) * 100.0
            if first_val >= minimum_baseline and -500.0 <= candidate_cagr <= 500.0:
                cagr_pct = round(candidate_cagr, 2)
        mean_val = sum(v for _, v in period_totals) / period_count
        if mean_val > 0:
            variance = sum((v - mean_val) ** 2 for _, v in period_totals) / period_count
            volatility_cv_pct = round((math.sqrt(variance) / mean_val) * 100.0, 1)

        # Exponential Damped Trend (phi=0.82) + P10/P50/P90 probabilistic forecast fan
        effective_fan_gran = (
            forecast_granularity
            or (str(effective_series[0].get("granularity") or "") if effective_series else None)
        )
        if consecutive_periods and len(period_totals) >= 6:
            projected_next_value, projected_change_pct, forecast_fan = _compute_damped_forecast_fan(
                period_totals=period_totals,
                granularity=effective_fan_gran,
                horizons=2,
            )

        peak_pair = max(period_totals, key=lambda pair: pair[1])
        peak_period = peak_pair[0]
        peak_value = round(peak_pair[1], 2)

    # 2. Platform share_pct, AOV & E-commerce take-rate benchmarks (exclude 0-order macro rows from AOV)
    gmv_curr_filter = "AND currency = ?" if resolved_currency else ""
    aov_select_params: List[Any] = ([resolved_currency] if resolved_currency else []) + list(common_params)
    if has_sku_rows:
        plat_stats_rows = db.execute(
            f"""
            SELECT platform,
                   SUM(item_gmv) AS gmv_total,
                   SUM(item_orders) AS orders_total
            FROM (
                SELECT platform,
                       COALESCE(NULLIF(product_id, ''), NULLIF(product_name, '')) AS item_key,
                       period_start, period_end, period_granularity,
                       SUM(CASE WHEN metric = 'gmv' {gmv_curr_filter} THEN metric_value ELSE 0 END) AS item_gmv,
                       SUM(CASE WHEN metric = 'orders' THEN metric_value ELSE 0 END) AS item_orders
                FROM market_observations_valid
                WHERE {sku_where}
                GROUP BY platform, item_key, period_start, period_end, period_granularity
                HAVING item_orders > 0 AND item_gmv > 0
            )
            GROUP BY platform
            """,
            tuple(aov_select_params),
        )
    else:
        plat_stats_rows = db.execute(
            f"""
            SELECT platform,
                   SUM(CASE WHEN metric = 'gmv' {gmv_curr_filter} THEN metric_value ELSE 0 END) AS gmv_total,
                   SUM(CASE WHEN metric = 'orders' THEN metric_value ELSE 0 END) AS orders_total
            FROM market_observations_valid
            WHERE {sku_where}
            GROUP BY platform
            HAVING orders_total > 0
            """,
            tuple(aov_select_params),
        )
    plat_stats_map = {
        str(r["platform"] or ""): {
            "gmv_total": float(r["gmv_total"] or 0),
            "orders_total": int(round(float(r["orders_total"] or 0))),
        }
        for r in plat_stats_rows
    }

    enriched_platforms: List[Dict[str, Any]] = []
    if effective_platforms:
        total_plat = sum(float(p["metric_value"] or 0) for p in effective_platforms) if (unambiguous_currency and metric != "price") else 0.0
        for p in effective_platforms:
            item = dict(p)
            plat_key = str(item.get("platform") or "")
            bench = _platform_benchmark(plat_key)
            p_stats = plat_stats_map.get(plat_key, {"gmv_total": 0.0, "orders_total": 0})
            if total_plat > 0:
                item["share_pct"] = round((float(p["metric_value"] or 0) / total_plat) * 100.0, 1)
            else:
                item["share_pct"] = None
            total_deduction = float(bench["take_rate_pct"]) + float(bench["tax_rate_pct"])
            item["take_rate_pct"] = bench["take_rate_pct"]
            item["mall_take_rate_pct"] = bench["mall_take_rate_pct"]
            item["normal_take_rate_pct"] = bench["normal_take_rate_pct"]
            item["fixed_fee_per_order_vnd"] = bench["fixed_fee_per_order_vnd"]
            item["tax_rate_pct"] = bench["tax_rate_pct"]
            item["net_take_home_pct"] = round(100.0 - total_deduction, 1)
            item["settlement_delay_days"] = bench["settlement_delay_days"]
            item["return_rate_benchmark_pct"] = bench["return_rate_benchmark_pct"]
            item["orders_total"] = p_stats["orders_total"]
            item["aov"] = (
                round(p_stats["gmv_total"] / p_stats["orders_total"])
                if p_stats["orders_total"] > 0 and p_stats["gmv_total"] > 0
                else None
            )
            item["fee_note"] = bench["label"]
            enriched_platforms.append(item)

    # 3. Cross-metric AOV (GMV / orders) under the same SKU scope (excluding 0-order macro rows)
    gmv_where = f"{sku_where} AND metric = 'gmv'"
    gmv_params = list(common_params)
    if resolved_currency:
        gmv_where += " AND currency = ?"
        gmv_params.append(resolved_currency)

    gmv_totals_by_currency = db.execute(
        f"""
        SELECT currency, SUM(metric_value) AS total_gmv
        FROM market_observations_valid
        WHERE {gmv_where} AND currency != ''
        GROUP BY currency
        """,
        tuple(gmv_params),
    )
    orders_total_row = db.execute(
        f"SELECT SUM(metric_value) AS total_orders FROM market_observations_valid WHERE {sku_where} AND metric = 'orders'",
        tuple(common_params),
    )
    total_orders_all = float(orders_total_row[0]["total_orders"] or 0) if orders_total_row else 0.0
    total_gmv_all: Optional[float] = None
    aov_value: Optional[float] = None
    aov_currency: Optional[str] = None
    if len(gmv_totals_by_currency) == 1:
        total_gmv_all = round(float(gmv_totals_by_currency[0]["total_gmv"] or 0), 2)
        aov_currency = gmv_totals_by_currency[0]["currency"]
        aov_gmv_paired = sum(v["gmv_total"] for v in plat_stats_map.values())
        aov_orders_paired = sum(v["orders_total"] for v in plat_stats_map.values())
        if aov_orders_paired > 0 and aov_gmv_paired > 0:
            aov_value = round(aov_gmv_paired / aov_orders_paired, 2)

    # 4. Top Products Leaderboard (combining gmv, orders, avg_price, growth, BCG quadrant, True Margin COGS & Enterprise Fit)
    product_period_rows = db.execute(
        f"""
        SELECT
            COALESCE(NULLIF(product_id, ''), NULLIF(product_name, '')) AS item_key,
            period_start,
        period_granularity,
            SUM(CASE WHEN metric = 'gmv' THEN metric_value ELSE 0 END) AS period_gmv,
            SUM(CASE WHEN metric = 'orders' THEN metric_value ELSE 0 END) AS period_orders,
            CASE
                WHEN SUM(CASE WHEN metric = 'gmv' THEN ad_spend_vnd ELSE 0 END) > 0
                    THEN SUM(CASE WHEN metric = 'gmv' THEN ad_spend_vnd ELSE 0 END)
                ELSE MAX(ad_spend_vnd)
            END AS period_ad_spend
        FROM market_observations_valid
        WHERE {common_where}
          AND COALESCE(NULLIF(product_id, ''), NULLIF(product_name, '')) IS NOT NULL
        GROUP BY item_key, period_start, period_granularity
        ORDER BY item_key ASC, period_start ASC
        """,
        tuple(common_params),
    )
    prod_periods_map: Dict[str, List[Tuple[str, str, float, float]]] = {}
    prod_ads_map: Dict[str, float] = {}
    for prow in product_period_rows:
        ik = str(prow["item_key"])
        prod_periods_map.setdefault(ik, []).append(
            (
                str(prow["period_start"]),
                str(prow["period_granularity"]),
                float(prow["period_gmv"] or 0),
                float(prow["period_orders"] or 0),
            )
        )
        prod_ads_map[ik] = prod_ads_map.get(ik, 0.0) + float(prow["period_ad_spend"] or 0.0)

    extra_select_cols = []
    if "shop_type" in obs_cols:
        extra_select_cols.append("MAX(NULLIF(shop_type, '')) AS shop_type")
    if "variant_name" in obs_cols:
        extra_select_cols.append("MAX(NULLIF(variant_name, '')) AS variant_name")
    if "list_price_vnd" in obs_cols:
        extra_select_cols.append("AVG(CASE WHEN list_price_vnd > 0 THEN list_price_vnd ELSE NULL END) AS avg_list_price_vnd")
    if "promo_type" in obs_cols:
        extra_select_cols.append("MAX(NULLIF(promo_type, '')) AS promo_type")
    extra_select_sql = (",\n            " + ",\n            ".join(extra_select_cols)) if extra_select_cols else ""

    safe_product_limit = 0 if currency_ambiguous else max(1, min(200, int(product_limit)))
    product_rows = db.execute(
        f"""
        SELECT
            COALESCE(NULLIF(product_id, ''), NULLIF(product_name, '')) AS item_key,
            MAX(product_id) AS product_id,
            MAX(product_name) AS product_name,
            MAX(platform) AS platform,
            MAX(COALESCE(NULLIF(category_l1, ''), category)) AS category,
            MAX(region) AS region,
            MAX(seller_name) AS seller_name,
            MAX(CASE WHEN currency != '' THEN currency ELSE '' END) AS currency,
            MAX(NULLIF(traffic_channel, '')) AS traffic_channel,
            MAX(creator_count) AS creator_count,
            AVG(CASE WHEN commission_pct > 0 THEN commission_pct ELSE NULL END) AS avg_commission_pct,
            SUM(CASE WHEN metric = 'gmv' THEN metric_value ELSE 0 END) AS gmv_total,
            SUM(CASE WHEN metric = 'orders' THEN metric_value ELSE 0 END) AS orders_total,
            AVG(CASE WHEN metric = 'price' THEN metric_value ELSE NULL END) AS avg_price,
            COUNT(*) AS observation_count{extra_select_sql}
        FROM market_observations_valid
        WHERE {common_where}
          AND COALESCE(NULLIF(product_id, ''), NULLIF(product_name, '')) IS NOT NULL
        GROUP BY item_key
        ORDER BY gmv_total DESC, orders_total DESC, avg_price DESC
        LIMIT ?
        """,
        tuple(common_params + [safe_product_limit]),
    )

    has_biz_ctx = isinstance(business_context, dict) and business_context.get("initial_cash_vnd") is not None
    avail_capital_vnd = 0
    net_free_capital_30d_vnd = 0
    ctx_delay_days = 7
    if has_biz_ctx:
        init_cash = int(business_context.get("initial_cash_vnd") or 0)
        min_res = int(business_context.get("min_reserve_vnd") or 0)
        ctx_delay_days = int(business_context.get("platform_settlement_delay_days") or 7)
        avail_capital_vnd = max(0, init_cash - min_res)
        up_30d = sum(
            int(x.get("amount_vnd", 0))
            for x in (business_context.get("fixed_costs") or [])
            if isinstance(x, dict) and int(x.get("day", 1)) <= 30
        ) + sum(
            int(x.get("amount_vnd", 0))
            for x in (business_context.get("purchase_outflows") or [])
            if isinstance(x, dict) and int(x.get("day", 1)) <= 30
        )
        net_free_capital_30d_vnd = max(0, avail_capital_vnd - up_30d)
    fit_product_count = 0
    over_budget_count = 0

    avg_share_threshold = (100.0 / max(1, len(product_rows))) if product_rows else 15.0
    avg_growth_threshold = growth_pct if growth_pct is not None else 12.0

    top_products: List[Dict[str, Any]] = []
    agg_volume_effect = 0.0
    agg_price_effect = 0.0
    agg_delta_gmv = 0.0
    anomalies_count = 0

    for row in product_rows:
        item_key_str = str(row["item_key"] or "")
        gmv_val = float(row["gmv_total"] or 0)
        orders_val = int(round(float(row["orders_total"] or 0)))
        avg_p = row["avg_price"]
        if avg_p is None and orders_val > 0 and gmv_val > 0:
            avg_p = gmv_val / orders_val
        share_pct = (
            round((gmv_val / total_gmv_all) * 100.0, 1)
            if total_gmv_all and total_gmv_all > 0 and gmv_val > 0
            else (round((orders_val / total_orders_all) * 100.0, 1) if total_orders_all > 0 and orders_val > 0 else None)
        )

        # Period-over-period growth, Price-Volume decomposition & MAD anomaly detection
        p_history = prod_periods_map.get(item_key_str, [])
        prod_growth_pct: Optional[float] = None
        volume_effect_vnd: Optional[int] = None
        price_effect_vnd: Optional[int] = None
        growth_driver: Optional[str] = None
        p_granularity = p_history[-1][1] if p_history else ""
        p_history_consecutive = (
            len(p_history) >= 2
            and all(item[1] == p_granularity for item in p_history)
            and _periods_are_consecutive([item[0] for item in p_history], p_granularity)
            and _date_range_is_aligned(from_date, to_date, p_granularity)
        )
        if p_history_consecutive and not currency_ambiguous:
            prev_g, last_g = p_history[-2][2], p_history[-1][2]
            prev_o, last_o = p_history[-2][3], p_history[-1][3]
            if prev_g > 0 and last_g >= 0:
                prod_growth_pct = _growth_if_valid(prev_g, last_g, "gmv")
            elif prev_o > 0 and last_o >= 0:
                prod_growth_pct = _growth_if_valid(prev_o, last_o, "orders")

            if prev_g > 0 and prev_o > 0 and last_g > 0 and last_o > 0:
                p_prev = prev_g / prev_o
                p_last = last_g / last_o
                v_eff = (last_o - prev_o) * p_prev
                p_eff = (p_last - p_prev) * last_o
                delta_g = last_g - prev_g
                volume_effect_vnd = int(round(v_eff))
                price_effect_vnd = int(round(p_eff))
                agg_volume_effect += v_eff
                agg_price_effect += p_eff
                agg_delta_gmv += delta_g
                if delta_g < 0:
                    growth_driver = "CONTRACTION"
                elif abs(p_eff) <= max(1.0, abs(delta_g) * 0.15) and v_eff > 0:
                    growth_driver = "DEMAND_PULL"
                elif p_eff > 0 and v_eff >= 0:
                    growth_driver = "PREMIUMIZATION"
                elif p_eff < 0 and v_eff > abs(p_eff):
                    growth_driver = "PRICE_WAR"
                else:
                    growth_driver = "STABLE"

        anomaly_flag: Optional[str] = None
        anomaly_zscore: Optional[float] = None
        hist_series = [h[2] if h[2] > 0 else h[3] for h in p_history if (h[2] > 0 or h[3] > 0)]
        if len(hist_series) >= 3:
            baseline = hist_series[:-1]
            med = statistics.median(baseline)
            mad = statistics.median([abs(x - med) for x in baseline])
            scale = (1.4826 * mad) if mad > 0 else max(1.0, med * 0.12)
            z_score = (hist_series[-1] - med) / scale
            if abs(z_score) >= 2.5:
                anomaly_flag = "SPIKE_UP" if z_score > 0 else "DROP_ALERT"
                anomaly_zscore = round(z_score, 2)
                anomalies_count += 1

        prod_cv = 0.25
        if len(hist_series) >= 2:
            mean_h = sum(hist_series) / len(hist_series)
            if mean_h > 0:
                var_h = sum((x - mean_h) ** 2 for x in hist_series) / len(hist_series)
                prod_cv = math.sqrt(var_h) / mean_h

        # BCG Quadrant Classification
        eff_share = share_pct or 0.0
        eff_growth = prod_growth_pct if prod_growth_pct is not None else 0.0
        if share_pct is None or prod_growth_pct is None:
            bcg_quadrant = "UNKNOWN"
            bcg_label = "Chưa đủ dữ liệu"
        elif eff_share >= avg_share_threshold and eff_growth >= avg_growth_threshold:
            bcg_quadrant = "STAR"
            bcg_label = "Ngôi sao tăng trưởng"
        elif eff_share >= avg_share_threshold and eff_growth < avg_growth_threshold:
            bcg_quadrant = "CASH_COW"
            bcg_label = "Bò sữa dòng tiền"
        elif eff_share < avg_share_threshold and eff_growth >= avg_growth_threshold:
            bcg_quadrant = "RISING_NICHE"
            bcg_label = "Ngách mới nổi"
        else:
            bcg_quadrant = "SATURATED"
            bcg_label = "Cần tối ưu giá vốn"

        plat_name = row["platform"] or "other"
        shop_type = str(row["shop_type"] or "") if "shop_type" in row.keys() else ""
        variant_name = str(row["variant_name"] or "") if "variant_name" in row.keys() else ""
        avg_list_price = (
            round(float(row["avg_list_price_vnd"]), 2)
            if "avg_list_price_vnd" in row.keys() and row["avg_list_price_vnd"] is not None
            else None
        )
        promo_type = str(row["promo_type"] or "") if "promo_type" in row.keys() else ""

        bench = _platform_benchmark(plat_name, shop_type=shop_type)
        fee_pct = float(bench["take_rate_pct"])
        tax_pct = float(bench["tax_rate_pct"])
        fixed_fee_vnd = int(bench["fixed_fee_per_order_vnd"])
        ret_bench_pct = float(bench["return_rate_benchmark_pct"])
        take_rate = fee_pct + tax_pct
        ad_spend_val = prod_ads_map.get(item_key_str, 0.0)

        avg_p_num = round(float(avg_p), 2) if avg_p is not None else None
        est_net_rev = (
            max(0, round(avg_p_num * (1.0 - take_rate / 100.0)) - fixed_fee_vnd)
            if avg_p_num is not None
            else None
        )
        # Tính recommended_max_cogs từ True Margin Calculator (thay cho ngưỡng 34% cứng)
        est_ad_per_order = (
            int(round(ad_spend_val / orders_val))
            if ad_spend_val > 0 and orders_val > 0
            else None
        )
        recommended_max_cogs = (
            estimate_recommended_max_cogs(
                selling_price_vnd=int(round(avg_p_num)),
                platform_fee_pct=fee_pct,
                tax_rate_pct=tax_pct,
                fixed_fee_per_order_vnd=fixed_fee_vnd,
                return_rate_pct=ret_bench_pct,
                ad_spend_per_order_vnd=est_ad_per_order,
                target_margin_pct=20.0,
            )
            if avg_p_num is not None
            else None
        )

        # Enterprise Fit: Đánh giá biên ròng sau phí 3.000đ + thuế 1.5%, DIO rủi ro tồn kho & khả năng đáp ứng vốn
        prod_enterprise_fit: Optional[Dict[str, Any]] = None
        if avg_p_num is not None and avg_p_num > 0:
            cat_lower = str(row["category"] or "").lower()
            cogs_ratio = 0.40 if any(k in cat_lower for k in ("làm đẹp", "mỹ phẩm", "thời trang")) else 0.46
            est_cogs_ref = max(1, int(round(avg_p_num * cogs_ratio)))
            aff_comm_pct = round(float(row["avg_commission_pct"] or 0.0), 1)
            margin_check = calculate_sku_true_margin(
                SkuMarginInput(
                    sku=str(row["product_id"] or item_key_str),
                    product_name=str(row["product_name"] or item_key_str),
                    selling_price_vnd=max(1, int(round(avg_p_num))),
                    cogs_vnd=est_cogs_ref,
                    platform_fee_pct=fee_pct,
                    tax_rate_pct=tax_pct,
                    fixed_fee_per_order_vnd=fixed_fee_vnd,
                    return_rate_pct=ret_bench_pct,
                    return_cost_per_return_vnd=18000,
                    damage_rate_on_return_pct=15.0,
                    packaging_vnd=3000,
                    ad_spend_per_order_vnd=est_ad_per_order if est_ad_per_order is not None else int(round(avg_p_num * 0.10)),
                    affiliate_fee_pct=aff_comm_pct if str(row["traffic_channel"] or "") in {"affiliate", "live", "video"} else 0.0,
                    tax_regime="hkd",
                )
            )
            monthly_orders_est = max(1.0, orders_val / max(1, len(p_history)))
            est_daily_capture_units = max(0.5, (monthly_orders_est * 0.20) / 30.0)
            ref_batch_units = 100
            est_dio_days = round(ref_batch_units / est_daily_capture_units, 1)
            lot_capital_needed = ref_batch_units * est_cogs_ref
            if has_biz_ctx:
                max_aff_units = avail_capital_vnd // est_cogs_ref
                if margin_check.net_contribution_margin_vnd <= 0:
                    fit_status = "UNPROFITABLE"
                elif max_aff_units >= ref_batch_units and est_dio_days <= 60.0:
                    fit_status = "FIT"
                    fit_product_count += 1
                elif max_aff_units >= 30:
                    fit_status = "TIGHT"
                else:
                    fit_status = "OVER_BUDGET"
                    over_budget_count += 1
            else:
                max_aff_units = None
                fit_status = "NO_CONTEXT"

            prod_enterprise_fit = {
                "fit_status": fit_status,
                "available_capital_vnd": avail_capital_vnd if has_biz_ctx else None,
                "lot_100_capital_vnd": lot_capital_needed,
                "max_affordable_units": max_aff_units,
                "est_dio_days": est_dio_days,
                "est_net_margin_vnd": margin_check.net_contribution_margin_vnd,
                "est_net_margin_pct": margin_check.net_contribution_margin_pct,
                "fixed_fee_per_order_vnd": fixed_fee_vnd,
                "tax_rate_pct": tax_pct,
                "settlement_delay_days": ctx_delay_days if has_biz_ctx else int(bench["settlement_delay_days"]),
            }

        momentum_pts = min(32.0, max(0.0, (eff_growth + 10.0) * 0.55)) if prod_growth_pct is not None else 0.0
        take_home_pts = min(30.0, max(5.0, (100.0 - take_rate - ret_bench_pct) * 0.36))
        velocity_pts = max(5.0, 22.0 - float(bench["settlement_delay_days"]) * 1.4)
        stability_pts = 16.0 / (1.0 + prod_cv)
        risk_adjusted_score = (
            int(round(max(15.0, min(99.0, momentum_pts + take_home_pts + velocity_pts + stability_pts))))
            if prod_growth_pct is not None and share_pct is not None
            else None
        )

        top_products.append({
            "product_id": row["product_id"] or row["item_key"] or "",
            "product_name": row["product_name"] or row["item_key"] or "",
            "platform": plat_name,
            "shop_type": shop_type,
            "variant_name": variant_name,
            "avg_list_price_vnd": avg_list_price,
            "promo_type": promo_type,
            "category": row["category"] or "Chưa phân loại",
            "region": row["region"] or "",
            "seller_name": row["seller_name"] or "",
            "currency": row["currency"] or (resolved_currency or ""),
            "gmv_total": round(gmv_val, 2),
            "orders_total": orders_val,
            "avg_price": avg_p_num,
            "share_pct": share_pct,
            "growth_pct": prod_growth_pct,
            "bcg_quadrant": bcg_quadrant,
            "bcg_label": bcg_label,
            "platform_fee_pct": round(take_rate, 1),
            "fixed_fee_per_order_vnd": fixed_fee_vnd,
            "est_net_revenue_per_unit": est_net_rev,
            "recommended_max_cogs": recommended_max_cogs,
            "enterprise_fit": prod_enterprise_fit,
            "traffic_channel": str(row["traffic_channel"] or ""),
            "creator_count": int(row["creator_count"] or 0),
            "commission_pct": round(float(row["avg_commission_pct"] or 0.0), 1),
            "ad_spend_vnd": round(ad_spend_val, 2),
            "volume_effect_vnd": volume_effect_vnd,
            "price_effect_vnd": price_effect_vnd,
            "growth_driver": growth_driver,
            "anomaly_flag": anomaly_flag,
            "anomaly_zscore": anomaly_zscore,
            "risk_adjusted_score": risk_adjusted_score,
            "observation_count": int(row["observation_count"] or 0),
            "confidence": _confidence(int(row["observation_count"] or 0), len(p_history)),
            "sparkline": [
                {"period": point[0], "gmv": point[2], "orders": point[3]}
                for point in p_history
            ],
        })

    price_volume_decomposition: Optional[Dict[str, Any]] = None
    if agg_delta_gmv != 0 or agg_volume_effect != 0 or agg_price_effect != 0:
        if agg_delta_gmv < 0:
            dom_driver = "CONTRACTION"
        elif abs(agg_price_effect) <= max(1.0, abs(agg_delta_gmv) * 0.15) and agg_volume_effect > 0:
            dom_driver = "DEMAND_PULL"
        elif agg_price_effect > 0 and agg_volume_effect >= 0:
            dom_driver = "PREMIUMIZATION"
        elif agg_price_effect < 0 and agg_volume_effect > abs(agg_price_effect):
            dom_driver = "PRICE_WAR"
        else:
            dom_driver = "STABLE"
        price_volume_decomposition = {
            "total_delta_vnd": int(round(agg_delta_gmv)),
            "volume_effect_vnd": int(round(agg_volume_effect)),
            "price_effect_vnd": int(round(agg_price_effect)),
            "dominant_driver": dom_driver,
        }

    # 5. Top Sellers & Market Concentration (CR4 / HHI + CR4 Velocity)
    seller_rows = [] if currency_ambiguous else db.execute(
        f"""
        SELECT
            COALESCE(NULLIF(seller_id, ''), NULLIF(seller_name, '')) AS seller_key,
            MAX(seller_id) AS seller_id,
            MAX(seller_name) AS seller_name,
            MAX(platform) AS platform,
            MAX(region) AS region,
            MAX(CASE WHEN currency != '' THEN currency ELSE '' END) AS currency,
            SUM(CASE WHEN metric = 'gmv' THEN metric_value ELSE 0 END) AS gmv_total,
            SUM(CASE WHEN metric = 'orders' THEN metric_value ELSE 0 END) AS orders_total,
            COUNT(DISTINCT NULLIF(CASE WHEN product_id != '' THEN product_id ELSE product_name END, '')) AS product_count
        FROM market_observations_valid
        WHERE {common_where}
          AND COALESCE(NULLIF(seller_id, ''), NULLIF(seller_name, '')) IS NOT NULL
        GROUP BY seller_key
        ORDER BY gmv_total DESC, orders_total DESC
        """,
        tuple(common_params),
    )

    use_gmv_for_share = bool(total_gmv_all and total_gmv_all > 0 and any(float(r["gmv_total"] or 0) > 0 for r in seller_rows))
    seller_denominator = (
        sum(float(r["gmv_total"] or 0) for r in seller_rows)
        if use_gmv_for_share
        else sum(float(r["orders_total"] or 0) for r in seller_rows)
    )
    comparison_granularity = granularity or (
        available_granularities[0] if len(available_granularities) == 1 else None
    )

    top_sellers: List[Dict[str, Any]] = []
    shares: List[float] = []
    for idx, row in enumerate(seller_rows):
        gmv_val = float(row["gmv_total"] or 0)
        orders_val = int(round(float(row["orders_total"] or 0)))
        numerator = gmv_val if use_gmv_for_share else float(orders_val)
        share_pct = round((numerator / seller_denominator) * 100.0, 1) if seller_denominator > 0 else 0.0
        shares.append(share_pct)
        if idx < 50:
            top_sellers.append({
                "seller_id": row["seller_id"] or row["seller_key"] or "",
                "seller_name": row["seller_name"] or row["seller_key"] or "",
                "platform": row["platform"] or "other",
                "region": row["region"] or "",
                "currency": row["currency"] or (resolved_currency or ""),
                "gmv_total": round(gmv_val, 2),
                "orders_total": orders_val,
                "product_count": int(row["product_count"] or 0),
                "share_pct": share_pct,
            })

    enough_sellers = len([share for share in shares if share > 0]) >= 5
    cr4_pct = round(sum(shares[:4]), 1) if enough_sellers and seller_denominator > 0 else None
    hhi = round(sum(s * s for s in shares)) if enough_sellers and seller_denominator > 0 else None

    cr4_first_pct: Optional[float] = None
    cr4_last_pct: Optional[float] = None
    cr4_velocity_pct: Optional[float] = None
    saturation_warning = False
    seller_period_rows = db.execute(
        f"""
        SELECT period_start,
               COALESCE(NULLIF(seller_id, ''), NULLIF(seller_name, '')) AS seller_key,
               SUM(CASE WHEN metric = 'gmv' THEN metric_value ELSE 0 END) AS period_gmv,
               SUM(CASE WHEN metric = 'orders' THEN metric_value ELSE 0 END) AS period_orders
        FROM market_observations_valid
        WHERE {common_where}
          AND COALESCE(NULLIF(seller_id, ''), NULLIF(seller_name, '')) IS NOT NULL
        GROUP BY period_start, seller_key
        ORDER BY period_start ASC
        """,
        tuple(common_params),
    )
    period_seller_vals: Dict[str, List[float]] = {}
    seller_trends: Dict[str, List[Dict[str, Any]]] = {}
    for sprow in seller_period_rows:
        seller_key = str(sprow["seller_key"] or "")
        val = float(sprow["period_gmv"] or 0) if use_gmv_for_share else float(sprow["period_orders"] or 0)
        if val > 0:
            period_seller_vals.setdefault(str(sprow["period_start"]), []).append(val)
            seller_trends.setdefault(seller_key, []).append({
                "period": str(sprow["period_start"]),
                "gmv": float(sprow["period_gmv"] or 0),
                "orders": float(sprow["period_orders"] or 0),
            })
    for seller in top_sellers:
        seller["sparkline"] = seller_trends.get(str(seller["seller_id"]), [])
        seller["confidence"] = _confidence(
            int(seller["product_count"]),
            len(seller["sparkline"]),
        )
    sorted_sp_periods = sorted(period_seller_vals.keys())
    if len(sorted_sp_periods) >= 2 and _date_range_is_aligned(
        from_date,
        to_date,
        comparison_granularity,
    ):
        first_vals = sorted(period_seller_vals[sorted_sp_periods[0]], reverse=True)
        last_vals = sorted(period_seller_vals[sorted_sp_periods[-1]], reverse=True)
        if len(first_vals) >= 5 and len(last_vals) >= 5 and sum(first_vals) > 0 and sum(last_vals) > 0:
            cr4_first_pct = round((sum(first_vals[:4]) / sum(first_vals)) * 100.0, 1)
            cr4_last_pct = round((sum(last_vals[:4]) / sum(last_vals)) * 100.0, 1)
            cr4_velocity_pct = round(cr4_last_pct - cr4_first_pct, 1)
            saturation_warning = cr4_velocity_pct >= 8.0

    concentration = {
        "seller_count": len(seller_rows),
        "cr4_pct": cr4_pct,
        "hhi": hhi,
        "cr4_velocity_pct": cr4_velocity_pct,
        "cr4_first_pct": cr4_first_pct,
        "cr4_last_pct": cr4_last_pct,
        "saturation_warning": saturation_warning,
        "tier": _concentration_tier(cr4_pct),
        "basis": "gmv" if use_gmv_for_share else "orders",
        "confidence": _confidence(len(seller_rows), len(period_seller_vals)) if enough_sellers else "Không đủ dữ liệu",
    }

    # 6. Price Tiers, Volume Sweet Spot & GMV Sweet Spot
    price_buckets = _build_price_buckets(
        db=db,
        workspace=workspace,
        common_where_sql=common_where,
        common_params=common_params,
        currency=currency,
        currencies=currencies,
    )
    sweet_spot_bucket: Optional[Dict[str, Any]] = None
    gmv_sweet_spot_bucket: Optional[Dict[str, Any]] = None
    if price_buckets:
        best_bucket = max(
            price_buckets,
            key=lambda b: (int(b.get("total_orders") or 0), int(b.get("product_count") or 0)),
        )
        if int(best_bucket.get("total_orders") or 0) > 0 or int(best_bucket.get("product_count") or 0) > 0:
            sweet_spot_bucket = best_bucket

        best_gmv_bucket = max(
            price_buckets,
            key=lambda b: (float(b.get("total_gmv") or 0), int(b.get("total_orders") or 0)),
        )
        if float(best_gmv_bucket.get("total_gmv") or 0) > 0:
            gmv_sweet_spot_bucket = best_gmv_bucket

    # 7. Category Opportunity Matrix (use SKU scope when SKU rows exist)
    category_scorecards = (
        _build_category_scorecards(
            db=db,
            common_where_sql=sku_where,
            common_params=common_params,
            resolved_currency=resolved_currency,
            from_date=from_date,
            to_date=to_date,
        )
        if resolved_currency is not None or len(currencies) <= 1
        else []
    )

    # 7b. Traffic / Content Channel & Affiliate Creator Mix (exclude macro / 0-order untagged aggregates)
    channel_labels = {
        "live": "Livestream",
        "video": "Short Video / Review",
        "search": "Tìm kiếm & Ads sàn",
        "affiliate": "Affiliate KOC/KOL",
        "shop": "Gian hàng / Mall",
        "untagged": "Chưa gắn kênh",
    }
    traffic_rows = db.execute(
        f"""
        SELECT
            COALESCE(NULLIF(traffic_channel, ''), 'untagged') AS ch,
            period_start,
            COALESCE(NULLIF(product_id, ''), NULLIF(product_name, ''), observation_key) AS item_key,
            SUM(CASE WHEN metric = 'gmv' THEN metric_value ELSE 0 END) AS gmv_total,
            SUM(CASE WHEN metric = 'orders' THEN metric_value ELSE 0 END) AS orders_total,
            MAX(creator_count) AS creators,
            AVG(CASE WHEN commission_pct > 0 THEN commission_pct ELSE NULL END) AS avg_comm,
            CASE
                WHEN SUM(CASE WHEN metric = 'gmv' THEN ad_spend_vnd ELSE 0 END) > 0
                    THEN SUM(CASE WHEN metric = 'gmv' THEN ad_spend_vnd ELSE 0 END)
                ELSE MAX(ad_spend_vnd)
            END AS ad_spend
        FROM market_observations_valid
        WHERE {sku_where}
        GROUP BY ch, period_start, item_key
        """,
        tuple(common_params),
    )
    has_tagged_channel = any(str(r["ch"] or "untagged") != "untagged" for r in traffic_rows)
    ch_agg: Dict[str, Dict[str, Any]] = {}
    ch_item_creators: Dict[Tuple[str, str], int] = {}
    for trow in traffic_rows:
        ch = str(trow["ch"] or "untagged")
        t_orders = int(round(float(trow["orders_total"] or 0)))
        t_creators = int(trow["creators"] or 0)
        t_ad_spend = float(trow["ad_spend"] or 0)
        # Skip 0-order untagged macro aggregate rows when tagged SKU channels exist
        if ch == "untagged" and has_tagged_channel and total_orders_all > 0 and t_orders == 0 and t_creators == 0 and t_ad_spend == 0:
            continue
        ik = str(trow["item_key"] or "")
        bucket = ch_agg.setdefault(
            ch,
            {"gmv": 0.0, "orders": 0, "creators": 0, "comm_list": [], "ad_spend": 0.0},
        )
        bucket["gmv"] += float(trow["gmv_total"] or 0)
        bucket["orders"] += t_orders
        c_key = (ch, ik)
        if t_creators > ch_item_creators.get(c_key, 0):
            ch_item_creators[c_key] = t_creators
        if trow["avg_comm"] is not None:
            bucket["comm_list"].append(float(trow["avg_comm"]))
        bucket["ad_spend"] += t_ad_spend

    for (ch, _), c_val in ch_item_creators.items():
        if ch in ch_agg:
            ch_agg[ch]["creators"] += c_val

    total_ch_gmv = sum(v["gmv"] for v in ch_agg.values())
    total_ch_ads = sum(v["ad_spend"] for v in ch_agg.values())
    total_creators = sum(v["creators"] for v in ch_agg.values())
    all_comms = [c for v in ch_agg.values() for c in v["comm_list"]]
    avg_aff_comm = round(sum(all_comms) / len(all_comms), 1) if all_comms else 0.0
    traffic_channels_list: List[Dict[str, Any]] = []
    for ch, agg_c in sorted(ch_agg.items(), key=lambda kv: kv[1]["gmv"], reverse=True):
        if ch == "untagged" and len(ch_agg) == 1 and agg_c["creators"] == 0 and agg_c["ad_spend"] == 0:
            continue
        comm_avg = round(sum(agg_c["comm_list"]) / len(agg_c["comm_list"]), 1) if agg_c["comm_list"] else 0.0
        ad_sp = round(agg_c["ad_spend"], 2)
        roas = round(agg_c["gmv"] / ad_sp, 2) if ad_sp > 0 and agg_c["gmv"] > 0 else None
        share_ch = round((agg_c["gmv"] / total_ch_gmv) * 100.0, 1) if total_ch_gmv > 0 else 0.0
        traffic_channels_list.append({
            "channel": ch,
            "label": channel_labels.get(ch, ch.title()),
            "gmv_total": round(agg_c["gmv"], 2),
            "orders_total": agg_c["orders"],
            "share_pct": share_ch,
            "creator_count": agg_c["creators"],
            "avg_commission_pct": comm_avg,
            "ad_spend_vnd": ad_sp,
            "roas": roas,
        })

    paid_dep_ratio = round((total_ch_ads / total_ch_gmv) * 100.0, 1) if total_ch_gmv > 0 and total_ch_ads > 0 else None
    avg_margin_headroom = 20.0
    if top_products:
        margins = [
            float(p["enterprise_fit"]["est_net_margin_pct"])
            for p in top_products
            if isinstance(p.get("enterprise_fit"), dict) and p["enterprise_fit"].get("est_net_margin_pct") is not None
        ]
        if margins:
            avg_margin_headroom = max(0.0, sum(margins) / len(margins))
    traffic_mix = (
        {
            "channels": traffic_channels_list,
            "total_creators": total_creators,
            "avg_affiliate_commission_pct": avg_aff_comm,
            "total_ad_spend_vnd": round(total_ch_ads, 2),
            "paid_dependency_ratio_pct": paid_dep_ratio,
            "max_affordable_affiliate_pct": round(max(0.0, min(25.0, avg_margin_headroom - (paid_dep_ratio or 0.0) * 0.5)), 1) if traffic_channels_list else None,
        }
        if traffic_channels_list
        else None
    )
    if currency_ambiguous:
        traffic_mix = None

    # 8. BCG Quadrant Counts, Pareto 80/20 & Strategic Diagnosis
    bcg_counts = {"STAR": 0, "CASH_COW": 0, "RISING_NICHE": 0, "SATURATED": 0}
    for p in top_products:
        q_code = str(p.get("bcg_quadrant") or "")
        if q_code in bcg_counts:
            bcg_counts[q_code] += 1

    pareto_top20_sku_count = max(1, math.ceil(len(top_products) * 0.2)) if top_products else 0
    pareto_top20_share_pct = (
        round(sum(float(p.get("share_pct") or 0) for p in top_products[:pareto_top20_sku_count]), 1)
        if top_products and any(p.get("share_pct") is not None for p in top_products)
        else None
    )

    leading_platform = enriched_platforms[0] if enriched_platforms else None
    star_products = [p["product_name"] for p in top_products if p.get("bcg_quadrant") in {"STAR", "RISING_NICHE"}]
    top_opp_cat = next(
        (category for category in category_scorecards if category.get("opportunity_score") is not None),
        None,
    )

    strategic_Takeaways: List[str] = []
    if leading_platform and leading_platform.get("share_pct") is not None:
        strategic_Takeaways.append(
            f"Sàn dẫn đầu là {leading_platform['platform']} (chiếm {leading_platform['share_pct']}% tỷ trọng, phí sàn + thuế tham chiếu ~{leading_platform['take_rate_pct'] + leading_platform['tax_rate_pct']:.1f}%, đối soát ví T+{leading_platform['settlement_delay_days']} ngày)."
        )
    if sweet_spot_bucket:
        gmv_note = (
            f" · Dải GMV lớn nhất: {gmv_sweet_spot_bucket['label']} ({gmv_sweet_spot_bucket['gmv_share_pct']}% tổng GMV)"
            if gmv_sweet_spot_bucket and gmv_sweet_spot_bucket["label"] != sweet_spot_bucket["label"]
            else ""
        )
        strategic_Takeaways.append(
            f"Dải giá vàng thanh khoản đơn cao nhất: {sweet_spot_bucket['label']} ({sweet_spot_bucket['total_orders']:,} đơn trên {sweet_spot_bucket['product_count']} SKU){gmv_note}."
        )
    if price_volume_decomposition:
        drv_map = {
            "DEMAND_PULL": "Tăng trưởng thuần lực cầu (lượng đơn kéo tăng)",
            "PREMIUMIZATION": "Tăng cả lượng đơn lẫn giá bán bình quân",
            "PRICE_WAR": "Tăng sản lượng nhờ hạ giá — cẩn trọng co biên lãi",
            "CONTRACTION": "Suy giảm nhu cầu / thu hẹp doanh số",
            "STABLE": "Cân bằng giá & sản lượng",
        }
        strategic_Takeaways.append(
            f"Phân rã Giá – Sản lượng: {drv_map.get(price_volume_decomposition['dominant_driver'], '')} "
            f"(Tác động lượng {price_volume_decomposition['volume_effect_vnd']:+,} VND · Tác động giá {price_volume_decomposition['price_effect_vnd']:+,} VND)."
        )
    if top_opp_cat:
        strategic_Takeaways.append(
            f"Ngành hàng điểm cơ hội cao nhất: {top_opp_cat['category']} ({top_opp_cat['opportunity_score']}/100 điểm · Sàn chính: {top_opp_cat['dominant_platform']} · {top_opp_cat['strategy_label']})."
        )
    if concentration.get("cr4_pct") is not None:
        tier_vn = (
            "Phân mảnh — cơ hội tốt cho shop mới thâm nhập"
            if concentration["tier"] == "FRAGMENTED"
            else "Cạnh tranh vừa — cần tối ưu giá vốn & USP"
            if concentration["tier"] == "MODERATE"
            else "Tập trung cao — Top 4 shop thống lĩnh, nên đánh ngách phụ"
        )
        vel_note = (
            f" · Tốc độ gom thị phần CR4 {cr4_velocity_pct:+.1f}%"
            + (" (Cảnh báo: Ngách đang đóng cửa!)" if saturation_warning else "")
            if cr4_velocity_pct is not None
            else ""
        )
        strategic_Takeaways.append(
            f"Cấu trúc cạnh tranh: CR4 = {concentration['cr4_pct']}% ({concentration['seller_count']} gian hàng, HHI = {concentration['hhi']}){vel_note} → {tier_vn}."
        )
    if star_products:
        strategic_Takeaways.append(
            f"SKU động lực tăng trưởng (Ngôi sao / Ngách mới nổi): {', '.join(star_products[:3])}."
        )

    enterprise_fit_summary = {
        "has_business_context": has_biz_ctx,
        "available_capital_vnd": avail_capital_vnd if has_biz_ctx else None,
        "net_free_capital_30d_vnd": net_free_capital_30d_vnd if has_biz_ctx else None,
        "platform_settlement_delay_days": ctx_delay_days if has_biz_ctx else None,
        "fit_product_count": fit_product_count,
        "over_budget_count": over_budget_count,
        "fit_summary": (
            f"Vốn khả dụng ròng {avail_capital_vnd:,}đ (sau trừ chi 30 ngày còn {net_free_capital_30d_vnd:,}đ, T+{ctx_delay_days} ngày): "
            f"{fit_product_count} SKU vừa sức vốn, {over_budget_count} SKU vượt ngân sách lô đầu."
            if has_biz_ctx
            else "Chưa thiết lập Bối cảnh doanh nghiệp để đối chiếu khả năng vốn và DIO."
        ),
    }

    return {
        "platforms": enriched_platforms,
        "kpis": {
            "total_metric_value": total_metric_value,
            "total_gmv": total_gmv_all,
            "total_orders": int(round(total_orders_all)) if total_orders_all > 0 else 0,
            "aov": aov_value,
            "aov_currency": aov_currency,
            "growth_pct": growth_pct,
            "cagr_pct": cagr_pct,
            "volatility_cv_pct": volatility_cv_pct,
            "period_count": period_count,
            "projected_next_value": projected_next_value,
            "projected_change_pct": projected_change_pct,
            "peak_period": peak_period,
            "peak_value": peak_value,
            "pareto_top20_sku_share_pct": pareto_top20_share_pct,
            "sweet_spot_price_band": sweet_spot_bucket["label"] if sweet_spot_bucket else None,
            "gmv_sweet_spot_price_band": gmv_sweet_spot_bucket["label"] if gmv_sweet_spot_bucket else None,
            "price_volume_decomposition": price_volume_decomposition,
            "anomalies_count": anomalies_count,
            "latest_period": latest_period,
            "previous_period": previous_period,
            "latest_value": latest_value,
            "previous_value": previous_value,
            "strategic_takeaways": strategic_Takeaways,
            "has_macro_rows": has_macro_rows,
            "macro_summary": (
                {
                    "row_count": macro_row_count,
                    "gmv_total": None if currency_ambiguous else round(macro_gmv_total, 2),
                    "currency": resolved_currency or (currencies[0] if len(currencies) == 1 else ""),
                    "currencies": sorted(set(currencies)) if currency_ambiguous else [],
                }
                if has_macro_rows
                else None
            ),
            "sku_series": sku_series_for_chart,
            "confidence": {
                "total_metric_value": _confidence(
                    sum(int(point.get("observation_count") or 0) for point in effective_series),
                    period_count,
                ),
                "growth_pct": (
                    _confidence(
                        sum(int(point.get("observation_count") or 0) for point in effective_series),
                        period_count,
                    )
                    if growth_pct is not None
                    else "Không đủ dữ liệu"
                ),
                "cagr_pct": (
                    _confidence(
                        sum(int(point.get("observation_count") or 0) for point in effective_series),
                        period_count,
                    )
                    if cagr_pct is not None
                    else "Không đủ dữ liệu"
                ),
                "forecast": (
                    _confidence(
                        sum(int(point.get("observation_count") or 0) for point in effective_series),
                        period_count,
                    )
                    if projected_next_value is not None
                    else "Không đủ dữ liệu"
                ),
                "aov": (
                    _confidence(len(plat_stats_map), period_count)
                    if aov_value is not None
                    else "Không đủ dữ liệu"
                ),
            },
        },
        "concentration": concentration,
        "price_buckets": price_buckets,
        "category_scorecards": category_scorecards,
        "bcg_counts": bcg_counts,
        "top_products": top_products,
        "top_sellers": top_sellers,
        "traffic_mix": traffic_mix,
        "forecast_fan": forecast_fan,
        "enterprise_fit": enterprise_fit_summary,
    }


def summarize_workspace_market_workbench(
    db: Any,
    workspace: str,
    business_context: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Build a standalone market workbench snapshot (VND) for AI Copilot grounding (full SKU coverage up to 100)."""
    if business_context is None and hasattr(db, "get_business_context"):
        try:
            business_context = db.get_business_context(workspace)
        except Exception:
            business_context = None

    series_rows = db.execute(
        """
        SELECT period_start, period_end, period_granularity, currency, platform,
               SUM(metric_value) AS metric_value, COUNT(*) AS observation_count
        FROM market_observations_valid
        WHERE workspace_id = ? AND metric = 'gmv' AND currency = 'VND' AND period_granularity = 'month'
        GROUP BY period_start, period_end, period_granularity, currency, platform
        ORDER BY period_start ASC, platform ASC
        LIMIT 240
        """,
        (workspace,),
    )
    platform_rows = db.execute(
        """
        SELECT platform, currency, SUM(metric_value) AS metric_value, COUNT(*) AS observation_count
        FROM market_observations_valid
        WHERE workspace_id = ? AND metric = 'gmv' AND currency = 'VND'
        GROUP BY platform, currency
        ORDER BY metric_value DESC, platform ASC
        LIMIT 12
        """,
        (workspace,),
    )
    series = [
        {
            "period_start": r["period_start"],
            "period_end": r["period_end"],
            "granularity": r["period_granularity"],
            "currency": r["currency"],
            "platform": r["platform"],
            "value": r["metric_value"],
            "observation_count": r["observation_count"],
        }
        for r in series_rows
    ]
    platforms = [dict(r) for r in platform_rows]
    if not series and not platforms:
        return {"has_data": False}

    analytics = compute_extended_market_analytics(
        db=db,
        workspace=workspace,
        metric="gmv",
        granularity="month",
        platform=None,
        category=None,
        region=None,
        currency="VND",
        from_date=None,
        to_date=None,
        currencies=["VND"],
        series=series,
        platforms=platforms,
        available_granularities=["month"],
        business_context=business_context,
        product_limit=100,
    )
    return {"has_data": True, "all_products": analytics["top_products"], **analytics}
