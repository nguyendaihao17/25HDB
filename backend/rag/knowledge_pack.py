"""
backend/rag/knowledge_pack.py — Bộ tri thức chuẩn hóa về TMĐT Việt Nam & Tài chính SME.
Cung cấp dữ liệu tham chiếu cho Hybrid RAG (FTS5 BM25 + Gemini Embedding) để Cố vấn AI
và màn hình Thị trường trả lời có căn cứ [REF-x] thay vì trả lời chung chung.
"""

from __future__ import annotations

import datetime
import json
import logging
import sqlite3
from typing import Any, Callable, Dict, List, Optional

from backend.ai.gemini_gateway import gateway

logger = logging.getLogger(__name__)

KNOWLEDGE_PACK_VERSION = "v1.0"
KNOWLEDGE_SOURCE_REF = f"VietBiz Genesis Knowledge Pack {KNOWLEDGE_PACK_VERSION}"


KNOWLEDGE_PACK_RECORDS: List[Dict[str, Any]] = [
    {
        "record_id": "KB-VN-001",
        "topic": "Cơ cấu phí sàn TMĐT Việt Nam",
        "metric": "Thành phần phí sàn Shopee, TikTok Shop, Lazada",
        "unit": "khung tham chiếu",
        "period": "2025-2026",
        "region": "Việt Nam",
        "data_label": "assumption",
        "content_text": (
            "Khi tính giá bán trên sàn TMĐT Việt Nam (Shopee, TikTok Shop, Lazada), nhà bán hàng cần cộng đủ 5 nhóm chi phí trước khi kết luận lợi nhuận: "
            "(1) Phí cố định / hoa hồng sàn theo ngành hàng, (2) Phí thanh toán / giao dịch COD & ví điện tử, "
            "(3) Phí các gói hỗ trợ hiển thị như Freeship Xtra / Voucher Xtra hoặc chương trình tiếp thị liên kết (Affiliate), "
            "(4) Nghĩa vụ thuế theo quy định (GTGT, TNCN/TNDN tùy mô hình hộ kinh doanh hay doanh nghiệp), và "
            "(5) Chi phí vận hành ẩn gồm vật tư đóng gói, phí xử lý đơn, hao hụt kho và chênh lệch cước vận chuyển do khai báo sai cân nặng/kích thước quy đổi."
        ),
    },
    {
        "record_id": "KB-VN-002",
        "topic": "Biên đóng góp thực (True Margin) & Break-even ROAS",
        "metric": "Công thức tính biên lợi nhuận thực và điểm hòa vốn quảng cáo",
        "unit": "tỷ lệ",
        "period": "2025-2026",
        "region": "Việt Nam",
        "data_label": "assumption",
        "content_text": (
            "Công thức Biên đóng góp thực (True Margin) trên 1 đơn giao thành công: "
            "Lợi nhuận ròng = Giá bán thực thu (sau trợ giá shop) - Giá vốn (COGS + ship nội địa/nhập khẩu) - Tổng phí sàn & thuế - Chi phí đóng gói - Chi phí quảng cáo (Ads) - Dự phòng hoàn hủy. "
            "Điểm hòa vốn quảng cáo (Break-even ROAS) = 1 / Tỷ lệ biên lợi nhuận trước Ads. "
            "Ví dụ: nếu biên lợi nhuận sau giá vốn và phí sàn còn 25% doanh thu, Break-even ROAS là 4.0 (tương ứng Max ACOS = 25%); chạy Ads có ROAS thấp hơn ngưỡng này đồng nghĩa càng bán càng lỗ."
        ),
    },
    {
        "record_id": "KB-VN-003",
        "topic": "Tác động của hoàn hủy & boom hàng lên dòng tiền",
        "metric": "Rủi ro hoàn hủy đơn TMĐT và chi phí ngược",
        "unit": "khung rủi ro",
        "period": "2025-2026",
        "region": "Việt Nam",
        "data_label": "assumption",
        "content_text": (
            "Đơn hoàn hủy hoặc boom hàng không chỉ làm mất doanh thu mà còn bào mòn trực tiếp biên lợi nhuận của các đơn thành công vì shop vẫn phải chịu: "
            "chi phí đóng gói không thu hồi, chi phí quảng cáo đã tiêu cho đơn đó, thời gian giam tồn kho trên đường hoàn (thường 7-15 ngày), và tỷ lệ hư hỏng bao bì/móp méo hàng khi quay về kho. "
            "Khi đánh giá SKU mới, luôn cộng hệ số dự phòng hoàn hủy theo ngành hàng (thời trang thường cao hơn gia dụng tiêu chuẩn) vào True Margin trước khi tăng ngân sách Ads."
        ),
    },
    {
        "record_id": "KB-VN-004",
        "topic": "Kiểm soát chi phí ẩn & đối soát sàn TMĐT",
        "metric": "Checklist đối soát tiền về từ sàn",
        "unit": "checklist",
        "period": "2025-2026",
        "region": "Việt Nam",
        "data_label": "assumption",
        "content_text": (
            "Để tránh lệch giữa doanh thu hiển thị trên Seller Center và tiền thực nhận về tài khoản ngân hàng, shop cần đối soát định kỳ theo 4 hạng mục: "
            "(1) Phí chênh lệch trọng lượng/thể tích bị đơn vị vận chuyển truy thu, "
            "(2) Các khoản khấu trừ tự động từ chiến dịch khuyến mãi/flash sale hoặc đồng tài trợ mã giảm giá, "
            "(3) Đơn đã hoàn nhưng chưa nhập lại kho hoặc khiếu nại đền bù thất lạc chưa được hoàn tiền, và "
            "(4) Chu kỳ giải ngân của sàn (thường trễ sau khi khách bấm đã nhận hàng) gây độ trễ dòng tiền DSO."
        ),
    },
    {
        "record_id": "KB-VN-005",
        "topic": "Chu kỳ Chuyển đổi Tiền mặt (CCC) trong TMĐT",
        "metric": "Công thức CCC = DIO + DSO - DPO",
        "unit": "ngày",
        "period": "2025-2026",
        "region": "Việt Nam",
        "data_label": "assumption",
        "content_text": (
            "Chu kỳ chuyển đổi tiền mặt (Cash Conversion Cycle) được tính bằng: CCC = DIO + DSO - DPO. "
            "Trong đó: DIO (Days Inventory Outstanding) là số ngày hàng nằm trong kho hoặc trên đường nhập về; "
            "DSO (Days Sales Outstanding) là số ngày chờ sàn đối soát/thu tiền COD về tài khoản; "
            "DPO (Days Payable Outstanding) là số ngày được xưởng/nhà cung cấp cho nợ công nợ. "
            "CCC càng lớn nghĩa là vốn bị giam càng lâu; muốn tăng trưởng mà không đứt dòng tiền, shop cần rút ngắn DIO (nhập đúng vòng quay), giảm DSO và đàm phán kéo dài DPO."
        ),
    },
    {
        "record_id": "KB-VN-006",
        "topic": "Bẫy MOQ cao & thanh toán trước 100%",
        "metric": "Tác động của MOQ lên tồn quỹ và rủi ro thanh khoản",
        "unit": "khung phân tích",
        "period": "2025-2026",
        "region": "Việt Nam",
        "data_label": "assumption",
        "content_text": (
            "Xưởng thường chào đơn giá rẻ hơn nếu nâng MOQ (số lượng đặt tối thiểu) và yêu cầu thanh toán 100% ngay khi đặt hàng. "
            "Tuy nhiên, chiết khấu 5-10% đơn giá có thể trở thành bẫy tài chính nếu làm số dư tiền mặt tụt xuống dưới Ngưỡng dự phòng tối thiểu (Min Reserve), "
            "khiến doanh nghiệp không còn vốn chạy quảng cáo, trả lương hoặc xử lý chi phí phát sinh trong lúc hàng chưa kịp bán hết. "
            "Trong bài toán MORPHOS, phương án đơn giá cao hơn một chút nhưng cho trả góp theo đợt (ví dụ 30/70) thường an toàn thanh khoản hơn hẳn phương án giá rẻ trả 100% ngày 0."
        ),
    },
    {
        "record_id": "KB-VN-007",
        "topic": "Chiến lược chia đợt thanh toán & công nợ gối đầu",
        "metric": "Cấu trúc thanh toán 30/70, 30/40/30 và công nợ DPO",
        "unit": "khung đàm phán",
        "period": "2025-2026",
        "region": "Việt Nam",
        "data_label": "assumption",
        "content_text": (
            "Các cấu trúc chia đợt thanh toán phổ biến giúp giảm áp lực dòng tiền ngày 0 gồm: "
            "(1) Cọc 30% khi lên đơn, 70% trước khi giao hàng hoặc sau khi kiểm hàng QC tại xưởng; "
            "(2) Cọc 30%, thanh toán 40% khi hàng lên tàu/xe, 30% còn lại sau khi nhận đủ hàng tại kho (Net 15-30); "
            "(3) Đặt cọc khung theo sản lượng quý nhưng chia nhỏ lịch giao hàng (Split Shipment) mỗi 2-4 tuần để giữ vòng quay tồn kho DIO gọn nhẹ."
        ),
    },
    {
        "record_id": "KB-VN-008",
        "topic": "Phân biệt Lợi nhuận kế toán & Dòng tiền thực (Runway)",
        "metric": "Vì sao shop có lãi trên báo cáo vẫn có thể thiếu tiền mặt",
        "unit": "khung tài chính",
        "period": "2025-2026",
        "region": "Việt Nam",
        "data_label": "assumption",
        "content_text": (
            "Shop TMĐT thường gặp nghịch lý 'báo cáo có lãi nhưng tài khoản cạn tiền' do 3 nguyên nhân: "
            "(1) Lợi nhuận nằm kẹt trong hàng tồn kho tăng thêm khi nhập lô mới lớn hơn lượng bán ra, "
            "(2) Doanh thu đã ghi nhận nhưng tiền đang treo ở trạng thái chờ sàn đối soát (DSO), và "
            "(3) Chi phí cố định, ngân sách Ads và tiền cọc lô tiếp theo phải chi ra trước bằng tiền mặt. "
            "Vì vậy luôn cần kiểm tra Số dư tiền mặt thấp nhất (Lowest Cash Point) và Runway theo kịch bản thu chậm (ví dụ chỉ thu 80% đúng hạn)."
        ),
    },
    {
        "record_id": "KB-VN-009",
        "topic": "Điều kiện giao hàng Incoterms (EXW, FOB, CIF, DDP)",
        "metric": "So sánh trách nhiệm và rủi ro khi nhập hàng Trung Quốc / quốc tế",
        "unit": "khung thương mại",
        "period": "2025-2026",
        "region": "Xuyên biên giới",
        "data_label": "assumption",
        "content_text": (
            "Khi nhận báo giá từ xưởng Trung Quốc (1688, Alibaba, WeChat), cần xác định rõ điều kiện giao hàng để so sánh công bằng tổng chi phí về kho (Landed Cost): "
            "- EXW: Giá tại cửa xưởng; người mua tự lo bốc xếp, vận chuyển nội địa, thông quan xuất khẩu và cước về Việt Nam. "
            "- FOB: Xưởng chịu chi phí đưa hàng ra cảng/bến xuất và làm thủ tục xuất khẩu; người mua chịu cước chính và nhập khẩu. "
            "- CIF: Giá gồm cước tàu và bảo hiểm tới cảng đích nhưng chưa gồm phí nâng hạ tại cảng đích và thuế nhập khẩu. "
            "- DDP / Door-to-Door: Giá giao tận kho đã gồm vận chuyển và thông quan; cần hỏi rõ đơn vị vận chuyển, thời gian cam kết và trách nhiệm nếu tắc biên."
        ),
    },
    {
        "record_id": "KB-VN-010",
        "topic": "Checklist kiểm tra điều khoản rủi ro trong báo giá xưởng",
        "metric": "Các điều khoản cần làm rõ trước khi đặt cọc",
        "unit": "checklist",
        "period": "2025-2026",
        "region": "Việt Nam / Trung Quốc",
        "data_label": "assumption",
        "content_text": (
            "Trước khi chuyển tiền cọc cho nhà cung cấp, cần đối chiếu 6 điểm bắt buộc trên báo giá: "
            "(1) Thời hạn hiệu lực báo giá và điều kiện biến động nguyên liệu/tỷ giá, "
            "(2) Lead time sản xuất thực tế + ngày giao mốc phạt nếu trễ hẹn (ảnh hưởng trực tiếp lịch chạy chiến dịch sàn), "
            "(3) Tiêu chuẩn nghiệm thu chất lượng (AQL) và cơ chế đền bù/đổi trả nếu lô hàng lỗi vượt ngưỡng, "
            "(4) Quy cách đóng gói, mã vạch, tem nhãn phụ hợp chuẩn, "
            "(5) Đồng tiền thanh toán (VND, CNY, USD) và ai chịu phí chuyển tiền quốc tế, và "
            "(6) Xác minh thông tin pháp lý/tài khoản nhận tiền trùng khớp với đơn vị báo giá."
        ),
    },
    {
        "record_id": "KB-VN-011",
        "topic": "Quản trị rủi ro tỷ giá CNY/VND & biến động thông quan",
        "metric": "Kiểm soát sai lệch giá vốn nhập khẩu",
        "unit": "khung rủi ro",
        "period": "2025-2026",
        "region": "Việt Nam / Trung Quốc",
        "data_label": "assumption",
        "content_text": (
            "Với các shop nhập hàng theo đơn giá Nhân dân tệ (CNY), chỉ cần tỷ giá CNY/VND biến động 2-4% hoặc phát sinh phụ phí thông quan/tắc biên kéo dài 5-10 ngày là biên lợi nhuận ròng có thể bị xóa sạch nếu định giá bán quá sát. "
            "Khuyến nghị: luôn tính giá vốn quy đổi với biên đệm tỷ giá +2% đến +3%, theo dõi Lead time dự phòng cho hàng bán chạy, và đối chiếu tỷ giá thực tế tại ngày thanh toán từng đợt (cọc vs tất toán) trong sổ đối soát."
        ),
    },
    {
        "record_id": "KB-VN-012",
        "topic": "Kịch bản đàm phán 3 đòn bẩy với nhà cung cấp",
        "metric": "Đàm phán MOQ, tiến độ thanh toán và giữ đơn giá",
        "unit": "kịch bản",
        "period": "2025-2026",
        "region": "Việt Nam / Trung Quốc",
        "data_label": "assumption",
        "content_text": (
            "Thay vì chỉ ép giảm 3-5% đơn giá (thường khó được xưởng chấp nhận nếu đơn nhỏ), chủ shop nên đàm phán theo 3 đòn bẩy mang lại giá trị dòng tiền cao hơn: "
            "(1) Xin giảm MOQ lô test đầu tiên đổi lấy cam kết tái đặt hàng nếu tỷ lệ bán đạt KPI trong 14-21 ngày, "
            "(2) Xin giữ đơn giá bậc cao nhưng chia giao hàng 2-3 đợt theo tuần để giảm gánh nặng tồn kho và tiền cọc ngày 0, và "
            "(3) Xin chuyển 20-30% phần thanh toán cuối sang trả sau khi kiểm hàng đạt chuẩn tại kho (DPO) để giảm rủi ro hàng lỗi."
        ),
    },
    {
        "record_id": "KB-VN-013",
        "topic": "Bộ tiêu chí sàng lọc ngách & sản phẩm TMĐT bền vững",
        "metric": "Tiêu chuẩn biên gộp, kích thước và vòng đời sản phẩm",
        "unit": "khung sàng lọc",
        "period": "2025-2026",
        "region": "Việt Nam",
        "data_label": "assumption",
        "content_text": (
            "Một ngách/sản phẩm TMĐT dễ nhân rộng và an toàn dòng tiền thường đáp ứng các tiêu chí tham chiếu sau: "
            "(1) Giá bán lẻ đủ khoảng trống cho chi phí Ads và phí sàn (biên lợi nhuận gộp trước Ads & phí sàn mục tiêu thường từ 45-55% trở lên đối với hàng tiêu dùng/gia dụng/phụ kiện), "
            "(2) Trọng lượng nhẹ, khó vỡ để tối ưu cước vận chuyển và giảm tỷ lệ hư hỏng hoàn trả, "
            "(3) Tỷ lệ hoàn hủy thấp (ít phụ thuộc size số phức tạp nếu vốn mỏng), và "
            "(4) Có điểm khác biệt dễ thể hiện qua hình ảnh/video ngắn (Before-After, giải quyết nỗi đau rõ ràng) thay vì chỉ cạnh tranh phá giá."
        ),
    },
    {
        "record_id": "KB-VN-014",
        "topic": "Phân tích gian hàng đối thủ & cấu trúc phễu SKU",
        "metric": "Cách đọc chiến lược gian hàng TMĐT",
        "unit": "khung phân tích",
        "period": "2025-2026",
        "region": "Việt Nam",
        "data_label": "assumption",
        "content_text": (
            "Khi phân tích một gian hàng đối thủ trên Shopee hoặc TikTok Shop, cần tách rõ 3 nhóm SKU: "
            "(1) SKU mồi kéo traffic (giá cạnh tranh, biên mỏng hoặc hòa vốn để kéo lượt truy cập và đánh giá), "
            "(2) SKU chủ lực tạo lợi nhuận (biên cao, bán kèm qua combo/mua kèm deal sốc), và "
            "(3) SKU định vị thương hiệu. Đồng thời đọc kỹ nhóm đánh giá 1-3 sao của đối thủ để tìm ra lỗi sản phẩm, đóng gói hoặc kỳ vọng chưa được đáp ứng làm lợi thế cải tiến khi nhập hàng."
        ),
    },
    {
        "record_id": "KB-VN-015",
        "topic": "Khung nội dung Video ngắn & Livestream chuyển đổi cao",
        "metric": "Cấu trúc Hook - Proof - Offer - CTA",
        "unit": "khung nội dung",
        "period": "2025-2026",
        "region": "Việt Nam",
        "data_label": "assumption",
        "content_text": (
            "Để tối ưu chi phí quảng cáo và tăng tỷ lệ chuyển đổi trên TikTok Shop/Shopee Video/Livestream, kịch bản nội dung nên bám sát 4 nhịp: "
            "(1) Hook 3 giây đầu: nêu trực diện vấn đề hoặc kết quả bất ngờ bằng hình ảnh cận cảnh, "
            "(2) Proof (Bằng chứng): test độ bền, so sánh trực quan hoặc quay cận chất liệu thật để giảm nghi ngờ mua online, "
            "(3) Offer (Ưu đãi có lý do): thiết kế combo tăng giá trị đơn trung bình (AOV) giúp gánh phí ship/phí sàn tốt hơn bán lẻ 1 món, và "
            "(4) CTA rõ ràng gắn giỏ hàng + xử lý ngay 2-3 băn khoăn phổ biến nhất của khách."
        ),
    },
    {
        "record_id": "KB-VN-016",
        "topic": "Quy trình thử nghiệm sản phẩm mới ít rủi ro vốn",
        "metric": "3 bước Test nhỏ -> Đo True Margin -> Nhân quy mô MOQ",
        "unit": "quy trình",
        "period": "2025-2026",
        "region": "Việt Nam",
        "data_label": "assumption",
        "content_text": (
            "Không bao giờ dồn toàn bộ vốn lưu động vào lô MOQ lớn ngay từ lần đầu bán sản phẩm mới. Quy trình 3 bước an toàn gồm: "
            "Bước 1 (Test thị trường): nhập lô nhỏ hoặc đàm phán mẫu/MOQ tối thiểu để đo tỷ lệ click, tỷ lệ chuyển đổi và phản hồi khách thật; "
            "Bước 2 (Đo True Margin & Hoàn hủy): chạy tối thiểu 20-50 đơn đầu để tính ra chi phí Ads thực, phí sàn thực tế và tỷ lệ hoàn hàng; "
            "Bước 3 (Thẩm định MORPHOS & Nhân quy mô): chỉ khi True Margin dương bền vững và dòng tiền vượt kiểm thử mới ký đơn MOQ lớn hơn."
        ),
    },
]


