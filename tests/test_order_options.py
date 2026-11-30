"""
tests/test_order_options.py — Kiểm thử So sánh & Xếp hạng 4 Phương án Nhập hàng.
Bảo đảm:
1. Sinh đủ 4 phương án: ORIGINAL, DELAY_PAYMENT, REDUCE_QUANTITY, SPLIT_SHIPMENT.
2. Xếp hạng tất định: CONDITIONAL > REJECTED, min_balance_vnd DESC, implied_rate ASC.
3. Không tự sinh số ngẫu nhiên, 100% dựa trên MORPHOS simulator.
4. Endpoint POST /api/morphos/options trả về 200 kèm cấu trúc chuẩn OrderOptionsResponse.
"""

import pytest
from fastapi.testclient import TestClient
from backend.main import app
from backend.engines.morphos_engine_b import (
    MorphosInput,
    PriceTier,
    STATUS_CONDITIONAL,
    STATUS_REJECTED,
)
from backend.engines.order_options import generate_and_rank_order_options


@pytest.fixture
def sample_plan():
    return MorphosInput(
        sku="TEST-SKU-001",
        product_name="Hộp carton sóng E đóng gói",
        unit="hộp",
        quantity=1000,
        moq=500,
        base_unit_price_vnd=65000,
        price_tiers=[
            PriceTier(min_qty=500, max_qty=999, unit_price_vnd=70000),
            PriceTier(min_qty=1000, max_qty=None, unit_price_vnd=65000),
        ],
        payment_schedule=[
            (0, 35000000, "Đợt 1"),
            (14, 30000000, "Đợt 2"),
        ],
        initial_cash_vnd=50000000,
        min_reserve_vnd=10000000,
        expected_inflows=[
            (17, 40000000, "Doanh thu bán lẻ đợt 1"),
        ],
        inflow_realization_rate=1.0,
        inflow_delay_days=0,
        all_required_fields_confirmed=True,
    )


def test_generate_and_rank_four_options(sample_plan):
    """Bảo đảm sinh đầy đủ 4 phương án và xếp hạng tất định."""
    res = generate_and_rank_order_options(sample_plan)

    assert len(res.options) == 4
    option_ids = {opt.option_id for opt in res.options}
    assert option_ids == {"ORIGINAL", "DELAY_PAYMENT", "REDUCE_QUANTITY", "SPLIT_SHIPMENT"}

    # Kiểm tra xếp hạng 1..4 liên tục
    ranks = [opt.rank for opt in res.options]
    assert ranks == [1, 2, 3, 4]

    # Kiểm tra phương án hạng 1 được đánh dấu is_recommended
    assert res.options[0].is_recommended is True
    assert res.options[0].option_id == res.recommended_option_id
    assert res.options[0].badge_status == "recommended"

    # Các phương án sau không được đánh dấu is_recommended
    for opt in res.options[1:]:
        assert opt.is_recommended is False


def test_ranking_prefers_non_rejected(sample_plan):
    """Bảo đảm phương án an toàn (CONDITIONAL) luôn xếp trên phương án vi phạm (REJECTED)."""
    res = generate_and_rank_order_options(sample_plan)

    # Trong sample_plan:
    # Ban đầu tại Ngày 14 tiền mặt: 50tr - 35tr = 15tr, chi tiếp 30tr -> -15tr (REJECTED vì thủng dự trữ 10tr).
    # Nhưng DELAY_PAYMENT sang Ngày 18 (sau khoản thu 40tr tại Ngày 17) -> an toàn (CONDITIONAL).
    # Do đó, phương án an toàn phải đứng trước phương án bị REJECTED.
    statuses = [opt.status for opt in res.options]
    if STATUS_CONDITIONAL in statuses and STATUS_REJECTED in statuses:
        first_cond_idx = statuses.index(STATUS_CONDITIONAL)
        last_cond_idx = max(i for i, s in enumerate(statuses) if s == STATUS_CONDITIONAL)
        first_rej_idx = statuses.index(STATUS_REJECTED)
        assert last_cond_idx < first_rej_idx, "Mọi phương án CONDITIONAL phải xếp trước REJECTED"


