"""
backend/engines/morphos_input_builder.py — Hàm dựng MorphosInput dùng chung giữa Web API và MCP Server.
Tuân thủ nguyên tắc Single Source of Truth:
- Đọc điều khoản báo giá (đơn giá, phí, thuế, trả ngay, lịch thanh toán) từ bản lưu server.
- Dự trữ tối thiểu (min_reserve_vnd) được lấy theo cấu hình doanh nghiệp (business_context), không mặc định 0.
"""

import json
from typing import Dict, Any, List, Optional, Union
from backend.database.db_manager import db, get_confirmed_quote
from backend.ai.schemas import MorphosEvaluationRequest, PriceTier, StandardQuoteRecord
from backend.engines.morphos_engine_b import MorphosInput


def build_morphos_input(
    plan_req: Union[MorphosEvaluationRequest, Dict[str, Any]],
    workspace: str = "default",
) -> MorphosInput:
    """
    Dựng MorphosInput từ request hoặc dict.
    Dùng chung giữa API Web (/api/morphos/evaluate) và MCP Server.
    """
    if isinstance(plan_req, MorphosEvaluationRequest):
        req_dict = plan_req.model_dump()
        price_tiers_raw = plan_req.price_tiers
        unconfirmed_raw = plan_req.unconfirmed_field_names
        inflows_raw = plan_req.expected_inflows
        schedule_raw = plan_req.payment_schedule
    else:
        req_dict = dict(plan_req)
        price_tiers_raw = req_dict.get("price_tiers", [])
        unconfirmed_raw = req_dict.get("unconfirmed_field_names", [])
        inflows_raw = req_dict.get("expected_inflows", [])
        schedule_raw = req_dict.get("payment_schedule", [])

    req_ws = req_dict.get("workspace_id") or workspace
    tiers = [
        PriceTier(
            min_qty=t.min_qty if hasattr(t, "min_qty") else t.get("min_qty", 0),
            max_qty=t.max_qty if hasattr(t, "max_qty") else t.get("max_qty", None),
            unit_price_vnd=t.unit_price_vnd if hasattr(t, "unit_price_vnd") else t.get("unit_price_vnd", 0),
        )
        for t in price_tiers_raw
    ]

    all_confirmed = False
    unconfirmed = list(unconfirmed_raw)
    saved: Dict[str, Any] = {}
    raw_saved: Dict[str, Any] = {}

    quote_id = req_dict.get("quote_id")
    manual_scenario = bool(req_dict.get("manual_scenario")) and not (quote_id and str(quote_id).strip())
    if not quote_id or not str(quote_id).strip():
        if manual_scenario:
            all_confirmed = True
        else:
            unconfirmed.append("quote_id (Yêu cầu mã báo giá đã xác nhận qua /api/quotes/confirm)")
    else:
        snapshot_row = db.get_confirmed_quote(str(quote_id).strip(), req_ws)
        if not snapshot_row:
            quote_record = get_confirmed_quote(str(quote_id).strip(), req_ws)
            if not quote_record:
                unconfirmed.append(f"Không tìm thấy báo giá đã xác nhận '{quote_id}' trong workspace.")
            else:
                saved = quote_record.model_dump()
                raw_saved = dict(saved)
                all_confirmed = True
        else:
            try:
                raw_saved = json.loads(snapshot_row.get("confirmed_payload_json", "{}"))
            except Exception:
                raw_saved = {}
            quote_record = get_confirmed_quote(str(quote_id).strip(), req_ws)
            saved = quote_record.model_dump() if quote_record else {}
            all_confirmed = True

    # 1. Bối cảnh doanh nghiệp: dự trữ tối thiểu lấy theo cấu hình doanh nghiệp, không mặc định 0
    biz_ctx = db.get_business_context(req_ws) or {}
    configured_min_reserve = int(biz_ctx.get("min_reserve_vnd") or 0)
    
    req_reserve = req_dict.get("min_reserve_vnd")
    if req_reserve is None:
        min_reserve = configured_min_reserve
    else:
        min_reserve = max(0, int(req_reserve))

    req_initial_cash = req_dict.get("initial_cash_vnd")
    if req_initial_cash is None:
        initial_cash = int(biz_ctx.get("initial_cash_vnd") or 0)
    else:
        initial_cash = int(req_initial_cash)

    req_rate = req_dict.get("short_term_loan_rate_annual")
    if req_rate is None:
        loan_rate = float(biz_ctx.get("short_term_loan_rate_annual") or 0.15)
    else:
        loan_rate = float(req_rate)

    # 2. Chuẩn hóa lịch thanh toán: ưu tiên đọc từ bản lưu phía server
    saved_schedule = raw_saved.get("payment_schedule") if raw_saved.get("payment_schedule") else saved.get("payment_schedule")
    parsed_schedule = []
    if saved_schedule:
        total_payment = saved.get("total_payment_vnd") or (
            int(saved.get("quantity", 0)) * int(saved.get("base_unit_price_vnd", 0))
            + int(saved.get("shipping_fee_vnd", 0))
            + int(saved.get("tax_vnd", 0))
            + int(saved.get("other_cost_vnd", 0))
        )
        for idx, s in enumerate(saved_schedule):
            if isinstance(s, (list, tuple)) and len(s) >= 2:
                day_val = int(s[0])
                val = float(s[1])
                # Nếu val <= 100 coi là percent, ngược lại là amount_vnd
                amt = int(round(total_payment * val / 100.0)) if val <= 100 else int(val)
                lbl = str(s[2]) if len(s) > 2 else f"Đợt {idx + 1}"
                parsed_schedule.append((day_val, amt, lbl))
            elif isinstance(s, dict):
                d = int(s.get("day", 0))
                if "amount_vnd" in s or "amount" in s:
                    amt = int(s.get("amount_vnd", s.get("amount", 0)))
                elif "percent" in s:
                    amt = int(round(total_payment * float(s["percent"]) / 100.0))
                else:
                    amt = 0
                lbl = str(s.get("label", f"Đợt {idx + 1}"))
                parsed_schedule.append((d, amt, lbl))
            elif hasattr(s, "day"):
                d = int(getattr(s, "day", 0))
                if getattr(s, "percent", None) is not None and getattr(s, "percent") > 0:
                    amt = int(round(total_payment * float(getattr(s, "percent")) / 100.0))
                else:
                    amt = int(getattr(s, "amount_vnd", 0))
                lbl = str(getattr(s, "label", f"Đợt {idx + 1}"))
                parsed_schedule.append((d, amt, lbl))

    if not parsed_schedule and schedule_raw:
        for idx, item in enumerate(schedule_raw):
            if hasattr(item, "day") and hasattr(item, "amount_vnd"):
                parsed_schedule.append((int(item.day), int(item.amount_vnd), str(getattr(item, "label", f"Đợt {idx + 1}"))))
            elif isinstance(item, dict):
                d = int(item.get("day", 0))
                amt = int(item.get("amount_vnd", item.get("amount", 0)))
                lbl = str(item.get("label", f"Đợt {idx + 1}"))
                parsed_schedule.append((d, amt, lbl))

    # 3. Chuẩn hóa dòng tiền thu dự kiến
    parsed_inflows = []
    for idx, item in enumerate(inflows_raw):
        if hasattr(item, "day") and hasattr(item, "amount_vnd"):
            parsed_inflows.append((int(item.day), int(item.amount_vnd), str(getattr(item, "label", f"Thu {idx + 1}")), bool(getattr(item, "is_uncertain", True))))
        elif isinstance(item, dict):
            d = int(item.get("day", 0))
            amt = int(item.get("amount_vnd", item.get("amount", 0)))
            lbl = str(item.get("label", f"Thu {idx + 1}"))
            uncertain = bool(item.get("is_uncertain", True))
            parsed_inflows.append((d, amt, lbl, uncertain))
        elif isinstance(item, (list, tuple)) and len(item) >= 2:
            d = int(item[0])
            amt = int(item[1])
            lbl = str(item[2]) if len(item) > 2 else f"Thu {idx + 1}"
            uncertain = bool(item[3]) if len(item) > 3 else True
            parsed_inflows.append((d, amt, lbl, uncertain))

    # 4. Đọc các trường điều khoản từ bản lưu server (Single Source of Truth)
    sku = raw_saved.get("sku") or req_dict.get("sku") or saved.get("sku") or ""
    product_name = raw_saved.get("product_name") or req_dict.get("product_name") or saved.get("product_name") or sku
    quantity = int(raw_saved.get("quantity") or req_dict.get("quantity") or saved.get("quantity") or 0)
    unit = raw_saved.get("unit") or req_dict.get("unit") or saved.get("unit") or "hộp"
    moq = int(raw_saved.get("moq") or req_dict.get("moq") or saved.get("moq") or 0)
    base_unit_price = int(raw_saved.get("base_unit_price_vnd") or req_dict.get("base_unit_price_vnd") or req_dict.get("unit_price_vnd") or saved.get("base_unit_price_vnd") or 0)
    valid_until_raw = next(
        (
            v
            for v in (
                raw_saved.get("quote_valid_until_day"),
                req_dict.get("quote_valid_until_day"),
                saved.get("quote_valid_until_day"),
            )
            if v is not None
        ),
        30,
    )
    valid_until = int(valid_until_raw)
    
    ship_val = raw_saved.get("shipping_fee_vnd")
    if ship_val is None:
        ship_val = saved.get("shipping_fee_vnd")
    if ship_val is None:
        ship_val = req_dict.get("shipping_fee_vnd")
    shipping_fee = None if manual_scenario and ship_val is None else int(ship_val or 0)

    tax_val = raw_saved.get("tax_vnd")
    if tax_val is None:
        tax_val = saved.get("tax_vnd")
    if tax_val is None:
        tax_val = req_dict.get("tax_vnd")
    tax_vnd = None if manual_scenario and tax_val is None else int(tax_val or 0)

    other_val = raw_saved.get("other_cost_vnd")
    if other_val is None:
        other_val = saved.get("other_cost_vnd")
    if other_val is None:
        other_val = req_dict.get("other_cost_vnd")
    other_cost = None if manual_scenario and other_val is None else int(other_val or 0)
    spot_price = req_dict.get("spot_total_price_vnd") if req_dict.get("spot_total_price_vnd") is not None else (raw_saved.get("spot_total_price_vnd") or saved.get("spot_total_price_vnd"))

    return MorphosInput(
        sku=sku,
        product_name=product_name,
        quantity=quantity,
        unit=unit,
        moq=moq,
        base_unit_price_vnd=base_unit_price,
        price_tiers=tiers,
        quote_valid_until_day=valid_until,
        acceptance_day=int(req_dict.get("acceptance_day", 0)),
        initial_cash_vnd=initial_cash,
        min_reserve_vnd=min_reserve,
        payment_schedule=parsed_schedule,
        expected_inflows=parsed_inflows,
        inflow_realization_rate=float(req_dict.get("inflow_realization_rate", 1.0)),
        inflow_delay_days=int(req_dict.get("inflow_delay_days", 0)),
        shipping_fee_vnd=shipping_fee,
        tax_vnd=tax_vnd,
        other_cost_vnd=other_cost,
        all_required_fields_confirmed=all_confirmed,
        unconfirmed_field_names=unconfirmed,
        manual_scenario=manual_scenario,
        spot_total_price_vnd=spot_price,
        spot_payment_day=int(req_dict.get("spot_payment_day", 0)),
        short_term_loan_rate_annual=loan_rate,
    )
