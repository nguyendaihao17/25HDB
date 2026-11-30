# Kịch bản lời thoại quay video VietBiz Genesis (10–15 phút)

**Thời lượng mục tiêu:** 12–14 phút, đọc tự nhiên khoảng 115–125 từ/phút và thao tác đúng các nhịp gợi ý.  
**Hình thức:** quay màn hình, người dẫn đọc lời thoại dưới đây xuyên suốt. Phần trong `[ngoặc vuông]` là chỉ dẫn quay, không đọc thành tiếng.  
**Thông điệp:** AI hỗ trợ đọc và giải thích; hệ thống xác định tính toán; người kinh doanh xác minh dữ liệu và quyết định.

## Chuẩn bị trước khi quay

1. Khởi động ứng dụng theo README, vào workspace demo và kiểm tra trước các màn hình Thị trường, Báo giá, Dòng tiền, Theo dõi, Radar Sinh tồn và Bộ kiểm chứng. Nếu muốn trình diễn Gemini live, xác minh kết nối trước khi quay; nếu chưa kết nối, không dựng phản hồi giả.
2. Dùng workspace demo riêng. Các thao tác xác nhận báo giá, lưu bối cảnh tài chính, nhập dữ liệu quan sát và ghi sự kiện thực tế sẽ lưu dữ liệu. Không thực hiện chúng trong workspace sản xuất khi quay.
3. Tốt nhất dùng CSV thị trường đã được phép chia sẻ và ẩn danh, có tối thiểu các cột `period, metric, value`; nên có thêm `platform, category, product_name, source_ref, source_url, data_label`. Gắn nhãn `actual` chỉ cho số liệu đo thực tế. Nếu chưa có dữ liệu phù hợp, dùng nút nạp quan sát mẫu và nói rõ đó là dữ liệu mẫu.
4. Chuẩn bị báo giá đã loại thông tin liên hệ, hoặc dùng ví dụ carton mô phỏng dưới đây: 1.000 hộp, 65.000 VND/hộp, giá trả ngay 60.000.000 VND, thanh toán 35.000.000 ngày 0 và 30.000.000 ngày 14. Nhớ nêu rõ chênh lệch giữa tổng theo đơn giá (65 triệu), lịch trả (65 triệu) và giá trả ngay (60 triệu) cần được xác minh với nhà cung cấp.
5. Để tái hiện phép tính MORPHOS trong lời thoại, lưu bối cảnh demo: vốn đầu kỳ 40.000.000 VND, mức dự trữ 5.000.000 VND, khoản thu 35.000.000 VND vào ngày 10. Báo giá phải được xác nhận để tạo snapshot và dùng cho bước thẩm định. Nếu số liệu thực tế khác, thay lời thoại và con số trên màn hình theo dữ liệu đã kiểm tra.
6. Chuẩn bị quyết định demo trước nếu muốn có dữ liệu trong Theo dõi. Tránh tạo quyết định hay sự kiện giả trong workspace thật. Đóng thông báo và cửa sổ không liên quan; không để lộ token, API key, email, số điện thoại hoặc thông tin khách hàng.

## Lời thoại đọc xuyên suốt

### Mở đầu · 00:00–01:10

[Mở màn hình Tổng quan. Di chuyển chậm qua điều hướng; không cần đọc từng mục trên menu.]

“Xin chào, trong video này tôi sẽ đi qua một tình huống rất quen thuộc với người bán hàng thương mại điện tử: trước khi nhập thêm một lô hàng, làm sao biết cơ hội đó có đáng theo đuổi, báo giá có hợp lý, và dòng tiền có đủ để đi hết các mốc thanh toán hay không?

Tôi sẽ dùng một ví dụ đơn giản là một shop đang cân nhắc nhập một nghìn hộp carton. Chúng ta sẽ bắt đầu từ dữ liệu thị trường, đi qua báo giá của nhà cung cấp, kiểm tra dòng tiền bằng MORPHOS, rồi xem cách theo dõi kế hoạch so với thực tế. Sau đó tôi sẽ lướt qua Radar Sinh tồn và bộ kiểm chứng các tình huống dòng tiền.

Trong video này, một số con số là dữ liệu mô phỏng để minh họa thao tác. Nếu bạn thấy nhãn dữ liệu mẫu hoặc synthetic, đó là dữ liệu thử nghiệm, không phải số liệu của một doanh nghiệp đang kinh doanh. Khi dùng dữ liệu thật, mình cần biết dữ liệu đến từ đâu, thuộc kỳ nào và đã được phép sử dụng hay chưa.”

### Bước một: nhìn dữ liệu thị trường · 01:10–03:10

