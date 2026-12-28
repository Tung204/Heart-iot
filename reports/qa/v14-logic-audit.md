# v14 — Rà soát lại logic từ yêu cầu gốc

Ngày 27/12/2026. Người dùng nhắc rằng code chưa commit và web hiện tại chưa chắc đúng, nên lượt này đối chiếu code với `docs/02`, `docs/03`, `docs/04`, không mặc định bản cũ đúng. Chưa commit, chưa deploy, chưa có người khác review.

## Lỗi đã sửa

| Lỗi | Hậu quả trước đây | Bây giờ |
| --- | --- | --- |
| Nghi ngã rồi thiết bị im lặng | Sau 10 phút lặng lẽ vào “Đã đóng”, không ai được báo, không xử lý được | Sau 2 phút báo gia đình, nằm trong “Đang mở”, nhận hỗ trợ/đóng được; tin hủy đến muộn đóng ca và báo lại |
| SOS/ngã khi thiết bị chưa có giờ hoặc giờ chạy nhanh | Bị từ chối, không có cảnh báo | Nhận nếu chắc ai đang đeo, ghi rõ giờ ước chừng |
| Leo thang tính từ giờ ngã | Tin đến muộn nhảy ngay lên bậc cuối | Tính từ lúc máy chủ biết |
| Đếm bước, 4 bản sao công thức | Mất mạng hơn 4 nhịp là mất hẳn số bước dù bộ đếm vẫn đúng; bước trước mẫu đầu sau khi khởi động bị bỏ | Một quy tắc chung, có ghi lý do khi chưa đủ |
| “Khoảng thiếu” tính từ 22 giây | Thiết bị thật tạo hàng trăm khoảng mỗi ngày | Từ 5 phút và quá 4 nhịp gửi |
| Nhắc ít vận động chỉ nhìn mẫu cuối | Tháo máy cả buổi vẫn bị nhắc | Phải đeo ít nhất nửa khung và không mất đoạn bước nào |
| Scheduler ghi audit mỗi phút sau khi đã gửi | Bảng audit đầy dần | Gửi rồi thì dừng |
| Bản tin cuối ngày chỉ kiểm quyền xem số đo | Sai FR-20 | Cần cả quyền xem trợ lý; thêm pin và thời gian thiếu dữ liệu |
| Lịch nhắc không hề nhắc | Chỉ là danh sách | Tới giờ báo chủ hồ sơ; quá 30 phút chưa đánh dấu báo người thân |
| Đổi giờ nhắc viết lại quá khứ | Việc đã làm tuần trước thành “chưa ghi nhận” | Mỗi giai đoạn giữ lịch riêng (migration 0013) |
| Người thân xem được lịch nhắc/tuân thủ trước mốc chia sẻ | Lộ dữ liệu ngoài quyền | Bị chặn như số đo |
| Phiếu đi khám đếm cả lần tự hủy là “lần ngã”, chia bước cho cả ngày không đeo | Bác sĩ đọc số sai | Bỏ lần hủy/báo nhầm; chia cho ngày có đo; chỉ so ngày đeo từ 8 giờ |
| Trợ lý trả số 7 ngày khi hỏi “hôm nay”; từ chối mọi câu có chữ “thuốc”; không có AI thì ngõ cụt | Trả lời sai hoặc vô ích | Hiểu khoảng thời gian, biết lịch nhắc, vẫn trả lời từ số liệu khi không có AI |
| FR-21 “nói là tạo ngay” nằm ở trang xem trước | Người dùng không thấy | Ở trang Trợ lý chính, có lối dự phòng |
| Biểu đồ Lịch sử 7/30 ngày chỉ vẽ 500 mẫu cũ nhất, nối thẳng qua chỗ thiếu; bảng xếp cũ trước; nhãn “mô phỏng” viết cứng | Biểu đồ gần như trống, sai FR-05 | API gộp ô, ngắt đường ở chỗ thiếu, mới nhất trước, nhãn theo nguồn thật |
| Hôm nay báo động như nhau dù đã có người nhận hỗ trợ | Gây hoang mang | Nói rõ ai đang hỗ trợ; ca chưa ai nhận đứng trước |
| Quản trị không thêm được thiết bị trên web | Phải gọi API | Có form, khóa và mã gắn hiện một lần |

Bốn test `measurements.spec` hỏng sẵn vì viết cứng ngày; đã đổi sang ngày tương đối. Script smoke PostgreSQL hỏng cùng lý do, đã sửa.

## Kiểm chứng đã chạy ngày 27/12/2026

- API 482/482 (41 suite, 4 phần song song); web 424/424; simulator 23/23; E2E 81/81 trên Chromium, Firefox, WebKit (API giả lập).
- Typecheck, build, `openapi:check`, `tools/docs/build.py --check` đạt.
- Đóng vai thiết bị trên PGlite và trên PostgreSQL 17 dùng một lần: im lặng sau nghi ngã → người thân nhận thông báo (76 giây với cấu hình 1 phút); hủy muộn → đóng và báo lại; SOS chưa có giờ → mở cảnh báo; mất mạng 2 giờ → cộng đủ 950 bước.
- `postgres-smoke` PASS. Với 172.000 mẫu (30 ngày, 15 giây/mẫu) một lượt đo trên máy phát triển: biểu đồ 30 ngày 143 ms, xu hướng 30 ngày 1,5 giây, phiếu khám 1,5 giây.
- Ảnh: `evidence/v14-logic-audit/`.

## Chưa kiểm hoặc chưa có

- Chưa hỏi thử với AI thật sau khi đổi câu lệnh gửi model; mọi kiểm tra trợ lý dùng bản giả lập hoặc trả lời từ số liệu.
- Các ngưỡng 2 phút, 5 phút, 30 phút, nửa khung, 8 giờ là chính sách demo, chưa hiệu chuẩn với thiết bị hay người thật.
- Chưa có firmware, Web Push trên trình duyệt, bản tin cuối tuần, lệnh xuống thiết bị. Khi không mở ứng dụng thì chưa nhận được thông báo.
- Máy đã qua nhiều chủ, vừa khởi động lại và chưa có giờ thì SOS vẫn bị cách ly.