def _get_existing_ids(conn: sqlite3.Connection, ids: List[str]) -> set[str]:
    if not ids:
        return set()
    placeholders = ",".join("?" for _ in ids)
    rows = conn.execute(
        f"SELECT record_id, embedding_model FROM market_chunks WHERE record_id IN ({placeholders})",
        ids,
    ).fetchall()
    return {row[0] for row in rows}


def get_knowledge_pack_status(
    db_manager,
    version_id: str = "v1.0-production",
) -> Dict[str, Any]:
    """Kiểm tra trạng thái đã nạp của bộ tri thức chuẩn trong DB."""
    target_ids = [rec["record_id"] for rec in KNOWLEDGE_PACK_RECORDS]
    placeholders = ",".join("?" for _ in target_ids)
    rows = db_manager.execute(
        f"""
        SELECT record_id, embedding_model
        FROM market_chunks
        WHERE record_id IN ({placeholders})
          AND version_id = ?
        """,
        (*target_ids, version_id),
    )

    seeded_ids = [r["record_id"] for r in rows]
    embedded_count = sum(1 for r in rows if r.get("embedding_model"))
    return {
        "pack_version": KNOWLEDGE_PACK_VERSION,
        "source_ref": KNOWLEDGE_SOURCE_REF,
        "total_records": len(KNOWLEDGE_PACK_RECORDS),
        "seeded_records": len(seeded_ids),
        "embedded_records": embedded_count,
        "is_fully_seeded": len(seeded_ids) >= len(KNOWLEDGE_PACK_RECORDS),
        "topics": [rec["topic"] for rec in KNOWLEDGE_PACK_RECORDS],
    }


