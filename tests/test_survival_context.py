from backend.engines.ccc_calculator import generate_upcoming_reminders


def test_reminders_are_empty_without_saved_cashflow_events():
    response = generate_upcoming_reminders()

    assert response.reminders == []
    assert response.total_upcoming_due_vnd == 0


def test_reminders_reflect_only_configured_events_within_first_30_days():
    response = generate_upcoming_reminders(
        purchase_outflows=[
            {"day": 15, "amount_vnd": 7000000, "label": "Đợt 2 nhà cung cấp"},
            {"day": 31, "amount_vnd": 9000000, "label": "Ngoài kỳ nhắc"},
        ],
        fixed_costs=[
            {"day": 5, "amount_vnd": 2000000, "label": "Thuê kho"},
        ],
        expected_inflows=[
            {"day": 7, "amount_vnd": 5000000, "description": "Đối soát sàn"},
        ],
    )

    assert [item.due_day for item in response.reminders] == [5, 7, 15]
    assert {item.category for item in response.reminders} == {
        "FIXED_COST",
        "SETTLEMENT",
        "SUPPLIER_PAYMENT",
    }
    assert response.total_upcoming_due_vnd == 9000000
    assert all("thuế" not in item.title.lower() for item in response.reminders)