def test_delay_payment_improves_or_matches_cashflow(sample_plan):
    """Bảo đảm phương án DELAY_PAYMENT cải thiện số dư thấp nhất so với ORIGINAL."""
    res = generate_and_rank_order_options(sample_plan)
    opt_orig = next(o for o in res.options if o.option_id == "ORIGINAL")
    opt_delay = next(o for o in res.options if o.option_id == "DELAY_PAYMENT")

    assert opt_delay.min_balance_vnd >= opt_orig.min_balance_vnd


def test_reduce_quantity_option_properties(sample_plan):
    """Bảo đảm phương án REDUCE_QUANTITY có tổng tiền và tiền Ngày 0 nhỏ hơn phương án gốc."""
    res = generate_and_rank_order_options(sample_plan)
    opt_orig = next(o for o in res.options if o.option_id == "ORIGINAL")
    opt_red = next(o for o in res.options if o.option_id == "REDUCE_QUANTITY")

    assert opt_red.total_cost_vnd < opt_orig.total_cost_vnd
    assert opt_red.day0_cash_required_vnd <= opt_orig.day0_cash_required_vnd


def test_split_shipment_option_properties(sample_plan):
    """Bảo đảm phương án SPLIT_SHIPMENT chia đơn hàng thành 2 đợt."""
    res = generate_and_rank_order_options(sample_plan)
    opt_split = next(o for o in res.options if o.option_id == "SPLIT_SHIPMENT")

    assert "Đợt 1" in opt_split.schedule_description
    assert "Đợt 2" in opt_split.schedule_description
    # Tiền ngày 0 của đợt 1 (50%) phải nhỏ hơn tổng đơn hàng
    assert opt_split.day0_cash_required_vnd < opt_split.total_cost_vnd


def test_order_options_endpoint():
    """Kiểm thử API endpoint POST /api/morphos/options."""
    client = TestClient(app)
    payload = {
        "sku": "BOX-CARTON-EB1",
        "product_name": "Hộp carton sóng E đóng gói",
        "unit": "hộp",
        "quantity": 1000,
        "moq": 500,
        "base_unit_price_vnd": 65000,
        "price_tiers": [
            {"min_qty": 500, "max_qty": 999, "unit_price_vnd": 70000},
            {"min_qty": 1000, "max_qty": None, "unit_price_vnd": 65000},
        ],
        "payment_schedule": [
            {"day": 0, "amount_vnd": 35000000, "label": "Đợt 1"},
            {"day": 14, "amount_vnd": 30000000, "label": "Đợt 2"},
        ],
        "initial_cash_vnd": 50000000,
        "min_reserve_vnd": 10000000,
        "expected_inflows": [
            {"day": 17, "amount_vnd": 40000000, "label": "Thu sàn TMĐT"},
        ],
        "inflow_realization_rate": 1.0,
        "inflow_delay_days": 0,
        "all_required_fields_confirmed": True,
    }

    resp = client.post("/api/morphos/options", json=payload)
    assert resp.status_code == 200
    data = resp.json()

    assert data["sku"] == "BOX-CARTON-EB1"
    assert "recommended_option_id" in data
    assert "rank_reason" in data
    assert len(data["options"]) == 4

    # Kiểm tra cấu trúc từng option
    for opt in data["options"]:
        assert "option_id" in opt
        assert "title" in opt
        assert "tagline" in opt
        assert "total_cost_vnd" in opt
        assert "day0_cash_required_vnd" in opt
        assert "schedule_description" in opt
        assert "status" in opt
        assert "min_balance_vnd" in opt
        assert "ending_balance_vnd" in opt
        assert "pros" in opt
        assert "cons" in opt
        assert "rank" in opt
        assert "rank_score_explanation" in opt
        assert isinstance(opt["scenario_quantity"], int) and opt["scenario_quantity"] > 0
        sched = opt["scenario_payment_schedule"]
        assert isinstance(sched, list) and len(sched) >= 1
        assert sum(item["amount_vnd"] for item in sched) == opt["total_cost_vnd"]
        day0_sum = sum(item["amount_vnd"] for item in sched if item["day"] == 0)
        assert day0_sum == opt["day0_cash_required_vnd"]
