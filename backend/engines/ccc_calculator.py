"""
backend/engines/ccc_calculator.py — Bộ tính vòng quay tiền mặt (Cash Conversion Cycle) & Lịch nhắc hạn.
Công thức tài chính chuẩn mực:
CCC = DIO (Số ngày tồn kho) + DSO (Số ngày chờ thu tiền sàn) - DPO (Số ngày nợ nhà cung cấp).
"""

from typing import List
from backend.ai.schemas import (
    CccComputeRequest,
    CccMetrics,
    ReminderItem,
    RemindersResponse,
)


def compute_ccc(req: CccComputeRequest) -> CccMetrics:
    """Tính chu kỳ chuyển đổi tiền mặt (CCC)."""
    ccc = req.dio_days + req.dso_days - req.dpo_days

    if ccc <= 0:
        interp = "Mô hình kinh doanh cực kỳ vượt trội: Bạn đang dùng vốn của nhà cung cấp để sinh lời trước khi phải trả tiền."
        recom = "Duy trì vị thế đàm phán tốt với NCC; cân nhắc mở rộng quy mô khi chi phí vốn bằng 0."
    elif ccc <= 30:
        interp = "Vòng quay tiền mặt lành mạnh: Tiền bị chôn trong quy trình chưa tới 1 tháng."
        recom = "Duy trì tốc độ bán hàng hiện tại và theo dõi sát sao lịch đối soát của sàn."
    elif ccc <= 60:
        interp = "Vòng quay tiền ở mức trung bình: Cần chuẩn bị nguồn vốn dự phòng tương đương 2 tháng dòng tiền."
        recom = "Cần rút ngắn số ngày tồn kho (DIO) bằng cách giảm MOQ hoặc đàm phán kéo dài DPO với NCC."
    else:
        interp = "CẢNH BÁO RỦI RO CHÔN VỐN NGUY HIỂM: Tiền bị giam hơn 60 ngày. Rất dễ đứt gãy dòng tiền khi có cú sốc."
        recom = "Ưu tiên đàm phán thanh toán sau (tăng DPO) và xả bớt hàng tồn (giảm DIO) ngay lập tức."

    return CccMetrics(
        dio_days=req.dio_days,
        dso_days=req.dso_days,
        dpo_days=req.dpo_days,
        ccc_days=round(ccc, 1),
        interpretation=interp,
        recommendation=recom,
    )


_TAX_KEYWORDS = ("thuế", "vat", "gtgt", "tndn", "tncn", "nđ 117", "nd 117")
_LOAN_KEYWORDS = ("vay", "lãi", "trả góp", "ngân hàng", "thấu chi", "vốn lưu động")


def _classify_fixed_cost_reminder(cost: dict) -> tuple[str, str]:
    """Phân loại khoản chi định kỳ thành TAX, LOAN hoặc FIXED_COST."""
    raw_cat = str(cost.get("cost_category", "") or "").strip().lower()
    label = str(cost.get("label") or "Khoản chi").strip()
    label_lower = label.lower()

    if raw_cat == "tax" or any(kw in label_lower for kw in _TAX_KEYWORDS):
        return "TAX", f"Nghĩa vụ thuế (NĐ 117/2025 / kê khai quý): {label}"
    if raw_cat in {"loan", "debt"} or any(kw in label_lower for kw in _LOAN_KEYWORDS):
        return "LOAN", f"Trả nợ vay / Lãi định kỳ: {label}"
    return "FIXED_COST", f"Chi phí vận hành: {label}"


def generate_upcoming_reminders(
    purchase_outflows: List[dict] | None = None,
    fixed_costs: List[dict] | None = None,
    expected_inflows: List[dict] | None = None,
) -> RemindersResponse:
    """Tổng hợp các mốc thu chi do doanh nghiệp đã khai báo trong 30 ngày đầu (bao gồm TAX và LOAN nếu có)."""
    reminders: List[ReminderItem] = []

    for index, outflow in enumerate(purchase_outflows or []):
        day = int(outflow.get("day", 0))
        amount = int(outflow.get("amount_vnd", 0))
        if 1 <= day <= 30 and amount > 0:
            reminders.append(ReminderItem(
                reminder_id=f"REM_PO_{index}",
                due_day=day,
                title=f"Thanh toán nhà cung cấp: {outflow.get('label') or 'Khoản chi'}",
                category="SUPPLIER_PAYMENT",
                amount_vnd=amount,
                is_urgent=day <= 7,
            ))

    for index, cost in enumerate(fixed_costs or []):
        day = int(cost.get("day", 0))
        amount = int(cost.get("amount_vnd", 0))
        if 1 <= day <= 30 and amount > 0:
            category, title = _classify_fixed_cost_reminder(cost)
            reminders.append(ReminderItem(
                reminder_id=f"REM_COST_{index}",
                due_day=day,
                title=title,
                category=category,
                amount_vnd=amount,
                is_urgent=day <= 7,
            ))

    for index, inflow in enumerate(expected_inflows or []):
        day = int(inflow.get("day", 0))
        amount = int(inflow.get("amount_vnd", 0))
        if 1 <= day <= 30 and amount > 0:
            reminders.append(ReminderItem(
                reminder_id=f"REM_INFLOW_{index}",
                due_day=day,
                title=f"Khoản thu dự kiến: {inflow.get('label') or inflow.get('description') or 'Thu tiền'}",
                category="SETTLEMENT",
                amount_vnd=amount,
                is_urgent=False,
            ))

    reminders.sort(key=lambda x: (x.due_day, x.reminder_id))
    total_due = sum(r.amount_vnd for r in reminders if r.category != "SETTLEMENT")

    return RemindersResponse(
        reminders=reminders,
        total_upcoming_due_vnd=total_due,
    )
