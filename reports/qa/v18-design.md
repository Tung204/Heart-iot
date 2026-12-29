# Giao diện gia đình v18 — bản xem trước, 27/12/2026

> Đã được thay bằng [giao diện v19](v19-giao-dien.md) ngày 28/12/2026. Lệnh `dev:design` và thư mục `frontend/src/design` không còn; phần dưới giữ làm lịch sử.

[So sánh v17 và v18 ngoại tuyến](evidence/v18-design/index.html) · [Hành vi và quyền](../../docs/06-trai-nghiem-va-man-hinh.md) · [Căn cứ thiết kế v17](v17-design.md)

Chạy `pnpm --filter @heart-iot/web dev:design` và mở `http://localhost:5187/` (v18) hoặc `http://localhost:5187/?design=v17`. Cờ chỉ đọc khi nạp trang. Cần API thử cổng 3000 cho phép origin trên, với DB riêng có seed tổng hợp. **Preview tương tác vẫn có thể ghi dữ liệu**; dùng bộ ảnh nếu chỉ cần duyệt. Không thay giao diện mặc định, quyền phía máy chủ, API, cấu hình Studio hay mẫu in.

V18 kế thừa nền v17, có bảng màu và khung, Hôm nay và Trợ lý. Dùng skill frontend-design, kiểm khung hẹp tham chiếu [W3C — Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html). Không phải tuyên bố đạt WCAG.

## Nhật ký lựa chọn thiết kế

Các phương án dưới đây là lựa chọn cho bản xem trước, không phải yêu cầu mới của sản phẩm hay kết quả nghiên cứu người dùng.

| Đã chọn trong v18 | Phương án khác đã cân nhắc | Lý do |
|---|---|---|
| Tập trung vào tình trạng người thân và việc cần làm | Bảng quản trị nhiều KPI | Người xem cần biết có việc gì cần xử lý trước khi đọc số. |
| Xanh ngọc, nền kem và xanh rất nhạt | Xanh dương y tế v17, xanh thông v13 | Giảm cảm giác phần mềm quản trị, dành đỏ cho cảnh báo. |
| Đường nhịp tim và trị số xanh dương | Xanh ngọc như nút bấm | Tách dữ liệu khỏi thao tác bằng cả màu sắc lẫn hình dạng. |
| Thanh bên trắng, mục đang mở nền xanh đặc | Thanh bên navy v17 | Nhấn vào vị trí hiện tại thay vì cả cột điều hướng. |
| Trái tim ôm hình người | Đường nhịp tim trong ô vuông | Gợi chăm sóc, không chỉ đo nhịp tim. |
| SVG gia đình, đi bộ và trợ lý | Ảnh người thật hoặc chỉ biểu đồ | Cùng phong cách, không dùng ảnh bệnh nhân. |
| Be Vietnam Pro có sẵn, hỗ trợ chữ lớn | Thêm font trang trí hay CDN | Duy trì dấu tiếng Việt và không thêm tải ngoài. |
| Cảnh báo cần hỗ trợ nền đỏ trước biểu đồ | Dải pastel hoặc thẻ ngang với các số đo | Tách rõ việc chưa ai nhận khỏi các chỉ số thường ngày. |
| Tiêu đề dẫn đến đúng ca; nút riêng mở danh sách | Luôn đi qua danh sách | Bớt một lần chọn khi có nhiều ca mở. |
| Nhịp tim chiếm phần lớn, thẻ lẻ giãn theo hàng | Các ô bằng nhau cố định | Có chỗ đọc biểu đồ và tránh ô trống khi thiếu dữ liệu. |
| Số bước và tranh đi bộ có giới hạn chiều rộng | Vòng tiến độ hay tranh co theo chiều cao | Không đặt mục tiêu giả; chữ lớn không lấn vào nhân vật. |
| Ưu tiên chiều rộng của số bước; nút đánh dấu xuống dưới ở khung hẹp | Giới hạn số trong nửa thẻ, nút luôn bên cạnh | Ảnh 1024 px chữ lớn cho thấy chữ số cuối xuống dòng và tên việc bị bó hẹp. |
| Thiết bị trên điện thoại: hai cột, chuyển một cột khi bật chữ lớn | Giữ một kiểu cho mọi cỡ chữ | Dễ đối chiếu nhãn và giá trị mà không ép chữ quá hẹp. |
| Đếm riêng đã làm, bỏ qua, chưa đánh dấu | Một thanh phần trăm | Bỏ qua không phải đã làm. |
| Linh vật nhỏ và ba gợi ý điền nhanh | Chỉ có ô trống | Cho thấy cách bắt đầu đặt lịch. |
| Gợi ý điền đầu câu và đặt con trỏ vào ô | Tự chọn giờ hoặc gửi ngay | Người dùng tự quyết định nội dung và khi nào gửi. |
| Khóa gợi ý khi đang gõ | Ẩn ngay khi gõ ký tự đầu hoặc thay nội dung | Không làm ô nhập nhảy lên, không ghi đè câu đang soạn. |
| Tách đặt nhắc và hỏi dữ liệu | Một ô tự suy đoán ý định | Phân biệt thao tác có thể ghi lịch với truy vấn chỉ đọc. |
| Lối tắt theo quyền, mở lịch từ trợ lý | Hiện mọi lối tắt rồi báo thiếu quyền | Không mời người thân làm việc chỉ chủ hồ sơ được phép. |
| Năm mục dưới trên điện thoại, Trợ lý ở thanh trên | Sáu mục dưới | Giữ khoảng chạm và chỗ cho nhãn khi phóng chữ. |
| Hai bản duyệt mở riêng | Thay giao diện mặc định ngay | Duyệt và đối chiếu trước khi quyết định áp dụng. |
| Bộ ảnh ghép theo từng màn, chọn máy tính hoặc điện thoại | Hai trang ảnh riêng theo phiên bản | Đối chiếu cùng kích thước và đọc được ngoại tuyến. |