[Chọn Thị trường. Nếu chưa có dữ liệu, nạp bộ mẫu hoặc tải CSV đã chuẩn bị. Hiển thị nhãn dữ liệu và nguồn; mở dashboard và thử một truy vấn.]

“Tôi bắt đầu ở mục Thị trường và ngách. Đây là nơi tập hợp các quan sát về ngành hàng, sản phẩm và kênh bán để mình có căn cứ trước khi đi hỏi nhà cung cấp.

Nếu đã có dữ liệu do doanh nghiệp thu thập, có thể tải lên tệp CSV hoặc Excel. Trong lúc chuẩn bị dữ liệu, hãy giữ lại những trường có ích cho việc phân tích như kỳ ghi nhận, chỉ số, giá trị, nền tảng, ngành hàng và nguồn. Những thông tin nhận dạng shop hoặc khách hàng không cần thiết thì nên loại bỏ trước khi chia sẻ.

[Nếu dùng dữ liệu mẫu, chỉ vào nhãn và nói câu này; nếu dùng dữ liệu thật, thay bằng nguồn/kỳ thực tế.] “Ở đây tôi đang dùng dữ liệu mẫu để minh họa cách thao tác. Vì vậy mình không xem các con số này như số liệu thị trường live.”

Trên dashboard, tôi có thể lọc và quan sát dữ liệu theo những trường hiện có. Tôi cũng có thể đặt câu hỏi để tìm thông tin liên quan trong tài liệu đã nạp. Ví dụ, tôi thử hỏi: ‘Trong dữ liệu hiện có, đâu là những tín hiệu cần xem xét trước khi chọn một sản phẩm để nhập?’

[Chạy truy vấn, đợi kết quả. Đọc một điểm kết quả thực sự hiển thị; không tự thêm con số hoặc nguồn.] “Kết quả này là một điểm bắt đầu để mình kiểm tra. Tôi sẽ nhìn phần nguồn và nhãn dữ liệu trước khi sử dụng. Nếu câu hỏi vượt ra ngoài tài liệu đã nạp, hoặc dữ liệu chưa đủ, mình cần bổ sung thông tin thay vì coi phần giải thích là sự thật đã được xác nhận. Mục tiêu của bước này là có căn cứ rõ ràng để chuyển sang kiểm tra báo giá.”

### Bước hai: đọc và xác nhận báo giá · 03:10–05:35

[Vào Báo giá, chọn phân tích. Dán báo giá mẫu đã ẩn danh hoặc nạp tệp hợp lệ. Chạy trích xuất; lần lượt chỉ SKU, số lượng, đơn giá, lịch trả và phần kiểm tra.] 

“Sau khi có sản phẩm cần xem xét, tôi chuyển sang mục Báo giá. Ở đây mình có thể đưa nội dung báo giá vào để hệ thống hỗ trợ trích xuất các trường như tên hàng, mã SKU, số lượng, đơn giá, phí và lịch thanh toán.

Ví dụ đang hiển thị là một nghìn hộp carton, đơn giá sáu mươi lăm nghìn đồng một hộp. Nhà cung cấp cũng ghi giá trả ngay là sáu mươi triệu đồng và lịch thanh toán gồm ba mươi lăm triệu khi đặt hàng, ba mươi triệu vào ngày thứ mười bốn.

[Dừng ở kiểm tra số học, chỉ vào tổng và lịch.] Trước khi xác nhận, tôi đối chiếu lại với nội dung gốc. Một nghìn nhân sáu mươi lăm nghìn là sáu mươi lăm triệu đồng. Hai đợt thanh toán cộng lại cũng là sáu mươi lăm triệu. Trong khi đó giá trả ngay được ghi là sáu mươi triệu. Đây là một điểm không thống nhất cần hỏi lại nhà cung cấp. Mình không nên tự đoán mức giá nào đúng chỉ để tiếp tục mô phỏng.

Điểm quan trọng là phần trích xuất chỉ giúp đọc nhanh chứng từ. Người dùng vẫn phải kiểm tra số liệu, đơn vị, tiền tệ, điều khoản và ngày hiệu lực. Khi đã rà soát xong trong workspace demo, tôi xác nhận báo giá. Hệ thống lưu lại một snapshot để bước phân tích tiếp theo sử dụng đúng phiên bản đã kiểm tra.

[Xác nhận snapshot trong workspace demo. Nếu không muốn ghi dữ liệu, dùng báo giá đã xác nhận có sẵn và chỉ trình chiếu.] Nếu có từ hai báo giá đã xác nhận trở lên, ta có thể mở phần so sánh nhà cung cấp để đặt các phương án cạnh nhau. Trong ví dụ này tôi chỉ dùng một báo giá, nên tôi sẽ không đưa ra kết luận so sánh khi chưa có phương án thứ hai.”

### Bước ba: thẩm định dòng tiền với MORPHOS · 05:35–08:35

