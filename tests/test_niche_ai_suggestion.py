"""
tests/test_niche_ai_suggestion.py — Kiểm thử tự động tính năng AI gợi ý ngách từ Data Hub.
Tuân thủ nguyên tắc:
- Test chạy trên DB tạm, không sửa data/vietbiz.db.
- Mock Gemini khi kiểm thử đơn vị.
- Kiểm tra tính toàn vẹn của NicheCandidateInput và NicheSuggestionResponse.
"""

import pytest
from unittest.mock import MagicMock
from fastapi.testclient import TestClient

from backend.main import app
from backend.ai.schemas import NicheCandidateInput
from backend.engines.market_screener_a import (
    score_niche_candidate,
    screen_top_three_niches,
    suggest_niche_candidate_from_data_hub,
)


def test_screen_top_three_niches():
    """Kiểm tra hàm sàng lọc top 3 sắp xếp theo điểm và giới hạn 3 phần tử."""
    candidates = [
        NicheCandidateInput(
            sku="N1",
            name="Ngách 1 Vốn Nhỏ",
            moq=100,
            unit_price_vnd=10_000,
            working_capital_vnd=50_000_000,
            industry_growth_positive=True,
            search_trend_non_declining=True,
            competitor_count=3,
            competitor_threshold_defined=True,
            has_supply_source=True,
            has_sales_channel=True,
        ),
        NicheCandidateInput(
            sku="N2",
            name="Ngách 2 Cạnh Tranh Cao",
            moq=500,
            unit_price_vnd=30_000,
            working_capital_vnd=20_000_000,
            industry_growth_positive=False,
            search_trend_non_declining=False,
            competitor_count=40,
            competitor_threshold_defined=True,
            has_supply_source=True,
            has_sales_channel=False,
        ),
        NicheCandidateInput(
            sku="N3",
            name="Ngách 3 Vừa Phải",
            moq=200,
            unit_price_vnd=20_000,
            working_capital_vnd=30_000_000,
            industry_growth_positive=True,
            search_trend_non_declining=True,
            competitor_count=10,
            competitor_threshold_defined=True,
            has_supply_source=True,
            has_sales_channel=True,
        ),
        NicheCandidateInput(
            sku="N4",
            name="Ngách 4 Quá Nhiều Vốn",
            moq=1000,
            unit_price_vnd=100_000,
            working_capital_vnd=10_000_000,
            industry_growth_positive=False,
            search_trend_non_declining=False,
            competitor_count=20,
            competitor_threshold_defined=True,
            has_supply_source=False,
            has_sales_channel=False,
        ),
    ]

    res = screen_top_three_niches(candidates)
    assert res["max_displayed"] == 3
    assert res["total_evaluated"] == 4
    assert len(res["candidates"]) == 3
    # Ngách 1 điểm cao nhất phải đứng đầu
    assert res["candidates"][0].sku == "N1"
    assert res["candidates"][0].total_score_out_of_12 == 12


def test_suggest_niche_candidate_fallback():
    """Kiểm tra gợi ý ngách ngoại tuyến đối chiếu dữ liệu hạt giống."""
    res_box = suggest_niche_candidate_from_data_hub("bao bì carton đóng gói")
    assert res_box.candidate.sku == "BOX-CARTON-01"
    assert res_box.candidate.moq == 1000
    assert res_box.candidate.unit_price_vnd == 65000
    assert "MKT-001" in res_box.reasoning

    res_fashion = suggest_niche_candidate_from_data_hub("áo phông thời trang nam")
    assert res_fashion.candidate.sku == "FASHION-BASIC-01"
    assert res_fashion.candidate.category == "Thời trang & May mặc"

    res_cosmetic = suggest_niche_candidate_from_data_hub("mỹ phẩm dưỡng da")
    assert res_cosmetic.candidate.sku == "COSMETIC-ECO-01"


def test_suggest_niche_candidate_with_mock_gateway():
    """Kiểm tra gợi ý ngách khi có Gemini Gateway (mock)."""
    mock_gateway = MagicMock()
    mock_gateway.api_key = "AIzaSyTestMockKey"
    mock_gateway.client = MagicMock()

    mock_candidate = NicheCandidateInput(
        sku="AI-MOCK-SKU",
        name="Hộp quà tết cao cấp",
        category="Quà tặng & Bao bì",
        region="Hà Nội",
        moq=500,
        unit_price_vnd=120_000,
        working_capital_vnd=80_000_000,
        industry_growth_positive=True,
        search_trend_non_declining=True,
        competitor_count=5,
        competitor_threshold_defined=True,
        has_supply_source=True,
        has_sales_channel=True,
    )
    mock_gateway.generate_structured.return_value = mock_candidate

    mock_retriever_fn = MagicMock(return_value=[
        {"record_id": "MKT-TEST-01", "topic": "Quà tết", "content_text": "Nhu cầu quà tết tăng mạnh."}
    ])

    res = suggest_niche_candidate_from_data_hub(
        query="hộp quà tết",
        workspace_id="default",
        retriever_fn=mock_retriever_fn,
        gateway=mock_gateway,
    )

    assert res.candidate.sku == "AI-MOCK-SKU"
    assert res.candidate.name == "Hộp quà tết cao cấp"
    assert "MKT-TEST-01" in res.grounded_chunks_used
    assert mock_gateway.generate_structured.called


def test_niche_api_endpoints():
    """Kiểm tra gọi thực tế qua FastAPI TestClient."""
    client = TestClient(app)

    # 1. POST /api/niche/suggest-candidate
    res_suggest = client.post("/api/niche/suggest-candidate", json={
        "query": "Hộp bao bì carton",
        "workspace_id": "default",
    })
    assert res_suggest.status_code == 200
    data_suggest = res_suggest.json()
    assert "candidate" in data_suggest
    assert "reasoning" in data_suggest
    assert data_suggest["candidate"]["sku"] in ("BOX-CARTON-01", "HOP-CARTON-01")

    # 2. POST /api/niche/screen-top-three
    sample_cands = [
        {
            "sku": "SKU-01",
            "name": "Sản phẩm 1",
            "moq": 100,
            "unit_price_vnd": 15000,
            "working_capital_vnd": 30000000,
            "industry_growth_positive": True,
            "search_trend_non_declining": True,
            "has_supply_source": True,
            "has_sales_channel": True,
            "competitor_count": 5,
            "competitor_threshold_defined": True,
        }
    ]
    res_screen = client.post("/api/niche/screen-top-three", json=sample_cands)
    assert res_screen.status_code == 200
    data_screen = res_screen.json()
    assert data_screen["max_displayed"] == 3
    assert len(data_screen["candidates"]) == 1
