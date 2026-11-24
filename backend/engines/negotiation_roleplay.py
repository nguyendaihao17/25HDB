"""
backend/engines/negotiation_roleplay.py — Phòng tập đàm phán đối kháng AI (AI Negotiation Roleplay Simulator).
Mô phỏng chân thực các nhà cung cấp / chủ xưởng Trung Quốc với nhiều tính cách khác nhau.
Chấm điểm chiến thuật (Tactical Score) và hướng dẫn người bán lật ngược thế cờ.
"""

from typing import Dict, Any, List
from backend.ai.schemas import (
    RoleplayTurnRequest,
    RoleplayTurnResponse,
    RoleplayCritique,
    RoleplayPersona,
)
from backend.ai.gemini_gateway import gateway


PERSONAS: Dict[str, RoleplayPersona] = {
    "tough_boss": RoleplayPersona(
        persona_id="tough_boss",
        name="Lý Tổng (Li Zong)",
        company_title="Tổng Giám Đốc xưởng gia dụng & khuôn mẫu Thâm Quyến",
        avatar_style="tough_boss",
        difficulty="HARD",
        personality_prompt=(
            "Bạn là Lý Tổng, chủ một xưởng sản xuất quy mô lớn tại Thâm Quyến. "
            "Tính cách: Thực dụng, cứng rắn, chỉ tôn trọng số lượng đặt hàng lớn (MOQ) và uy tín tài chính. "
            "Bạn ghét những người mới bắt đầu ép giá khi đơn hàng nhỏ. Bạn đòi cọc ít nhất 40-50% và không dễ cho nợ."
        ),
    ),
    "cooperative_partner": RoleplayPersona(
        persona_id="cooperative_partner",
        name="Trần Quản Lý (Manager Chen)",
        company_title="Trưởng phòng kinh doanh xưởng phụ kiện Quảng Châu",
        avatar_style="cooperative_partner",
        difficulty="MEDIUM",
        personality_prompt=(
            "Bạn là Trần Quản Lý. Bạn muốn phát triển thị trường Đông Nam Á lâu dài. "
            "Tính cách: Cởi mở, linh hoạt, sẵn sàng hỗ trợ chia đợt thanh toán hoặc giảm nhẹ đơn giá nếu đối tác cam kết đơn lặp lại hàng tháng."
        ),
    ),
    "shrewd_agent": RoleplayPersona(
        persona_id="shrewd_agent",
        name="Vương Đại Lý (Agent Wang)",
        company_title="Giám đốc công ty xuất nhập khẩu & gom hàng Nghĩa Ô (Yiwu)",
        avatar_style="shrewd_agent",
        difficulty="MEDIUM",
        personality_prompt=(
            "Bạn là Vương Đại Lý. Bạn là thương nhân trung gian sành sỏi. "
            "Tính cách: Khéo léo, hay nói ngọt nhưng luôn gài các chi phí ngầm như điều khoản giao hàng EXW, phụ phí đóng gói xuất khẩu."
        ),
    ),
}


