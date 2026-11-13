"""
backend/engines/market_screener_a.py — Chức năng A: Sàng lọc Ngách 4 Tiêu chí.
Điểm số 0-3 cho mỗi tiêu chí: Nhu cầu, Cạnh tranh, Năng lực, Vốn.
"""

from typing import Dict, List, Optional
from backend.ai.schemas import NicheCandidateInput, NicheScoreResponse


def score_niche_candidate(candidate: NicheCandidateInput) -> NicheScoreResponse:
    """
    Chấm điểm ngách thị trường theo 4 tiêu chí (0-3 mỗi tiêu chí, tối đa 12).
    Nếu thiếu dữ kiện ở bất kỳ tiêu chí nào → None cho tiêu chí đó.
    """
    scores: Dict[str, Optional[int]] = {}
    explanations: Dict[str, str] = {}
    missing_fields: List[str] = []

    # ---------------------------------------------------------------
    # 1. Tiêu chí NHU CẦU (demand): 0-3
    # ---------------------------------------------------------------
    if candidate.industry_growth_positive is None or candidate.search_trend_non_declining is None:
        scores["demand"] = None
        explanations["demand"] = "Thiếu dữ liệu tăng trưởng ngành hoặc xu hướng tìm kiếm."
        if candidate.industry_growth_positive is None:
            missing_fields.append("industry_growth_positive")
        if candidate.search_trend_non_declining is None:
            missing_fields.append("search_trend_non_declining")
    else:
        demand = 0
        if candidate.industry_growth_positive:
            demand += 2
        if candidate.search_trend_non_declining:
            demand += 1
        scores["demand"] = demand
        parts = []
        if candidate.industry_growth_positive:
            parts.append("Ngành tăng trưởng (+2)")
        else:
            parts.append("Ngành không tăng trưởng (+0)")
        if candidate.search_trend_non_declining:
            parts.append("Xu hướng tìm kiếm không giảm (+1)")
        else:
            parts.append("Xu hướng tìm kiếm đang giảm (+0)")
        explanations["demand"] = "; ".join(parts)

    # ---------------------------------------------------------------
    # 2. Tiêu chí CẠNH TRANH (competition): 0-3
    # ---------------------------------------------------------------
    if candidate.competitor_count is None or not candidate.competitor_threshold_defined:
        scores["competition"] = None
        explanations["competition"] = "Thiếu dữ liệu số lượng đối thủ hoặc ngưỡng chưa xác định."
        if candidate.competitor_count is None:
            missing_fields.append("competitor_count")
        if not candidate.competitor_threshold_defined:
            missing_fields.append("competitor_threshold_defined")
    else:
        if candidate.competitor_count <= 5:
            scores["competition"] = 3
            explanations["competition"] = f"Ít đối thủ ({candidate.competitor_count} ≤ 5): Cơ hội rõ ràng."
        elif candidate.competitor_count <= 15:
            scores["competition"] = 2
            explanations["competition"] = f"Cạnh tranh vừa phải ({candidate.competitor_count} đối thủ)."
        elif candidate.competitor_count <= 30:
            scores["competition"] = 1
            explanations["competition"] = f"Cạnh tranh cao ({candidate.competitor_count} đối thủ)."
        else:
            scores["competition"] = 0
            explanations["competition"] = f"Cạnh tranh cực cao ({candidate.competitor_count} > 30 đối thủ)."

    # ---------------------------------------------------------------
    # 3. Tiêu chí NĂNG LỰC (capability): 0-3
    # ---------------------------------------------------------------
    if candidate.has_supply_source is None or candidate.has_sales_channel is None:
        scores["capability"] = None
        explanations["capability"] = "Thiếu dữ liệu nguồn cung hoặc kênh bán."
        if candidate.has_supply_source is None:
            missing_fields.append("has_supply_source")
        if candidate.has_sales_channel is None:
            missing_fields.append("has_sales_channel")
    else:
        cap = 0
        if candidate.has_supply_source:
            cap += 2
        if candidate.has_sales_channel:
            cap += 1
        scores["capability"] = cap
        parts = []
        if candidate.has_supply_source:
            parts.append("Có nguồn cung (+2)")
        else:
            parts.append("Chưa có nguồn cung (+0)")
        if candidate.has_sales_channel:
            parts.append("Có kênh bán (+1)")
        else:
            parts.append("Chưa có kênh bán (+0)")
        explanations["capability"] = "; ".join(parts)

    # ---------------------------------------------------------------
    # 4. Tiêu chí VỐN (capital): 0-3
    # ---------------------------------------------------------------
    capital_tie_up_ratio: Optional[float] = None

    if candidate.moq is None or candidate.unit_price_vnd is None or candidate.working_capital_vnd is None:
        scores["capital"] = None
        explanations["capital"] = "Thiếu MOQ, đơn giá hoặc vốn lưu động."
        if candidate.moq is None:
            missing_fields.append("moq")
        if candidate.unit_price_vnd is None:
            missing_fields.append("unit_price_vnd")
        if candidate.working_capital_vnd is None:
            missing_fields.append("working_capital_vnd")
    else:
        min_purchase = candidate.moq * candidate.unit_price_vnd
        if candidate.working_capital_vnd > 0:
            capital_tie_up_ratio = round(min_purchase / candidate.working_capital_vnd, 4)

        if min_purchase == 0:
            scores["capital"] = 3
            explanations["capital"] = "Không cần vốn ban đầu."
        elif capital_tie_up_ratio is None:
            scores["capital"] = 0
            explanations["capital"] = "Không có vốn lưu động để đáp ứng MOQ."
        elif capital_tie_up_ratio <= 0.3:
            scores["capital"] = 3
            explanations["capital"] = f"Tỷ lệ chiếm dụng vốn thấp ({capital_tie_up_ratio:.1%} ≤ 30%)."
        elif capital_tie_up_ratio <= 0.6:
            scores["capital"] = 2
            explanations["capital"] = f"Tỷ lệ chiếm dụng vốn vừa phải ({capital_tie_up_ratio:.1%})."
        elif capital_tie_up_ratio <= 1.0:
            scores["capital"] = 1
            explanations["capital"] = f"Tỷ lệ chiếm dụng vốn cao ({capital_tie_up_ratio:.1%})."
        else:
            scores["capital"] = 0
            explanations["capital"] = f"Vốn không đủ cho MOQ ({capital_tie_up_ratio:.1%} > 100%)."

    # ---------------------------------------------------------------
    # Tổng hợp
    # ---------------------------------------------------------------
    all_complete = all(v is not None for v in scores.values())
    total_score = sum(v for v in scores.values() if v is not None) if all_complete else None

    # Weighted score (trọng số đều 0.25 mỗi tiêu chí)
    weighted = None
    if total_score is not None:
        weighted = round(total_score / 12.0 * 100, 2)

    return NicheScoreResponse(
        sku=candidate.sku,
        name=candidate.name,
        category=candidate.category,
        region=candidate.region,
        scores=scores,
        explanations=explanations,
        capital_tie_up_ratio=capital_tie_up_ratio,
        all_four_criteria_complete=all_complete,
        total_score_out_of_12=total_score,
        weighted_score=weighted,
        missing_fields=missing_fields,
        evidence_sources=candidate.evidence_sources,
        transfer_payload_to_morphos={"sku": candidate.sku, "product_name": candidate.name},
    )
