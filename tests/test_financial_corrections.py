from datetime import date
from io import BytesIO

from openpyxl import Workbook
from pydantic import ValidationError
import pytest
from fastapi.testclient import TestClient

from backend.ai.schemas import (
    BusinessContextInput,
    RunwayComputeRequest,
    SettlementImportRequest,
)
from backend.engines.runway_engine import compute_runway
from backend.engines.settlement_parser import parse_shopee_excel, parse_tiktok_csv
from backend.main import app
from backend.market_data import _number

client = TestClient(app)


def test_vietnamese_csv_grouping_and_zero_are_parsed():
    assert _number("15.000") == 15000
    assert _number("15,000") == 15000
    assert _number("15,5") == 15.5
    assert _number(0) == 0


def test_settlement_currency_markers_override_default_and_amount_magnitude():
    csv_bytes = (
        "Order ID,Date,Net amount,Currency\n"
        f"VND-1,{date.today().isoformat()},15.000,VND\n"
        f"CNY-1,{date.today().isoformat()},15.00,CNY\n"
        f"CNY-2,{date.today().isoformat()},2.00,\n"
    ).encode()

    inflows, rejected = parse_tiktok_csv(
        csv_bytes,
        cny_rate=3650,
        default_currency="CNY",
    )

    assert rejected == []
    assert [inflow.amount_vnd for inflow in inflows] == [15000, 54750, 7300]


def test_cny_without_rate_is_rejected_instead_of_misreported_as_vnd():
    csv_bytes = b"Order ID,Net amount,Currency\nCNY-1,15.00,CNY\n"

    inflows, rejected = parse_tiktok_csv(csv_bytes, default_currency="VND")

    assert inflows == []
    assert "tỷ giá" in rejected[0].lower()


def test_shopee_excel_respects_vnd_currency_column():
    workbook = Workbook()
    sheet = workbook.active
    sheet.append(["Order ID", "Settlement date", "Net amount", "Currency"])
    sheet.append(["VN-1", date.today(), "15.000", "VND"])
    buffer = BytesIO()
    workbook.save(buffer)

    inflows, rejected = parse_shopee_excel(
        buffer.getvalue(),
        cny_rate=3650,
        default_currency="CNY",
    )

    assert rejected == []
    assert len(inflows) == 1
    assert inflows[0].amount_vnd == 15000


def test_settlement_upload_accepts_explicit_default_currency():
    response = client.post(
        "/api/settlement/upload",
        data={"default_currency": "CNY", "cny_rate": "3650"},
        files={
            "file": (
                "settlement.csv",
                b"Order ID,Net amount\nCNY-1,15.00\n",
                "text/csv",
            )
        },
    )

    assert response.status_code == 200
    assert response.json()["parsed_inflows"][0]["amount_vnd"] == 54750


def test_settlement_upload_rejects_more_than_one_hundred_valid_rows():
    rows = ["Order ID,Net amount"] + [f"ORDER-{index},1000" for index in range(101)]
    response = client.post(
        "/api/settlement/upload",
        data={"default_currency": "VND"},
        files={"file": ("settlement.csv", "\n".join(rows).encode(), "text/csv")},
    )

    assert response.status_code == 422
    assert "100 khoản thu" in response.json()["detail"]


def test_runway_credits_day_zero_receipts_before_day_one():
    request = RunwayComputeRequest(
        initial_cash_vnd=100,
        min_reserve_vnd=0,
        fixed_costs=[{"day": 30, "amount_vnd": 150, "label": "Chi phí cuối kỳ"}],
        settlement_inflows=[{"day": 0, "amount_vnd": 25, "label": "Đã nhận ngày 0"}],
        simulation_days=30,
    )

    result = compute_runway(request)

    assert result.monthly_snapshots[0].cumulative_inflows_vnd == 25
    assert result.monthly_snapshots[0].closing_balance_vnd == -25


def test_runway_rejects_more_than_one_hundred_inflows():
    with pytest.raises(ValidationError):
        RunwayComputeRequest(
            initial_cash_vnd=0,
            settlement_inflows=[
                {"day": 1, "amount_vnd": 1, "label": "thu"} for _ in range(101)
            ],
        )


def test_business_context_and_settlement_import_limit_inflow_count():
    inflow = {"day": 1, "amount_vnd": 1, "description": "thu"}
    with pytest.raises(ValidationError):
        BusinessContextInput(
            initial_cash_vnd=0,
            min_reserve_vnd=0,
            expected_inflows=[inflow] * 101,
        )

    settlement_inflow = {
        "day": 1,
        "amount_vnd": 1,
        "label": "thu",
        "platform": "other",
    }
    with pytest.raises(ValidationError):
        SettlementImportRequest(inflows=[settlement_inflow] * 101)