[Chuyển sang Dòng tiền/MORPHOS, chọn báo giá đã xác nhận. Mở bối cảnh tài chính nếu cần để xác nhận dữ liệu demo, sau đó chạy mô phỏng. Chờ kết quả và chỉ vào trạng thái cùng timeline.] 

“Bây giờ tôi chuyển sang MORPHOS để xem lịch thu và chi ảnh hưởng đến số dư như thế nào. Cùng một báo giá nhưng thời điểm phải trả tiền và thời điểm tiền bán hàng về có thể làm kết quả thay đổi đáng kể.

Trong kịch bản minh họa này, vốn đầu kỳ là bốn mươi triệu đồng. Shop cần thanh toán ba mươi lăm triệu vào ngày đặt hàng, dự kiến thu ba mươi lăm triệu từ một đơn hàng cũ vào ngày thứ mười, rồi thanh toán ba mươi triệu còn lại vào ngày thứ mười bốn. Đây đều là giả định của ví dụ; khi dùng thật, tôi sẽ thay chúng bằng lịch tiền đã kiểm chứng.

[Trỏ theo timeline: ngày 0, ngày 10, ngày 14.] Sau khoản thanh toán đầu tiên, số dư còn khoảng năm triệu. Khi khoản thu ba mươi lăm triệu về vào ngày thứ mười, số dư tăng lên. Đến ngày thứ mười bốn, sau khoản thanh toán cuối cùng, phép tính cho số dư khoảng mười triệu đồng. Với các giả định hiện tại, kết quả cho thấy phương án có thể đi qua lịch thanh toán mà không âm tiền.

Tuy nhiên, kết quả đó chưa bao gồm những chi phí khác nếu mình chưa khai báo, chẳng hạn tiền vận hành, chi phí quảng cáo, phí sàn hoặc khoản hoàn hàng. Vì vậy đây không phải lời khuyên rằng chắc chắn nên nhập. Đây là cách kiểm tra một phương án dưới những giả định đã nhập.

[Mở một đòn bẩy phản thực hoặc đổi ngày thu trong bản chạy thử.] Bây giờ tôi thử thay đổi ngày nhận tiền. Nếu tiền về trễ, dù tổng thu không đổi, số dư tại ngày cần thanh toán vẫn có thể khác. Việc thử các tình huống như vậy giúp mình đặt câu hỏi cụ thể hơn với đối tác: có thể lùi ngày thanh toán, chia nhỏ đợt trả, hay xác nhận chắc hơn ngày tiền về hay không? Cuối cùng, người kinh doanh sẽ kiểm tra câu trả lời với chứng từ và quyết định phương án phù hợp.”

### Bước bốn: theo dõi kế hoạch và thực tế · 08:35–10:00

[Mở Theo dõi thực tế. Nếu có quyết định demo, mở phần sự kiện và biểu đồ kế hoạch/thực tế. Chỉ thêm sự kiện nếu đang ở workspace demo.] 

“Sau khi đã có một quyết định, công việc vẫn chưa dừng ở mô phỏng. Trong quá trình đặt hàng, mình có thể ghi nhận các mốc thực tế như ngày thanh toán, ngày nhận hàng, tiền thu về hoặc chi phí phát sinh.

Ở màn hình Theo dõi, các sự kiện thực tế được đặt cạnh kế hoạch để nhìn ra chênh lệch. Nếu kế hoạch là thanh toán vào ngày thứ nhất nhưng thực tế sang ngày thứ hai, mình muốn nhìn thấy sự lệch một ngày đó. Tương tự, nếu khoản thu dự kiến là một mức nhưng số tiền thực nhận khác, việc ghi nhận giúp đội ngũ có dữ kiện để cập nhật quyết định sau này.

[Nếu nhập minh họa, nhấn mạnh đây là dữ liệu thử nghiệm và chỉ lưu trong workspace demo.] Ở đây tôi có thể nhập một sự kiện mô phỏng để minh họa thao tác. Còn khi vận hành thật, thông tin phải lấy từ chứng từ hoặc sổ sách thực tế. Nếu chưa có hồ sơ quyết định hay sự kiện nào được lưu, màn hình có thể chưa có dữ liệu để đối chiếu; khi đó mình chỉ nên giới thiệu đây là bước tiếp theo của quy trình.”

### Radar Sinh tồn và bộ kiểm chứng · 10:00–12:15

[Mở Radar Sinh tồn. Chạy kịch bản mẫu tích hợp sẵn, nếu cần; đọc nhãn dữ liệu tổng hợp. Cho thấy runway và ma trận cú sốc. Sau đó chuyển sang Bộ kiểm chứng và bấm chạy 20 tình huống.] 