def seed_knowledge_pack(
    db_manager,
    embedding_fn: Optional[Callable[[List[str]], List[List[float]]]] = None,
    version_id: str = "v1.0-production",
    refresh_embeddings: bool = False,
) -> Dict[str, Any]:
    """
    Nạp bộ tri thức TMĐT & Tài chính SME chuẩn hóa vào `market_chunks` (workspace_id='global', provenance='seed').
    Hàm có tính idempotent: không chèn trùng record_id đã tồn tại; tùy chọn cập nhật vector embedding còn thiếu.
    """
    now_iso = datetime.date.today().isoformat()
    target_ids = [rec["record_id"] for rec in KNOWLEDGE_PACK_RECORDS]
    placeholders = ",".join("?" for _ in target_ids)

    existing_rows = db_manager.execute(
        f"""
        SELECT record_id, embedding_model
        FROM market_chunks
        WHERE record_id IN ({placeholders})
          AND version_id = ?
        """,
        (*target_ids, version_id),
    )

    existing_map = {row["record_id"]: row.get("embedding_model") for row in existing_rows}
    to_insert = [rec for rec in KNOWLEDGE_PACK_RECORDS if rec["record_id"] not in existing_map]
    to_embed_existing = [
        rec
        for rec in KNOWLEDGE_PACK_RECORDS
        if rec["record_id"] in existing_map and (refresh_embeddings or not existing_map[rec["record_id"]])
    ]

    records_needing_vectors = to_insert + to_embed_existing
    vectors_by_id: Dict[str, Optional[List[float]]] = {}
    embedding_model_used: Optional[str] = None

    if embedding_fn and records_needing_vectors:
        try:
            texts = [f"{r['topic']}: {r['content_text']}" for r in records_needing_vectors]
            computed = embedding_fn(texts)
            if computed and len(computed) == len(records_needing_vectors):
                embedding_model_used = getattr(gateway, "embedding_model_id", "gemini-embedding-001")
                for rec, vec in zip(records_needing_vectors, computed):
                    vectors_by_id[rec["record_id"]] = vec
        except Exception as exc:
            logger.warning(f"Knowledge pack batch embedding skipped (fallback to BM25): {exc}")
            vectors_by_id = {}
            embedding_model_used = None

    inserted_count = 0
    embeddings_updated = 0

    with db_manager.transaction() as conn:
        for rec in to_insert:
            vec = vectors_by_id.get(rec["record_id"])
            vec_json = json.dumps(vec) if vec is not None else None
            emb_model = embedding_model_used if vec is not None else None
            conn.execute(
                """
                INSERT INTO market_chunks (
                    record_id, version_id, workspace_id, topic, metric, content_text,
                    unit, period, region, source_ref, source_url, source_date,
                    data_label, provenance, page_number, embedding_model, security_flags, embedding_json
                )
                VALUES (?, ?, 'global', ?, ?, ?, ?, ?, ?, ?, '', ?, ?, 'seed', 1, ?, NULL, ?)
                """,
                (
                    rec["record_id"],
                    version_id,
                    rec["topic"],
                    rec["metric"],
                    rec["content_text"],
                    rec["unit"],
                    rec["period"],
                    rec["region"],
                    KNOWLEDGE_SOURCE_REF,
                    now_iso,
                    rec["data_label"],
                    emb_model,
                    vec_json,
                ),
            )
            inserted_count += 1
            if vec is not None:
                embeddings_updated += 1

        for rec in to_embed_existing:
            vec = vectors_by_id.get(rec["record_id"])
            if vec is None or not embedding_model_used:
                continue
            conn.execute(
                """
                UPDATE market_chunks
                SET embedding_model = ?, embedding_json = ?
                WHERE record_id = ? AND version_id = ?
                """,
                (embedding_model_used, json.dumps(vec), rec["record_id"], version_id),
            )
            embeddings_updated += 1

    status = get_knowledge_pack_status(db_manager, version_id=version_id)
    return {
        **status,
        "inserted_count": inserted_count,
        "embeddings_updated": embeddings_updated,
        "embedding_model": embedding_model_used or "bm25-only",
    }


if __name__ == "__main__":
    from backend.database.db_manager import db
    from backend.main import get_embedding_fn

    res = seed_knowledge_pack(db_manager=db, embedding_fn=get_embedding_fn())
    print(json.dumps(res, ensure_ascii=False, indent=2))
