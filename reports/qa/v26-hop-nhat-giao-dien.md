# v26 — Giao diện hướng B của master trên tính năng v25

Ngày 30/12/2026, nhánh `v26-hop-nhat`. Dữ liệu tổng hợp.

Yêu cầu của người dùng: lấy bản `master`, đưa sang những gì đã sửa từ v25.

## Đã làm

- Trộn `origin/master` (`b66bbef`) vào `v10-backend`. 56 tệp xung đột.
- **Lấy từ master:** màu, phông, nút, khung, thanh ngang, đồng hồ kim, biểu đồ màn tối, sọc cảnh báo, trang chủ, đăng nhập, chế độ tối ở trang công khai, danh sách linh kiện bản 2, xem trước quy tắc với bản nháp, tách thông báo đẩy chăm sóc.
- **Giữ từ v25:** sáu mục điều hướng, lịch sử trò chuyện, ghép vòng QR/Bluetooth, mã khôi phục, 14 hướng dẫn chăm sóc, hộp thoại, bốn bước bắt đầu, vai trò theo từng người, cỡ chữ tối thiểu 13 px.
- **Bỏ vì trùng tính năng:** `AlertPolicyPanel`, `AssistantDraftsSection`, `TaskDraftForm`, `NotificationsCard`, `TodayInstrument`, `HeartScope` của master.
- Migration `0012_wonderful_sabra` của master trùng số nên đổi thành `0022_web_push_care`. Ai đang bật thông báo thì vẫn nhận nhắc chăm sóc như trước.

**Máy nào đã chạy bản master cũ** thì cơ sở dữ liệu xem thử ở đó cần tạo lại (`pnpm seed` vào thư mục mới), vì thứ tự migration khác nhau.

## Quyết định

| Quyết định | Phương án khác |
| --- | --- |
| Thanh ngang của master, thêm đủ sáu mục | Cột trái của v25; bốn mục như master (mất lối vào Lịch nhắc, Trợ lý) |
| Bỏ nút thu gọn menu vì không còn cột trái | Giữ nút để ẩn thanh ngang |
| Người đang theo dõi nằm trên thanh | Một hàng riêng trên tên trang như master: tốn khoảng 60 px mỗi trang |
| Điện thoại dùng biểu tượng ở thanh dưới | Số 01 đến 04 như master: người lớn tuổi khó nhận ra |
| Chữ thường, tối thiểu 13 px | Chữ máy viết hoa 10 đến 12 px như master |
| Đồng hồ kim và biểu đồ cả ngày cạnh nhau | Chỉ đồng hồ (master) hoặc chỉ số và biểu đồ (v25) |
| Bỏ số 0 mờ đứng trước (068) | Giữ như master: dễ đọc nhầm |
| Sọc vàng đen chỉ khi cảnh báo chưa ai nhận | Dùng cho mọi cảnh báo |
| Cảnh báo nền hồng, chữ đỏ | Khung đỏ đặc như v25 |
| Trong ứng dụng chỉ có nền sáng | Làm nền tối cho cả ứng dụng: phải đo lại tương phản từng màn |
| Trang chủ dùng ảnh lúc bình thường | Ảnh đang có cảnh báo như master |
| Nút Gọi luôn màu đỏ | Đen ở trang Cảnh báo, đỏ ở Hôm nay |
| Một công tắc “Báo cả giờ nhắc và bản tin” | Hai thẻ thông báo riêng như master |
| Biểu tượng ứng dụng đổi theo dấu máy đo | Giữ trái tim xanh |

## Kiểm

API 692/692, web 545/545, E2E 114/114 (Chromium, Firefox, WebKit). Typecheck, build, `openapi:check`, tài liệu `--check` đạt.

Chụp 15 trang bằng tài khoản quản lý ở 1400×800 và 390×844: không tràn ngang, không chữ nào dưới 13 px (trừ nhãn trong hình vẽ). Chụp thêm một số trang chính với vai xem cùng, tài khoản mới tinh, quản trị; Hôm nay ở 1024×768, 1920×1000, 320×568 chữ lớn; trang chủ và đăng nhập nền tối.

Lỗi tìm thấy khi ghép và đã sửa: nút Gọi trên máy 320×568 chữ lớn bị che 3 px; thông báo đẩy mở nhầm người khi tài khoản theo dõi nhiều người; câu trả lời “đóng trình duyệt không nhận được cảnh báo” ở trang chủ đã sai so với tính năng.

CI lần đầu hỏng một bài: trên máy chậm, con trỏ không về nút “Báo hỏng” sau khi gửi vì trang đưa con trỏ trước khi nút hiện lại. Sửa bằng `lib/useReturnFocus.ts`, áp dụng cho cả Trợ lý, Đổi mật khẩu và Sửa tên.

**Chưa kiểm:** điện thoại thật, trình đọc màn hình, người dùng thật, PostgreSQL thật với migration 0022, thông báo đẩy thật sau khi tách công tắc.

Ảnh ở [evidence/v26-hop-nhat-giao-dien](evidence/v26-hop-nhat-giao-dien/).
