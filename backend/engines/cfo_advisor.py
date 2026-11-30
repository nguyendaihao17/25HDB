"""
backend/engines/cfo_advisor.py — Động cơ Cố vấn Trưởng (Virtual CFO) chủ động.
Tự động quét bối cảnh dòng tiền, báo giá và rủi ro tín dụng để đưa ra các phân tích chiến lược sắc bén.
Toàn bộ số liệu tuân thủ chuẩn VND nguyên (int) và kiểm toán toán học.
"""

from typing import List, Dict, Any, Optional
from backend.ai.schemas import CfoInsightsRequest, CfoInsightsResponse, CfoInsightItem


def format_vnd(amount: Optional[int]) -> str:
    if amount is None:
        return "—"
    return f"{int(round(amount)):,} VND"


def analyze_cfo_insights(req: CfoInsightsRequest) -> CfoInsightsResponse:
    """Tạo các phân tích và cảnh báo chủ động từ Giám đốc Tài chính AI."""
    insights: List[CfoInsightItem] = []
    score = 85

    # 1. Phân tích bẫy chi phí vốn ngầm (Trade Credit Implicit Rate)
    rate = req.trade_credit_implied_annual_rate_pct or 0.0
    if rate > 20.0:
        score -= 20
        insights.append(CfoInsightItem(
            insight_id="CFO_IMPLICIT_RATE_TRAP",
            severity="CRITICAL",
            title="Bẫy lãi suất ngầm trong điều khoản trả chậm",
            summary=f"Nhà cung cấp tính lãi ngầm {rate:.1f}%/năm cho việc cho nợ tiền hàng.",
            detail=(
                f"Lãi suất trả chậm ngầm ({rate:.1f}%/năm) cao hơn nhiều so với lãi suất vay tín chấp ngân hàng (12-15%/năm). "
                "Nếu có thể tiếp cận vốn lưu động ngắn hạn, bạn nên đàm phán trả tiền ngay để lấy chiết khấu tiền mặt."
            ),
            action_label="Hỏi AI cách đàm phán chiết khấu tiền mặt",
            action_prompt=f"Lãi suất ngầm của xưởng là {rate:.1f}%. Hãy soạn thư đàm phán xin chiết khấu tiền mặt thay vì nợ.",
        ))
    elif rate > 12.0:
        score -= 10
        insights.append(CfoInsightItem(
            insight_id="CFO_IMPLICIT_RATE_WARN",
            severity="WARNING",
            title="Chi phí vốn thương mại ngang ngửa vay ngân hàng",
            summary=f"Lãi suất ngầm đạt {rate:.1f}%/năm. Cần cân nhắc phương án vốn.",
            detail="Điều khoản thanh toán trả chậm không hẳn là 'miễn phí'. Hãy cân nhắc các nguồn vốn thấu chi doanh nghiệp.",
            action_label="So sánh chi phí vốn",
            action_prompt="So sánh chi phí vốn giữa việc nợ xưởng và vay ngân hàng ngắn hạn cho đơn này.",
        ))

    # 2. Phân tích điểm tử huyệt dòng tiền (First Negative Cash Milestone)
    if req.negative_milestones:
        score -= 30
        first_neg = req.negative_milestones[0]
        day = first_neg.get("day", 0)
        shortfall = abs(first_neg.get("shortfall_vnd", 0) or first_neg.get("negative_balance_vnd", 0))
        cause = first_neg.get("cause", "") or "Lệch pha thu chi"

        insights.append(CfoInsightItem(
            insight_id="CFO_CASH_CLIFF",
            severity="CRITICAL",
            title=f"Tử huyệt tiền mặt xuất hiện tại Ngày +{day}",
            summary=f"Thâm hụt dự kiến khoảng {format_vnd(shortfall)} do {cause}.",
            detail=(
                f"Tại ngày thứ +{day}, số dư tiền mặt giảm xuống dưới ngưỡng an toàn tối thiểu. "
                "Doanh nghiệp có nguy cơ không đủ tiền thanh toán lô hàng hoặc chi trả chi phí cố định."
            ),
            action_label="Kích hoạt phương án cứu trợ dòng tiền",
            action_prompt=f"Dòng tiền bị thâm hụt {format_vnd(shortfall)} vào ngày {day}. Hãy gợi ý đòn bẩy khắc phục ngay.",
        ))
    elif req.morphos_status == "CONDITIONAL":
        insights.append(CfoInsightItem(
            insight_id="CFO_CONDITIONAL_SAFE",
            severity="OPPORTUNITY",
            title="Dòng tiền vượt qua kiểm tra với điều kiện phụ thuộc",
            summary="Phương án khả thi nếu các khoản thu đối soát từ sàn về đúng lịch cam kết.",
            detail="Số dư không bị âm, nhưng phụ thuộc vào việc tiền bán hàng không bị giam trên sàn quá 7 ngày.",
            action_label="Kiểm tra độ trễ sàn",
            action_prompt="Nếu sàn Shopee thanh toán trễ 7 ngày thì phương án này có an toàn không?",
        ))

    # 3. Phân tích đệm an toàn dự phòng (Min Reserve Buffer)
    init_cash = req.initial_cash_vnd or 0
    reserve = req.min_reserve_vnd or 0
    if init_cash > 0 and reserve > 0:
        ratio = reserve / init_cash
        if ratio < 0.15:
            score -= 10
            insights.append(CfoInsightItem(
                insight_id="CFO_RESERVE_THIN",
                severity="WARNING",
                title="Mức dự phòng rủi ro mỏng (<15% tổng tiền mặt)",
                summary="Dự phòng hiện tại chưa đủ chống đỡ biến động phí sàn hoặc tỷ lệ hoàn COD.",
                detail=f"Dự phòng chỉ chiếm {ratio*100:.1f}% tổng vốn. Khuyên bạn nên giữ mức dự phòng ít nhất 20-25%.",
                action_label="Nâng dự phòng",
                action_prompt="Tại sao mức dự phòng dưới 15% lại nguy hiểm trong kinh doanh TMĐT?",
            ))

    # 4. Phân tích áp lực nghĩa vụ thanh toán 30 ngày tới so với tiền mặt khả dụng
    upcoming_due = req.upcoming_outflows_30d_vnd or 0
    available_cash = max(0, init_cash - reserve)
    if upcoming_due > 0 and init_cash > 0 and upcoming_due > available_cash:
        gap_30d = upcoming_due - available_cash
        score -= 15
        insights.append(CfoInsightItem(
            insight_id="CFO_UPCOMING_30D_PRESSURE",
            severity="CRITICAL",
            title="Nghĩa vụ chi 30 ngày tới vượt tiền mặt khả dụng",
            summary=f"Tổng chi 30 ngày tới ({format_vnd(upcoming_due)}) vượt quỹ khả dụng sau dự phòng {format_vnd(gap_30d)}.",
            detail=(
                "Doanh nghiệp đang phụ thuộc vào các đợt tiền đối soát về đúng hạn trong 30 ngày tới để đủ tiền trả nhà cung cấp và định phí."
            ),
            action_label="Mô phỏng đòn bẩy sinh tồn",
            action_prompt="Hãy chạy công cụ đánh giá đòn bẩy sinh tồn để xử lý áp lực chi trả 30 ngày tới.",
        ))

    # 5. Phân tích chu kỳ đối soát sàn kéo dài (giam vốn lưu động)
    delay_days = req.platform_settlement_delay_days or 0
    if delay_days > 10:
        score -= 10
        insights.append(CfoInsightItem(
            insight_id="CFO_SETTLEMENT_DELAY_RISK",
            severity="WARNING",
            title=f"Chu kỳ đối soát sàn kéo dài ({delay_days} ngày)",
            summary="Thời gian tiền bị giam trên sàn quá 10 ngày làm tăng nguy cơ đứt thanh khoản ngắn hạn.",
            detail="Cần kiểm tra kịch bản cú sốc đối soát trễ thêm hoặc đàm phán giãn kỳ hạn thanh toán NCC tương ứng.",
            action_label="Kiểm tra cú sốc trễ đối soát",
            action_prompt=f"Hãy chạy cú sốc đối soát sàn trễ {delay_days} ngày để xem runway co hẹp bao nhiêu.",
        ))

    score = max(10, min(100, score))

    if score >= 80:
        headline = "Sức khỏe tài chính tốt: Đơn hàng khả thi và rủi ro trong tầm kiểm soát."
    elif score >= 50:
        headline = "Cảnh giác cao độ: Có rủi ro lệch pha thu chi cần điều chỉnh trước khi chốt đơn."
    else:
        headline = "BÁO ĐỘNG ĐỎ: Đơn hàng có nguy cơ gây đứt gãy dòng tiền mặt nghiêm trọng."

    return CfoInsightsResponse(
        headline=headline,
        overall_health_score=score,
        insights=insights,
    )
