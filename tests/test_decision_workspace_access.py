"""Decision tracking routes must not permit cross-workspace access."""

import pytest
from fastapi import HTTPException

from backend.ai.schemas import ActualEventCreate, DecisionRecordCreate
from backend.main import (
    add_actual_event_endpoint,
    create_decision_endpoint,
    get_decision_endpoint,
    get_variance_summary_endpoint,
    list_actual_events_endpoint,
    list_decisions_endpoint,
)


def test_decision_routes_reject_a_different_workspace():
    with pytest.raises(HTTPException) as create_error:
        create_decision_endpoint(
            DecisionRecordCreate(quote_id="quote_private"),
            workspace="workspace_private",
            current_ws="default",
        )
    assert create_error.value.status_code == 403

    with pytest.raises(HTTPException) as list_error:
        list_decisions_endpoint(workspace="workspace_private", current_ws="default")
    assert list_error.value.status_code == 403

    with pytest.raises(HTTPException) as get_error:
        get_decision_endpoint("decision_private", workspace="workspace_private", current_ws="default")
    assert get_error.value.status_code == 403


def test_actuals_routes_scope_access_to_the_current_workspace():
    event = ActualEventCreate(event_type="inflow", actual_day=4, actual_amount_vnd=1_000_000)

    with pytest.raises(HTTPException) as add_error:
        add_actual_event_endpoint(
            "decision_private", event, workspace="workspace_private", current_ws="default"
        )
    assert add_error.value.status_code == 403

    with pytest.raises(HTTPException) as list_error:
        list_actual_events_endpoint(
            "decision_private", workspace="workspace_private", current_ws="default"
        )
    assert list_error.value.status_code == 403

    with pytest.raises(HTTPException) as variance_error:
        get_variance_summary_endpoint(
            "decision_private", workspace="workspace_private", current_ws="default"
        )
    assert variance_error.value.status_code == 403
