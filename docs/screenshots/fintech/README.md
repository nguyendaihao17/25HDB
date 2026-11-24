# Rà soát giao diện FinTech

Bốn bước được kiểm tra ở 1440, 1024 và 390 px trong hai chế độ màu. Ảnh dùng cùng một báo giá thử, được gửi qua API cục bộ và tính bằng MORPHOS. Thư mục `before` và `after` lưu ảnh đầy đủ. Ảnh `design-*` ghi lại thư viện thành phần ở `/design`.

| Màn hình | Điểm đã rà soát và chỉnh |
| --- | --- |
| Đối chiếu báo giá | Phân biệt rõ tiêu đề, nhóm trường và nhãn. Chuyển mã điều khoản vào “Xem căn cứ” để tránh ép nội dung trên điện thoại. |
| Thẩm định dòng tiền | Tách đơn vị VND khỏi số KPI, dùng nét ngưỡng có nhãn, chú thích điểm thấp nhất và thang màu số dư cuối kỳ. Kiểm tra chọn ô kịch bản bằng dữ liệu từ API. |
| Thị trường và ngách | Bỏ hình trang trí, giảm sắc độ banner và giữ ô tìm kiếm dễ thấy. Kiểm tra gửi biểu mẫu ngách với dữ liệu chưa đủ. |
| Bộ kiểm chứng | Giữ bộ lọc và danh sách mở rộng. Làm rõ số ca và trạng thái từng ca. |
| Hệ thiết kế | Kiểm tra tooltip của nút bị khóa bằng bàn phím và ngưỡng tương phản chữ 4,5:1 cho nút chính và nhãn trạng thái mẫu. |

Kiểm tra tự động trên ảnh chụp xác nhận ít nhất ba cỡ chữ, chữ hiển thị từ 12 px, font tiếng Việt được tải, không có câu tiếng Việt dùng mono trong nội dung chính, không cuộn ngang toàn trang và không có lỗi JavaScript. Bảng thử tải cũng được kiểm tra riêng về cuộn ngang. Các kiểm tra này chưa thay thế đánh giá WCAG đầy đủ. Điểm có thể cải thiện tiếp là tóm tắt những diễn giải dài do máy chủ trả về và rà thêm giao diện với dữ liệu thật có tên sản phẩm dài, nhiều đợt thu chi.