## Phạm vi kiểm chứng

Các lượt kiểm dưới đây theo thời điểm, không phải một commit đóng băng. Sau lượt 72 test, có thay đổi đồng thời trong phần lịch và trợ lý của workspace. Đã kiểm lại typecheck và ba file family, AssistantConversation, AutomationConversation ở mode design: **32/32** (gồm 7 test riêng). Không cộng dồn. Tài liệu HTML đã sinh và đối chiếu nguồn: 447 liên kết, 322 ID, 23 mục.

- Web không có script lint. Typecheck đạt. 7 test riêng ép bật v18: ca ưu tiên, ba trạng thái lần nhắc, quyền lối tắt và điền nhanh cho cả luồng tạo ngay lẫn tạo nháp. 6 file kiểm thử LandingPage, router, TodayPage, AssistantPage, AssistantConversation, AutomationConversation: **72/72** ở mỗi mode mặc định và design, chạy tuần tự, không cộng hai lần. Build đạt; kiểm tên tài nguyên và chuỗi nhận diện trong dist không thấy CSS/ảnh preview, data-design hay các lớp mới của v18.
- Chromium trên Vite DEV với API cục bộ, PGlite dữ liệu tổng hợp. Cùng [26 trạng thái khách, chủ hồ sơ, quản trị như v17](v17-design.md), mỗi trạng thái 1366/390/320 px chữ thường, 360/1024 px chữ lớn: **130/130** có một H1, không tràn ngang trang, không bẻ nhãn giờ trên trục ngày. Qua xem ảnh phát hiện số bước bị xuống dòng ở 1024 px dù trang không tràn. Sau sửa CSS, kiểm riêng Hôm nay ở 5 cỡ trên và 720/1100/1200 px, **8/8** không bẻ số bước của seed. Không cộng các lần kiểm lại vào ma trận.
- Kiểm mở chi tiết từ tiêu đề cảnh báo, dùng Đi bộ giữ vị trí ô nhập, focus đúng và không POST trợ lý; v17 không có hàng gợi ý này. Kiểm menu tài khoản, chữ lớn, Escape, điều hướng tới Cảnh báo rồi Hỏi dữ liệu. Không gọi điện, gửi yêu cầu AI hoặc xử lý sự cố thật.
- Bộ ảnh là phần nhìn đầu trang: 11 màn × 2 kích thước (1366×900, 390×844), dùng lại 22 ảnh v17 và thêm 22 ảnh v18. Ảnh hai phiên bản được chụp khác thời điểm. Kiểm tải đủ 44 ảnh và đổi chế độ xem ở 1366/390/320 px.
- Lượt này chưa kiểm Firefox/WebKit; xem lượt hoàn thiện bên dưới. Chưa kiểm mọi tổ hợp quyền, dữ liệu, bản in, chi tiết Studio, thiết bị thật, trình đọc màn hình hay thử với gia đình. Chưa được duyệt phát hành.

