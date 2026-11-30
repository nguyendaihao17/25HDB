"""
tests/test_tracking_variance_logic.py — Kiểm thử logic phần Theo dõi (WF-6).
Xác minh:
1. Tách rạch ròi Dòng Thu (inflow), Dòng Chi (payment/other) và Tiến độ Giao hàng (delivery).
2. Thu thiếu (-20tr) + Chi vượt (+20tr) phải báo thâm hụt dòng tiền ròng -40tr (không tự triệt tiêu về 0).
3. Sự kiện phát sinh ngoài kế hoạch (planned_day/amount = None) không bị ép thành 0 gây sai lệch giả.
4. Xóa sự kiện thực tế nhập nhầm & xóa hồ sơ quyết định hoạt động chuẩn.
"""

from fastapi.testclient import TestClient

from backend.main import app


client = TestClient(app)


def test_variance_separates_inflow_outflow_and_computes_net_cashflow():
    dec_res = client.post(
        "/api/decisions",
        json={
            "quote_id": "SAMPLE-Q1",
            "order_date_day": 0,
            "planned_payment_schedule": [{"day": 0, "amount_vnd": 50_000_000, "label": "Cọc đợt 1"}],
            "planned_inflows": [{"day": 15, "amount_vnd": 100_000_000, "description": "Tiền sàn về"}],
            "morphos_status": "CONDITIONAL",
            "notes": "Test đối soát thu chi tách biệt",
        },
    )
    assert dec_res.status_code == 200
    decision_id = dec_res.json()["decision_id"]

    # 1. Thu tiền hàng: kế hoạch 100tr, thực tế chỉ về 80tr (-20tr = Thu hụt) và chậm +3 ngày
    e_in = client.post(
        f"/api/decisions/{decision_id}/actuals",
        json={
            "event_type": "inflow",
            "planned_day": 15,
            "actual_day": 18,
            "planned_amount_vnd": 100_000_000,
            "actual_amount_vnd": 80_000_000,
            "description": "Tiền Shopee đợt 1",
        },
    )
    assert e_in.status_code == 200

    # 2. Chi thanh toán NCC: kế hoạch 50tr, thực tế chi 70tr (+20tr = Chi vượt)
    e_pay = client.post(
        f"/api/decisions/{decision_id}/actuals",
        json={
            "event_type": "payment",
            "planned_day": 0,
            "actual_day": 0,
            "planned_amount_vnd": 50_000_000,
            "actual_amount_vnd": 70_000_000,
            "description": "Thanh toán NCC",
        },
    )
    assert e_pay.status_code == 200
    pay_event_id = e_pay.json()["event_id"]

    # 3. Giao hàng: trễ +2 ngày, có ghi giá trị lô 50tr -> không được cộng vào tổng dòng tiền thu/chi
    e_del = client.post(
        f"/api/decisions/{decision_id}/actuals",
        json={
            "event_type": "delivery",
            "planned_day": 7,
            "actual_day": 9,
            "planned_amount_vnd": 50_000_000,
            "actual_amount_vnd": 50_000_000,
            "description": "Nhận hàng kho HCM",
        },
    )
    assert e_del.status_code == 200

    # 4. Khoản phát sinh ngoài kế hoạch (planned_day=None, planned_amount_vnd=None)
    e_unplanned = client.post(
        f"/api/decisions/{decision_id}/actuals",
        json={
            "event_type": "other",
            "actual_day": 12,
            "actual_amount_vnd": 5_000_000,
            "description": "Phí lưu kho phát sinh",
        },
    )
    assert e_unplanned.status_code == 200
    unplanned_id = e_unplanned.json()["event_id"]

    var_res = client.get(f"/api/decisions/{decision_id}/variance")
    assert var_res.status_code == 200
    v = var_res.json()

    # Thu: 80tr - 100tr = -20tr
    assert v["total_planned_inflow_vnd"] == 100_000_000
    assert v["total_actual_inflow_vnd"] == 80_000_000
    assert v["inflow_variance_vnd"] == -20_000_000

    # Chi: 50tr kế hoạch, 75tr thực tế (70tr + 5tr phát sinh) = +25tr (delivery không cộng vào)
    assert v["total_planned_outflow_vnd"] == 50_000_000
    assert v["total_actual_outflow_vnd"] == 75_000_000
    assert v["outflow_variance_vnd"] == 25_000_000

    # Ròng: kế hoạch (+50tr) vs thực tế (+5tr) => thâm hụt -45tr
    assert v["net_planned_cashflow_vnd"] == 50_000_000
    assert v["net_actual_cashflow_vnd"] == 5_000_000
    assert v["net_cashflow_variance_vnd"] == -45_000_000

    # Độ trễ trung bình
    assert v["avg_delivery_delay_days"] == 2.0
    assert v["avg_inflow_delay_days"] == 3.0

    # Kiểm tra phát sinh ngoài kế hoạch giữ nguyên None cho variance_days / variance_amount_vnd
    unplanned_row = next(ev for ev in v["events"] if ev["event_id"] == unplanned_id)
    assert unplanned_row["variance_days"] is None
    assert unplanned_row["variance_amount_vnd"] is None

    # Xóa sự kiện nhập nhầm -> dòng tiền cập nhật lại ngay (-40tr)
    del_ev = client.delete(f"/api/decisions/{decision_id}/actuals/{unplanned_id}")
    assert del_ev.status_code == 200
    assert del_ev.json()["deleted"] is True

    v2 = client.get(f"/api/decisions/{decision_id}/variance").json()
    assert v2["total_actual_outflow_vnd"] == 70_000_000
    assert v2["net_cashflow_variance_vnd"] == -40_000_000

    # Xóa hồ sơ quyết định -> các endpoint lấy lại 404
    assert client.delete(f"/api/decisions/{decision_id}").status_code == 200
    assert client.get(f"/api/decisions/{decision_id}").status_code == 404
    assert client.delete(f"/api/decisions/{decision_id}/actuals/{pay_event_id}").status_code == 404
