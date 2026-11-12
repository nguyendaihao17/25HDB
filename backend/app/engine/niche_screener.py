"""
Chức năng A: Sàng lọc Ngách Kinh doanh (Niche Screener)
Đánh giá cơ hội kinh doanh theo khung 4 tiêu chí:
1. Nhu cầu (Demand): 0..3 hoặc Chưa đủ
2. Cạnh tranh (Competition): 0..3 hoặc Chưa đủ
3. Năng lực shop (Capability): 0..3 hoặc Chưa đủ
4. Mức chiếm dụng vốn (Capital tie-up): 0..3 hoặc Chưa đủ

Nguyên tắc chuyển giao A -> B:
Chỉ chuyển giao SKU và Tên sản phẩm sang Động cơ B (MORPHOS).
Tuyệt đối không tự biến điểm số hay dự báo thành doanh thu, lượng đặt hay tiền vốn.
"""

from typing import Dict, List, Optional, Any
from backend.app.models.schemas import NicheCandidateInput, NicheScoreResponse


def score_niche_candidate(
    candidate: NicheCandidateInput,
    weights: Optional[Dict[str, float]] = None
) -> NicheScoreResponse:
    if weights is None:
        weights = {"demand": 1.0, "competition": 1.0, "capability": 1.0, "capital": 1.0}

    scores: Dict[str, Optional[int]] = {
        "demand": None,
        "competition": None,
        "capability": None,
        "capital": None,
    }
    explanations: Dict[str, str] = {}
    missing_fields: List[str] = list(candidate.missing_notes)

    # 1. Nhu cầu (Demand)
    if candidate.industry_growth_positive is None or candidate.search_trend_non_declining is None:
        scores["demand"] = None
        explanations["demand"] = "Chưa đủ dữ liệu (thiếu chỉ báo tăng trưởng ngành hoặc xu hướng tìm kiếm)"
        missing_fields.append("Chỉ báo nhu cầu / xu hướng tìm kiếm")
    else:
        if candidate.industry_growth_positive and candidate.search_trend_non_declining:
            scores["demand"] = 3
            explanations["demand"] = "3/3 — Quy mô ngành tăng và xu hướng tìm kiếm không giảm (Lưu ý: chỉ báo tìm kiếm không thay thế doanh số thực tế)"
        elif candidate.industry_growth_positive or candidate.search_trend_non_declining:
            scores["demand"] = 2
            explanations["demand"] = "2/3 — Đạt 1 trong 2 điều kiện (tăng trưởng ngành hoặc xu hướng tìm kiếm)"
        else:
            scores["demand"] = 0
            explanations["demand"] = "0/3 — Cả quy mô ngành và xu hướng tìm kiếm cùng giảm"

    # 2. Cạnh tranh (Competition)
    if not candidate.competitor_threshold_defined or candidate.competitor_count is None:
        scores["competition"] = None
        explanations["competition"] = "Chưa đủ dữ liệu (chưa có ngưỡng chuẩn hóa hoặc danh sách đối thủ toàn thị trường)"
        missing_fields.append("Ngưỡng định lượng cạnh tranh toàn thị trường")
    else:
        if candidate.competitor_count <= 5:
            scores["competition"] = 3
            explanations["competition"] = f"3/3 — Số đối thủ trực tiếp trong phạm vi quan sát thấp ({candidate.competitor_count})"
        elif candidate.competitor_count <= 15:
            scores["competition"] = 2
            explanations["competition"] = f"2/3 — Cạnh tranh trung bình trong phạm vi quan sát ({candidate.competitor_count} đối thủ)"
        elif candidate.competitor_count <= 30:
            scores["competition"] = 1
            explanations["competition"] = f"1/3 — Cạnh tranh cao trong phạm vi quan sát ({candidate.competitor_count} đối thủ)"
        else:
            scores["competition"] = 0
            explanations["competition"] = f"0/3 — Mật độ đối thủ dày đặc ({candidate.competitor_count} đối thủ)"

    # 3. Năng lực shop (Capability)
    if candidate.has_supply_source is None or candidate.has_sales_channel is None:
        scores["capability"] = None
        explanations["capability"] = "Chưa đủ dữ liệu (cần xác nhận nguồn nhập và kênh bán)"
        missing_fields.append("Xác nhận nguồn cung và kênh bán của shop")
    else:
        if candidate.has_supply_source and candidate.has_sales_channel:
            scores["capability"] = 3
            explanations["capability"] = "3/3 — Đã có nguồn nhập và kênh bán (dữ liệu tự khai, cần xác minh)"
        elif candidate.has_supply_source or candidate.has_sales_channel:
            scores["capability"] = 2
            explanations["capability"] = "2/3 — Mới có 1 trong 2 yếu tố (nguồn nhập hoặc kênh bán)"
        else:
            scores["capability"] = 0
            explanations["capability"] = "0/3 — Xác nhận chưa có cả nguồn nhập lẫn kênh bán"

    # 4. Mức chiếm dụng vốn (Capital tie-up ratio)
    capital_ratio: Optional[float] = None
    if (
        candidate.moq is None
        or candidate.unit_price_vnd is None
        or candidate.working_capital_vnd is None
        or candidate.working_capital_vnd <= 0
    ):
        scores["capital"] = None
        explanations["capital"] = "Chưa đủ dữ liệu (thiếu MOQ, đơn giá hoặc vốn lưu động dự kiến > 0)"
        missing_fields.append("Vốn lưu động dự kiến / MOQ / Đơn giá")
    else:
        order_capital = candidate.moq * candidate.unit_price_vnd
        capital_ratio = order_capital / candidate.working_capital_vnd
        pct = capital_ratio * 100.0
        if capital_ratio <= 0.30:
            scores["capital"] = 3
            explanations["capital"] = f"3/3 — Tỷ lệ chiếm dụng vốn {pct:.1f}% (<= 30% vốn lưu động)"
        elif capital_ratio <= 0.60:
            scores["capital"] = 2
            explanations["capital"] = f"2/3 — Tỷ lệ chiếm dụng vốn {pct:.1f}% (trên 30% đến 60%)"
        elif capital_ratio <= 1.00:
            scores["capital"] = 1
            explanations["capital"] = f"1/3 — Tỷ lệ chiếm dụng vốn {pct:.1f}% (trên 60% đến 100%)"
        else:
            scores["capital"] = 0
            explanations["capital"] = f"0/3 — Vượt vốn lưu động dự kiến ({pct:.1f}% > 100%)"

    all_four_present = all(v is not None for v in scores.values())
    raw_total_12: Optional[int] = sum(v for v in scores.values() if v is not None) if all_four_present else None
    weighted_total: Optional[float] = (
        sum(scores[k] * weights.get(k, 1.0) for k in scores if scores[k] is not None)
        if all_four_present else None
    )

    return NicheScoreResponse(
        sku=candidate.sku,
        name=candidate.name,
        category=candidate.category,
        region=candidate.region,
        scores=scores,
        explanations=explanations,
        capital_tie_up_ratio=round(capital_ratio, 4) if capital_ratio is not None else None,
        all_four_criteria_complete=all_four_present,
        total_score_out_of_12=raw_total_12,
        weighted_score=round(weighted_total, 2) if weighted_total is not None else None,
        status_label="Đủ 4 tiêu chí chấm thử nghiệm" if all_four_present else "Chưa đủ dữ liệu để xếp hạng tổng",
        missing_fields=missing_fields,
        evidence_sources=candidate.evidence_sources,
        transfer_payload_to_morphos={
            # Nguyên tắc chuyển giao: Chỉ chuyển Tên sản phẩm và SKU sang B
            "sku": candidate.sku,
            "product_name": candidate.name,
        },
    )