## Lượt hoàn thiện sau khi chọn v18 (27/12/2026, tối)

Người dùng đã chọn hoàn thiện v18 và cho phép trợ lý từ chối đặt lịch đổi liều thuốc. **Chưa duyệt thay giao diện mặc định.**

### Lỗi đã sửa

Trừ mục dấu "·", các sửa đổi này có tác dụng ở cả giao diện mặc định, không riêng v18.

| Lỗi thấy khi xem ảnh | Đã sửa |
|---|---|
| Biểu đồ Lịch sử đo trên điện thoại chỉ hiện nửa đầu, giờ mới nhất nằm ngoài khung | Vẽ vừa bề rộng khung, thấy đủ khoảng thời gian và trục số; bỏ cuộn ngang |
| Biểu đồ 7 ngày ở 360 px chữ lớn mất hai ngày mới nhất | 7 ngày luôn đủ; 14/30 ngày mở sẵn ở ngày mới nhất |
| Số viết lẫn hai kiểu: "1680 bước", "66.7 bpm" | Viết kiểu Việt Nam: 1.680 và 66,7 |
| Trợ lý đề xuất lịch nhưng người dùng phải tự gõ câu đồng ý | Nút "Tạo lịch này", đi cùng đường kiểm tra, chống trùng và gỡ lịch |
| Múi giờ hiện mã "Asia/Ho_Chi_Minh" | "giờ Việt Nam"; vùng khác giữ tên chuẩn |
| Trang lời mời thiếu biểu tượng | Dùng chung thành phần thương hiệu |
| Dấu "·" đứng một mình ở đầu dòng trong Chia sẻ (v18) | Đi liền chữ trước nó |

### Trợ lý từ chối đổi liều thuốc

Máy chủ chặn trước khi gọi AI, và kiểm lại lịch AI trả về. Câu nhắc hỏi bác sĩ hoặc dược sĩ về liều vẫn đặt được. Người dùng vẫn tự tạo lịch bằng biểu mẫu. Chưa chặn yêu cầu ngưng thuốc. Bộ lọc dựa trên mẫu câu nên có thể sót cách nói lạ.

Điểm 97,4% trong [báo cáo đánh giá trợ lý](v17-danh-gia-tro-ly-tao-lich.md) đo **trước** khi có bộ lọc này. Áp bộ lọc lên 227 lượt trả lời đã lưu thì không lượt nào bị chặn nhầm, nhưng chưa đo lại với AI.

### Kết quả kiểm

- API **543/543**, web **457/457**, nhóm test liên quan ở mode design **92/92**, E2E **81/81** trên Chromium, Firefox và WebKit. Typecheck, build và đối chiếu OpenAPI đạt. E2E chạy giao diện mặc định, không chạy v18.
- Đi qua 30 màn v18 bằng Chromium ở 1366, 390, 320 px và 360, 1024 px chữ lớn (150 lượt): không tràn trang, đúng một H1, không có lỗi tương phản hay nút thấp dưới 44 px trong phạm vi đo. Hai bảng dữ liệu còn cuộn trong khung ở 1024 px chữ lớn. Phép đo bỏ qua chữ trên nền ảnh.
- Firefox (390, 1366 px) và WebKit (390, 360 px chữ lớn): 120 lượt, không có lỗi đo được. Chạy trước khi thêm nút "Tạo lịch này" và sửa trang lời mời.
- Với AI thật và dữ liệu mô phỏng, một lượt: đề xuất không ghi gì, bấm đồng ý tạo đúng một lịch, bấm gỡ thì hết. Câu "đặt lịch tăng liều" bị từ chối.
- Đã mở thử menu, biểu mẫu tạo lịch, mời người thân, sửa quyền, xin thêm quyền và trang lời mời.
- Chưa thử trên điện thoại thật, trình đọc màn hình hay với gia đình.
