"""
Dịch vụ Biểu đồ & Dữ liệu Chuỗi thời gian Xác định (Deterministic Analytics Service)
Nguyên tắc bất biến:
- 100% dữ liệu biểu đồ do BACKEND trả về từ nguồn chính thức hoặc Động cơ MORPHOS.
- Tuyệt đối KHÔNG để mô hình LLM tự sinh điểm dữ liệu cho biểu đồ.
- Mỗi biểu đồ có tiêu đề, đơn vị trục, kỳ dữ liệu, nguồn trích dẫn, hướng dẫn đọc và bảng dữ liệu trợ năng (accessibility table).
"""

from typing import Dict, List, Any, Optional


def get_vietnam_ecommerce_growth_chart() -> Dict[str, Any]:
    """
    Biểu đồ chuỗi thời gian: Tăng trưởng Doanh thu TMĐT B2C Việt Nam (2021–2025).
    Dữ liệu chính thức từ Sách trắng TMĐT Việt Nam - Bộ Công Thương.
    """
    data_points = [
        {"x": "2021", "y": 13.7, "label": "2021: 13,7 tỷ USD (+16% YoY)"},
        {"x": "2022", "y": 16.4, "label": "2022: 16,4 tỷ USD (+20% YoY)"},
        {"x": "2023", "y": 20.5, "label": "2023: 20,5 tỷ USD (+25% YoY)"},
        {"x": "2024", "y": 25.0, "label": "2024: 25,0 tỷ USD (+22% YoY)"},
        {"x": "2025", "y": 31.4, "label": "2025: 31,4 tỷ USD (+25,5% YoY, chiếm ~11% bán lẻ)"},
    ]

    data_table = [
        {"Năm": "2021", "Doanh thu (Tỷ USD)": "13.7", "Tăng trưởng": "+16.0%", "Tỷ trọng bán lẻ": "~7.0%"},
        {"Năm": "2022", "Doanh thu (Tỷ USD)": "16.4", "Tăng trưởng": "+20.0%", "Tỷ trọng bán lẻ": "~7.5%"},
        {"Năm": "2023", "Doanh thu (Tỷ USD)": "20.5", "Tăng trưởng": "+25.0%", "Tỷ trọng bán lẻ": "~8.0%"},
        {"Năm": "2024", "Doanh thu (Tỷ USD)": "25.0", "Tăng trưởng": "+22.0%", "Tỷ trọng bán lẻ": "~9.0%"},
        {"Năm": "2025", "Doanh thu (Tỷ USD)": "31.4", "Tăng trưởng": "+25.5%", "Tỷ trọng bán lẻ": "~11.0%"},
    ]

    return {
        "chart_id": "chart_ecommerce_growth_vn",
        "title": "Tăng trưởng Quy mô Doanh thu Thương mại điện tử B2C Việt Nam (2021–2025)",
        "chart_type": "bar_and_line",
        "x_axis_label": "Giai đoạn (Năm)",
        "y_axis_label": "Quy mô Doanh thu",
        "unit": "Tỷ USD",
        "period": "2021–2025",
        "source_ref": "Bộ Công Thương (Cục TMĐT & KTS) / Sách trắng TMĐT Việt Nam",
        "source_url": "https://vnbusiness.vn/doanh-thu-thuong-mai-dien-tu-lan-dau-vuot-moc-31-ty-usd.html",
        "how_to_read": (
            "Biểu đồ thể hiện quy mô thị trường TMĐT Việt Nam tăng trưởng liên tục trên 20%/năm, "
            "vượt mốc 31 tỷ USD năm 2025. Đây là nền tảng nhu cầu vĩ mô hỗ trợ cho các ngách phụ trợ đóng gói (hộp carton, bao bì)."
        ),
        "data_points": data_points,
        "data_table": data_table,
    }


def generate_morphos_cashflow_chart(timeline: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Sinh biểu đồ đường Dòng tiền số dư theo ngày từ kết quả tính toán của MORPHOS.
    """
    if not timeline:
        return {}

    data_points = []
    data_table = []

    for item in timeline:
        d = item.get("day", 0) if isinstance(item, dict) else item.day
        closing = item.get("closing_balance_vnd", 0) if isinstance(item, dict) else item.closing_balance_vnd
        outflow = item.get("total_outflow_vnd", 0) if isinstance(item, dict) else item.total_outflow_vnd
        inflow = item.get("total_inflow_vnd", 0) if isinstance(item, dict) else item.total_inflow_vnd
        is_neg = item.get("is_negative", False) if isinstance(item, dict) else item.is_negative

        data_points.append({
            "x": f"Ngày {d}",
            "y": closing,
            "outflow": outflow,
            "inflow": inflow,
            "is_negative": is_neg,
            "label": f"Ngày {d}: Số dư cuối {closing:,} VND (Chi: {outflow:,} VND, Thu: {inflow:,} VND)",
        })

        data_table.append({
            "Mốc thời gian": f"Ngày {d}",
            "Tổng Chi (VND)": f"{outflow:,}",
            "Tổng Thu (VND)": f"{inflow:,}",
            "Số dư Cuối (VND)": f"{closing:,}",
            "Cảnh báo": "ÂM TIỀN / THÂM HỤT" if is_neg else "An toàn",
        })

    return {
        "chart_id": "chart_morphos_cashflow_timeline",
        "title": "Biểu đồ Diễn biến Số dư Tiền mặt theo Ngày (Quy tắc Chi trước - Thu sau)",
        "chart_type": "line",
        "x_axis_label": "Mốc thời gian (Ngày)",
        "y_axis_label": "Số dư tiền mặt",
        "unit": "VND nguyên đồng",
        "period": "Chu kỳ phân tích phương án nhập hàng",
        "source_ref": "Động cơ Tài chính Xác định MORPHOS (Chức năng B)",
        "source_url": "local://morphos/cashflow-timeline",
        "how_to_read": (
            "Đường biểu diễn thể hiện số dư tiền mặt sau khi khấu trừ các khoản chi trước rồi mới cộng các khoản thu trong cùng một ngày. "
            "Nếu đường rơi xuống dưới 0 hoặc dưới mức dự trữ tối thiểu tại bất kỳ điểm nào, phương án bị REJECTED vì thâm hụt tiền mặt tức thời."
        ),
        "data_points": data_points,
        "data_table": data_table,
    }


def get_available_charts() -> List[Dict[str, Any]]:
    """Danh sách các biểu đồ xác định có sẵn trong hệ thống."""
    return [
        get_vietnam_ecommerce_growth_chart(),
    ]
