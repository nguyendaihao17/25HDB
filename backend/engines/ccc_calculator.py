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


def generate_upcoming_reminders(purchase_outflows: List[dict] = None, fixed_costs: List[dict] = None) -> RemindersResponse:
    """Tổng hợp lịch nhắc nợ, hạn trả thuế và các mốc chi phí trọng yếu."""
    reminders: List[ReminderItem] = []

    # 1. Hạn thuế định kỳ (ngày 20 và 30 hàng tháng)
    reminders.append(ReminderItem(
        reminder_id="REM_TAX_VAT",
        due_day=20,
        title="Kê khai và nộp thuế GTGT & TNCN sàn TMĐT",
        category="TAX",
        amount_vnd=5000000,
        is_urgent=True,
    ))

    # 2. Các đợt thanh toán NCC theo đơn hàng
    if purchase_outflows:
        for idx, po in enumerate(purchase_outflows):
            reminders.append(ReminderItem(
                reminder_id=f"REM_PO_{idx}",
                due_day=po.get("day", 15),
                title=f"Thanh toán đợt hàng: {po.get('label', 'Nhà cung cấp')}",
                category="SUPPLIER_PAYMENT",
                amount_vnd=po.get("amount_vnd", 0),
                is_urgent=po.get("day", 15) <= 7,
            ))
    else:
        reminders.append(ReminderItem(
            reminder_id="REM_PO_DEMO",
            due_day=15,
            title="Thanh toán 70% còn lại cho xưởng sản xuất",
            category="SUPPLIER_PAYMENT",
            amount_vnd=45000000,
            is_urgent=False,
        ))

    # 3. Tiền thuê kho / dịch vụ
    reminders.append(ReminderItem(
        reminder_id="REM_RENT_WAREHOUSE",
        due_day=30,
        title="Tiền thuê kho bãi & hoàn tất đơn hàng (Fulfillment)",
        category="FIXED_COST",
        amount_vnd=8000000,
        is_urgent=False,
    ))

    # 4. Dự kiến tiền đối soát về tài khoản
    reminders.append(ReminderItem(
        reminder_id="REM_SETTLE_INFLOW",
        due_day=7,
        title="Đợt đối soát tiền bán Shopee về ví",
        category="SETTLEMENT",
        amount_vnd=32000000,
        is_urgent=False,
    ))

    reminders.sort(key=lambda x: x.due_day)
    total_due = sum(r.amount_vnd for r in reminders if r.category != "SETTLEMENT")

    return RemindersResponse(
        reminders=reminders,
        total_upcoming_due_vnd=total_due,
    )
