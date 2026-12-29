# v15 — Thông báo đẩy, quyền cảnh báo và bản tin cuối tuần

Ngày 27/12/2026, tiếp theo [v14](v14-logic-audit.md). Chưa commit, chưa deploy, chưa có người khác review. Mọi phép thử dùng dữ liệu tổng hợp.

## Đã thêm

- **Thông báo khi đã rời ứng dụng (FR-12):** bật, tắt, gửi thử ở Tài khoản; trang Cảnh báo nói máy này đã bật chưa. Áp dụng cho cảnh báo mới, cập nhật cảnh báo và nhắc giờ. Màn hình khóa không hiện tên người, số đo hay tên thuốc. Đăng xuất thì máy đó ngừng nhận.
- **Bản tin cuối tuần (FR-20):** chủ hồ sơ chọn ngày và giờ gửi, mặc định tắt. Gồm 7 ngày tính cả ngày gửi: số ngày có đo, lịch nhắc, bước chân, pin, cảnh báo. Theo mẫu, không dùng AI. Migration `0015`.

## Lỗi đã sửa

| Lỗi | Hậu quả trước đây | Bây giờ |
| --- | --- | --- |
| Quyền nhận cảnh báo chỉ được kiểm ở trang Cảnh báo | Người thân bị tắt quyền vẫn đọc được số lần ngã qua trợ lý, tổng kết ngày, xu hướng, phiếu đi khám và bản tin cuối ngày | Mọi đường kiểm cùng một hàm; không đọc dữ liệu khi thiếu quyền |
| Việc bảo trì lộ qua trợ lý và Studio | Trang Công việc chặn nhưng hai nơi này vẫn trả tiêu đề | Cùng quyền với cảnh báo |
| Studio trả “0 cảnh báo” cho người không được chia sẻ | Số 0 giả, dễ hiểu là an toàn | Nói “chưa được chia sẻ” |
| Bản tin cuối ngày gửi chung nội dung của chủ hồ sơ | Người vừa được chia sẻ đọc được số đo trước mốc chia sẻ | Mỗi người một bản theo quyền riêng, ghi rõ tính từ lúc nào |
| Trợ lý chỉ xét cảnh báo trong khoảng hỏi | “Có cảnh báo nào chưa ai xử lý không?” bỏ sót ca cũ còn mở | Nêu thêm ca còn mở ngoài khoảng |
| `AI_TIMEOUT_MS` không có tác dụng | Luôn là 10 giây dù cấu hình khác | Dùng đúng cấu hình, mặc định 20 giây |
| Ô chọn thứ của “Nhắc vận động” bị cắt chữ trên máy tính | Khó đọc | Đủ chỗ |

## Kiểm chứng đã chạy ngày 27/12/2026

- API 494/494 (41 suite, 4 phần song song); sau đó sửa câu chữ bản tin và chạy lại các test liên quan, đạt. Web 431/431; simulator 23/23.
- E2E 81/81 trên Chromium, Firefox, WebKit (API giả lập, 5 luồng). Lượt đầu với 16 luồng có 2 test Firefox hết giờ vì máy quá tải; hai test đó lặp lại 5 lần đều đạt. Cấu hình nay giới hạn 5 luồng khi chạy trên máy cá nhân.
- Typecheck, build, `openapi:check`, `tools/docs/build.py --check` đạt.
- Migration, dữ liệu mẫu và `postgres-smoke` đạt trên PostgreSQL 17 dùng một lần.
- **Đẩy thật:** Chrome trên Windows, dịch vụ đẩy của Google, khóa VAPID tạm. Bật được; gửi thử hiện; SOS hiện khi đang mở và khi đã rời ứng dụng (máy chủ gửi sau khoảng 0,5 giây, một lượt đo); đăng xuất xong còn 0 máy đăng ký. Lần bật đầu trên hồ sơ Chrome mới mất khoảng 30 giây.
- **Bản tin tuần thật:** máy chủ thử tự gửi lúc 20:00 Chủ nhật 27/12; chủ hồ sơ nhận đủ 7 ngày, người thân vừa được chia sẻ chỉ nhận phần từ lúc được chia sẻ. Câu ghi rõ mốc chia sẻ được thêm sau lượt này và chỉ kiểm bằng test tự động.
- **Quyền thật:** thu hồi rồi mời lại người thân không có quyền cảnh báo; trợ lý và phiếu đi khám đều nói chưa được chia sẻ.
- Ảnh: `evidence/v15-push-quyen-ban-tin/`.

## Chưa kiểm hoặc chưa có

- **AI thật:** khóa trong `.env` bị nhà cung cấp từ chối (HTTP 401) nên chưa kiểm được. Lối dự phòng trả lời từ số liệu hoạt động đúng.
- Thông báo đẩy trên Firefox, Safari, điện thoại và khi tắt hẳn trình duyệt.
- Bản tin chỉ gửi trong ngày đã chọn: máy chủ tắt từ giờ gửi tới hết ngày đó thì mất bản tin tuần.
- Muốn đổi quyền của người thân phải thu hồi rồi mời lại; mốc chia sẻ khi đó tính lại từ đầu. (Đã có ở [v16](v16-sua-quyen-nguoi-than.md).)
- Chưa có firmware.