“Ngoài việc thẩm định riêng một đơn hàng, VietBiz Genesis còn có Radar Sinh tồn để nhìn dòng tiền ở phạm vi rộng hơn của doanh nghiệp. Phần này có thể tính đến tiền đầu kỳ, các khoản thu, chi phí định kỳ và lịch thanh toán nhà cung cấp.

Nếu tôi chọn nút chạy kịch bản mẫu trên màn hình, xin lưu ý đây là dữ liệu tổng hợp được dựng sẵn để minh họa. Nó không lấy số dư thật của một shop. Khi dùng trong công việc, cần nhập khoản thu và khoản chi phù hợp với thực tế; thiếu một đầu vào quan trọng thì nên bổ sung dữ liệu trước khi dựa vào kết quả. Sau khi chạy, tôi có thể nhìn thời điểm số dư giảm, xem ma trận cú sốc hoặc thử các đòn bẩy dòng tiền.

[Chuyển sang Bộ kiểm chứng 20 tình huống. Bấm chạy.] Cuối cùng, tôi mở bộ kiểm chứng gồm hai mươi tình huống đối chứng. Bộ này chạy qua các trường hợp dòng tiền đã định nghĩa, ví dụ khoản chi và khoản thu rơi vào cùng một ngày nhưng thứ tự xử lý có ý nghĩa. Tôi có thể quan sát số tình huống đã chạy và kết quả đạt hoặc chưa đạt.

Đây là cách kiểm tra hành vi của bộ máy trên những tình huống mẫu, chứ không phải chứng nhận độc lập và cũng không xác nhận rằng dữ liệu đầu vào của doanh nghiệp luôn đúng. Tính hữu ích trong thực tế vẫn phụ thuộc vào việc mình nhập đủ, đúng và cập nhật thông tin.”

### Kết thúc · 12:15–13:00

[Trở lại Tổng quan hoặc giữ màn hình MORPHOS có timeline.] 

“Qua một tình huống nhập hàng, chúng ta vừa đi từ dữ liệu thị trường sang báo giá, xác nhận điều khoản, thẩm định các mốc dòng tiền và theo dõi kết quả thực tế. Nếu cần, mình có thể mở rộng sang Radar Sinh tồn để xem sức chịu đựng dòng tiền của cả doanh nghiệp.

Nguyên tắc của VietBiz Genesis là AI hỗ trợ đọc và giải thích, phép tính tài chính được hệ thống thực hiện theo dữ liệu đã nhập, còn doanh nghiệp xác minh nguồn và đưa ra quyết định cuối cùng. Cảm ơn bạn đã theo dõi.”

## Điều chỉnh khi dùng dữ liệu thật

- Thay câu giới thiệu dữ liệu mẫu bằng nguồn dữ liệu, phạm vi thời gian và nền tảng cụ thể đang trình chiếu. Chỉ gọi dữ liệu là “thực tế” nếu đã xác minh; không gọi là “live” nếu không có tích hợp dữ liệu trực tiếp đang hoạt động.
- Với báo giá thật, che tên liên hệ, số điện thoại, email và thông tin nhận dạng không cần thiết. Chỉ xác nhận snapshot sau khi đã đối chiếu tài liệu gốc.
- Thay số vốn, ngày/số tiền thu, lịch chi và mức dự trữ bằng dữ liệu sổ sách hoặc đơn hàng đã kiểm tra. Sửa lời thoại theo kết quả đang hiển thị; không đọc con số của ví dụ nếu phép tính trên màn hình khác.
- Nếu Gemini chưa kết nối, bỏ thao tác cần AI live và dùng lời dẫn về phân tích dựa trên dữ liệu đã nạp. Đừng đọc lời thoại như thể AI vừa trả kết quả khi màn hình không có kết quả đó.
- Nếu không có quyết định demo đã lưu, bỏ thao tác nhập sự kiện ở Theo dõi; giải thích ngắn rằng dữ liệu thực tế sẽ xuất hiện sau khi có hồ sơ quyết định.

## Nhịp quay và hậu kỳ

- Phần lời thoại được viết để đọc liên tục; các chỉ dẫn trong ngoặc vuông là nhịp thao tác. Tạm dừng một nhịp khi hệ thống đang tải, nhưng có thể cắt khoảng chờ khi dựng video.
- Khi dùng dữ liệu mẫu hoặc synthetic, thêm caption **“Dữ liệu mô phỏng — không phải số liệu doanh nghiệp thực”**.
- Khi dùng dữ liệu thật, thêm nguồn và kỳ dữ liệu trên caption nếu được phép công bố.
- Không hiện terminal, biến môi trường, token, API key, log có dữ liệu cá nhân hoặc thông tin khách hàng/nhà cung cấp chưa được phép chia sẻ.
