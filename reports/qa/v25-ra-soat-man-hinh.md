# v25 — Rà từng màn hình, lịch sử trò chuyện

Ngày 29/12/2026, nhánh `v10-backend`. Dữ liệu tổng hợp. Đã commit trên `v10-backend`.

## Vì sao làm

Người dùng gửi bốn ảnh trang Lịch nhắc: ba nút tạo lịch trên một màn, form nhỏ giữa trang rộng, khung lệch nhau, menu trái không đóng được, trợ lý không có lịch sử.

Nguyên nhân các đợt trước bỏ sót: chỉ chụp tài khoản mẫu đầy dữ liệu. Tài khoản mới thì gần như trang nào cũng trống. Đợt này chụp mọi trang với **cả hai loại tài khoản** và đo tự động: khung cùng hàng lệch đáy, khung lồng khung, nút lặp, tràn ngang.

## Đã làm

| Góp ý | Sửa |
| --- | --- |
| Lặp nút | Mỗi màn một nút tạo. Chưa có lịch thì chọn việc quen thuộc để điền sẵn |
| Không có lịch sử trò chuyện | Lưu theo cuộc, mở lại, nói tiếp, xóa. Riêng từng tài khoản |
| Dư khoảng trống | Tạo lịch, thêm người, mời người thân mở trong hộp thoại; khung giãn tới đáy; người mới thấy bốn bước bắt đầu |
| Không đóng được menu trái | Nút thu gọn còn biểu tượng, nhớ lựa chọn |
| To nhỏ khác nhau | Đầu trang một kiểu ở mọi trang; khung cùng hàng bằng nhau; bỏ tab Tự động, gộp vào trang |

Các trang sửa theo: Hôm nay, Cảnh báo, Thông báo, Sức khỏe, Phiếu đi khám, Gia đình, Người xem cùng, Vòng đeo, Tài khoản, Quản trị.

## Lỗi tìm thấy khi kiểm

- **Câu hỏi bị gửi nhiều lần.** Chạm câu gợi ý ở Hôm nay: có lúc trang gửi cùng câu 8 lần. Địa chỉ `?c=` đổi trước khi trang ghi nhận cuộc đang mở nên khung dựng lại và gửi lại. Chạy lặp 24 lần hỏng 5 đến 15 lần. Sửa bằng cách cấp mã cuộc ngay từ đầu; lặp 40 lần đạt cả 40. Có bài kiểm đếm đúng một lần gửi.
- **Trợ lý bị kẹt ở “Kiểm tra lại”** (người dùng báo). Máy chủ đã trả lời là không nhận yêu cầu (404, 422) mà trang vẫn khóa ô nhập. Nay trả câu về ô nhập để sửa và gửi lại. Câu gợi ý còn thiếu giờ thì nhắc thêm giờ tại chỗ.
- Nút Gọi trên máy 320×568 bật chữ lớn bị đẩy xuống 5 đến 9 px, sát thanh dưới. Đã sửa.
- Nút đỏ (Xóa) đổi sang xanh khi rê chuột. Đã sửa.
- **Ô nhập của trợ lý bị cắt** khi phía trên có thanh cảnh báo của người thân khác. Khung chat nay nhận đúng phần màn còn lại. Có bài kiểm E2E, đã xác nhận bài này hỏng với cách tính cũ.

### Soát thêm vai người xem cùng

Hai loại tài khoản ở trên đều là người quản lý. Chụp lại mọi trang bằng tài khoản xem cùng thì thấy thêm:

| Lỗi | Sửa |
| --- | --- |
| Cạnh tên tài khoản ghi “Người quản lý” trong khi đang xem hồ sơ chỉ được xem cùng, và trợ lý lại báo “Chỉ người quản lý đặt được lịch nhắc” | Vai trò ghi theo hồ sơ, ngay trên tên người được theo dõi: “Đang theo dõi” hoặc “Bạn xem cùng” |
| Trợ lý mời “nhờ đặt lịch nhắc” dù người xem cùng không đặt được | Ô nhập ghi “Hỏi trợ lý…” |
| Máy chủ gọi “Chủ hồ sơ”, web gọi “Người quản lý” | Dùng một từ: người quản lý |
| Quyền của tôi: chữ rời ngoài khung, form hẹp, phải gõ số ngày | Hai khung: đang được gì, xin thêm gì; chọn 30 ngày, 3 tháng, 1 năm, tất cả |
| Sức khỏe 24 giờ trống dù hôm qua có số đo | Ghi lần đo gần nhất và nút mở khoảng có số đo |
| Phiếu đi khám: không mốc nào sáng khi hồ sơ mới được chia sẻ | Sáng theo mốc đã chọn |
| Lịch nhắc và Quyền của tôi: khi chỉ có một khung vẫn chừa cột trống | Khung dùng hết bề ngang |

## Quyết định

| Quyết định | Phương án khác |
| --- | --- |
| Lưu lịch sử ở máy chủ, đổi quyết định cũ “không lưu câu gốc” | Chỉ lưu trên trình duyệt: mất khi đổi máy |
| Chủ hồ sơ không xem được cuộc của người thân | Xem chung cả nhà: lộ điều người khác hỏi riêng |
| Giữ 50 cuộc gần nhất mỗi hồ sơ | Xóa theo số ngày: thêm cấu hình, chưa cần |
| Bỏ khung “Lịch đang có” cạnh trợ lý | Giữ cả hai: khung chat còn quá hẹp. Máy chủ vẫn chặn đặt trùng |
| Gạt công tắc nhắc tự động là lưu | Gạt rồi bấm Lưu: dễ quên bấm |

## Kiểm

API 688/688, web 541/541, E2E 108/108 (Chromium, Firefox, WebKit). OpenAPI 96 đường dẫn, khớp. Hỏi AI thật một câu: trả lời sau 3,9 giây, tải lại trang vẫn còn cùng biểu đồ. Nhờ đặt lịch thật trên hồ sơ mẫu: có kết quả ngay, lưu vào lịch sử, đã dọn lịch thử.

Các bài kiểm sửa theo giao diện mới vẫn kiểm đúng hành vi cũ, không bỏ phần nào còn dùng.

**Chưa kiểm:** điện thoại thật, trình đọc màn hình, người dùng thật; lịch sử của nháp lịch theo mẫu câu (khi máy chủ không cấu hình AI) không được lưu.

Ảnh ở [evidence/v25-ra-soat-man-hinh](evidence/v25-ra-soat-man-hinh/).