def simulate_negotiation_turn(req: RoleplayTurnRequest) -> RoleplayTurnResponse:
    """Xử lý một lượt đàm phán giữa người mua và nhà cung cấp AI."""
    persona = PERSONAS.get(req.persona_id, PERSONAS["tough_boss"])
    user_msg = req.user_offer.strip()

    # Phân tích chiến thuật dựa trên nội dung đề nghị của người dùng
    score = 65
    leverages = []
    vulnerabilities = []

    user_msg_lower = user_msg.lower()

    if any(k in user_msg_lower for k in ["cam kết", "định kỳ", "lâu dài", "đơn sau", "tháng sau", "mùa vụ"]):
        score += 15
        leverages.append("Đã dùng đòn bẩy cam kết quan hệ đối tác dài hạn và đơn hàng lặp lại.")
    else:
        vulnerabilities.append("Chưa tạo được động lực cho xưởng (thiếu cam kết sản lượng tương lai).")

    if any(k in user_msg_lower for k in ["chia đợt", "chia lô", "hai lần", "50%", "30%"]):
        score += 10
        leverages.append("Khéo léo đề xuất chia nhỏ lô hàng để giảm áp lực thanh toán.")

    if any(k in user_msg_lower for k in ["đối thủ", "xưởng khác", "bên khác", "báo giá khác"]):
        score += 10
        leverages.append("Tạo áp lực cạnh tranh giá từ các nhà cung cấp thay thế.")

    if any(k in user_msg_lower for k in ["vốn ít", "không có tiền", "khó khăn", "startup mới"]):
        score -= 20
        vulnerabilities.append("Bộc lộ thế yếu tài chính khiến xưởng có tâm lý e ngại rủi ro quỵt nợ.")

    score = max(20, min(95, score))

    # Xây dựng câu trả lời từ chủ xưởng (Lý Tổng / Trần Quản Lý)
    supplier_reply = ""
    concession = None
    deal_accepted = False

    if persona.persona_id == "tough_boss":
        if score >= 80:
            supplier_reply = (
                "Tôi hiểu thiện chí muốn hợp tác lâu dài của bạn. Thông thường với số lượng này chúng tôi bắt buộc trả 100% trước khi bốc hàng. "
                "Tuy nhiên, nếu bạn đồng ý đặt cọc 35% ngay hôm nay, tôi có thể duyệt cho bạn thanh toán 65% còn lại sau 15 ngày kể từ khi hàng rời cảng."
            )
            concession = "Chấp nhận lùi thanh toán 65% còn lại thêm 15 ngày; cọc 35%."
            deal_accepted = True
        elif score >= 60:
            supplier_reply = (
                "Đơn giá hiện tại là giá xuất xưởng tốt nhất rồi, biên lợi nhuận của xưởng rất mỏng. "
                "Nếu bạn muốn giảm 5% hay hoãn 30 ngày, bạn phải nâng số lượng lên tối thiểu gấp đôi, hoặc chia làm 2 đợt giao thì chúng tôi mới làm việc được."
            )
            concession = "Gợi ý tăng số lượng gấp đôi hoặc chia 2 đợt giao."
        else:
            supplier_reply = (
                "Số lượng này của bạn xưởng tôi chạy nửa buổi là xong máy. Chúng tôi không thể cho nợ hay giảm giá với đơn hàng quy mô này được. "
                "Quy tắc xưởng tôi: cọc 50%, thanh toán đủ 50% còn lại trước khi xuất container. Bạn cân nhắc đi nhé."
            )
    else:
        # Persona hợp tác
        if score >= 70:
            supplier_reply = (
                "Rất hoan nghênh bạn hợp tác cùng chúng tôi! Tôi có thể hỗ trợ bạn thanh toán 30% khi ký đơn, 40% khi giao hàng và 30% còn lại sau 20 ngày. "
                "Hy vọng sau đợt này bạn sẽ tiếp tục tái đặt hàng đều đặn."
            )
            concession = "Đồng ý chia thanh toán 3 đợt: 30% - 40% - 30% (nợ 20 ngày)."
            deal_accepted = True
        else:
            supplier_reply = (
                "Tôi rất muốn hỗ trợ bạn, nhưng để xin ban giám đốc duyệt điều khoản trả chậm 30 ngày, tôi cần một bản kế hoạch tiêu thụ hàng rõ ràng hơn từ bạn."
            )

    critique = RoleplayCritique(
        tactical_score=score,
        leverage_detected=leverages or ["Chưa phát hiện đòn bẩy rõ ràng"],
        vulnerabilities=vulnerabilities or ["Không có sơ hở nghiêm trọng"],
        coaching_tip=(
            "Đừng bao giờ nói 'tôi không đủ tiền', hãy nói 'chính sách dòng tiền của công ty chúng tôi yêu cầu đối soát 15 ngày'. "
            "Dùng đòn bẩy chia lô giao hàng để vừa không chôn vốn, vừa giữ được giá tốt theo MOQ cam kết."
        ),
        suggested_counter_offer=(
            f"Chào {persona.name}, chúng tôi dự kiến ký hợp đồng khung phân phối cả năm với tổng sản lượng lớn. "
            "Đối với lô mở màn này, chúng tôi đề xuất cọc 30%, và thanh toán nốt sau 15 ngày nhận hàng để kiểm tra chất lượng. "
            "Nếu ổn định, chúng tôi sẽ chốt lịch đặt hàng cố định hàng tháng."
        ),
    )

    return RoleplayTurnResponse(
        supplier_reply=supplier_reply,
        concession_offered=concession,
        deal_accepted=deal_accepted,
        critique=critique,
    )
