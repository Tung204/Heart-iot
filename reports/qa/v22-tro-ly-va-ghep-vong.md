# v22 — Trợ lý một khung, ghép vòng đeo, gọn các màn

Ngày 28/12/2026, nhánh `v10-backend`, theo góp ý của người dùng trên 11 ảnh chụp. Dữ liệu tổng hợp. Đã commit trên `v10-backend`.

## Đã đổi

| Màn | Trước | Nay |
| --- | --- | --- |
| Đăng nhập | Nửa phải là khung xem trước không giúp việc đăng nhập | Một khung giữa trang |
| Thông báo | Câu báo chưa có, không bấm được gì | Máy chủ chưa bật thì ẩn thẻ |
| Trợ lý | Hai tab, khoảng trống lớn | Một khung chat cao hết màn, có mic, ảnh đơn thuốc, biểu đồ trong câu trả lời |
| Tạo lịch nhắc | 9 ô cùng lúc, giờ AM/PM | Việc, giờ 24 tiếng, ngày; phần khác gập lại; ẩn danh sách khi đang tạo |
| Vòng đeo | Chỉ gõ mã | Quét QR, tìm qua Bluetooth, gõ mã |
| Mời người thân | 6 quyền và số giờ hiệu lực | 3 vai trò, quyền lẻ gập lại; lời mời có mã QR |
| Tải số đo | CSV thô, tên tệp là mã máy | Excel hai trang tiếng Việt, tên tệp có tên người và ngày |
| Phiếu đi khám | In cả tờ toàn ô trống, lệch trái | Giữa trang, chọn 7 hoặc 30 ngày; chưa có số đo thì không cho in |
| Bảng theo dõi | Tự lắp khung, công bố | Bỏ khỏi trang Sức khỏe, thay bằng nhờ trợ lý giải thích; quản trị vẫn mở được |

Bỏ câu miễn trừ lặp ở Lịch nhắc và Tự động.

## Quyết định

| Đã chọn | Phương án khác | Lý do |
| --- | --- | --- |
| Đọc đơn thuốc trên máy người dùng (Tesseract) | Gửi ảnh cho AI | Hai mô hình còn dùng được ở nhà cung cấp đều không trả lời khi có ảnh; ảnh đơn thuốc cũng không phải rời máy |
| Ảnh đơn thuốc luôn chỉ đề xuất | Tạo lịch ngay | Đọc chữ có thể sai tên thuốc, giờ |
| Mức suy nghĩ thấp chỉ cho ảnh | Dùng cho mọi câu | Báo cáo v17: mức thấp nhanh hơn nhưng lưu sai 5 ca; với ảnh, người dùng xem lại trước khi lưu |
| “Tạo lịch này” lưu đúng đề xuất đang thấy | Hỏi AI lần nữa | Nhanh và không đổi nội dung người dùng vừa đọc |
| Vòng đeo tự xin mã ghép sau khi có Wi-Fi | In mã cố định trên vòng | Mã cố định bị chụp lại là người khác gắn được |
| Lời mời cố định 3 ngày | Cho chỉnh số giờ | Bớt một ô ít ai dùng |

## Kiểm chứng

- API **577/577**, web **517/517**, E2E **96/96** trên ba trình duyệt; typecheck, build, OpenAPI đạt.
- Chạy thật trên máy chủ và cơ sở dữ liệu tạm, Pixel 7 giả lập: đọc ảnh QR và gắn vòng đeo; gửi số đo rồi tải Excel, mở được bằng Microsoft Excel; ảnh đơn thuốc giả thành 2 lịch đúng giờ với AI thật (7,5 giây), bấm tạo xong trong 0,05 giây; tạo lời mời có QR.
- Tốc độ lập lịch với AI thật, mỗi mức một lần đo: câu ngắn 15,6 giây ở mức mặc định, 1,7 giây ở mức thấp; đơn thuốc quá 45 giây ở mức mặc định, 11,3 giây ở mức thấp. Chưa đủ để coi là số trung bình.

## Chưa kiểm

- **Bluetooth chưa có vòng đeo thật nào trả lời.** Chưa có firmware; mới kiểm bằng vòng đeo giả trong test. Giao thức ở [docs/04](../../docs/04-du-lieu-va-giao-tiep.md).
- Mic và camera quét QR trực tiếp chưa thử trên máy thật; mic mới kiểm bằng bộ nhận giọng giả, QR kiểm bằng ảnh.
- Đọc đơn thuốc mới thử một ảnh chữ in rõ do mình tạo. Chữ viết tay và ảnh chụp mờ có thể sai nhiều.
- iPhone không có Web Bluetooth nên phải dùng QR. Camera và mic cần HTTPS khi không mở ở localhost.

Ảnh: [trợ lý](evidence/v22-tro-ly-va-ghep-vong/tro-ly.webp), [đơn thuốc](evidence/v22-tro-ly-va-ghep-vong/don-thuoc.webp), [tạo lịch](evidence/v22-tro-ly-va-ghep-vong/tao-lich.webp), [vòng đeo](evidence/v22-tro-ly-va-ghep-vong/vong-deo.webp), [mời người thân](evidence/v22-tro-ly-va-ghep-vong/moi-nguoi-than.webp).
