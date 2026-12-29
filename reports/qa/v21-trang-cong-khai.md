# v21 — Trang công khai và nhãn dữ liệu mô phỏng

Ngày 28/12/2026, nhánh `v10-backend`, theo góp ý của người dùng khi xem web. Dữ liệu tổng hợp. Đã commit trên `v10-backend`.

> Trang đăng nhập chia hai nửa ở bản này đã được thay bằng một khung giữa trang trong [v22](v22-tro-ly-va-ghep-vong.md).

## Góp ý và cách sửa

| Góp ý | Nguyên nhân | Đã sửa |
| --- | --- | --- |
| Câu “Dữ liệu mô phỏng · không thay thế cấp cứu” lặp lại khắp nơi | Gắn cả ở trang không có số đo | Bỏ ở đăng nhập, đăng ký, quên mật khẩu, lời mời, 404 và lúc đang tải. Trang chủ còn một câu an toàn, có số 115 |
| Tranh hai người trông hỏng | Vẽ tay bằng mã SVG: bàn tay dính, tay áo cụt | Bỏ tranh ở trang chủ, đăng nhập và thẻ Vận động; thay bằng khung xem trước của chính ứng dụng |
| Logo dán mép trên, form lơ lửng | Đầu trang tách rời khối form | Logo nằm ngay trên form; desktop chia hai nửa đầy màn hình |

## Lỗi tìm thêm

Số đo từ bộ giả lập gửi qua API bị lưu nguồn `http` như thiết bị thật, nên giao diện, phiếu đi khám và trợ lý **không gắn nhãn mô phỏng**. Nay máy chủ nhận ra bộ giả lập qua `firmware_version` đuôi `-sim`; migration `0019_simulator_source` sửa dữ liệu đã lưu. Firmware thật không được dùng đuôi này.

## Quyết định

| Đã chọn | Phương án khác | Lý do |
| --- | --- | --- |
| Khung xem trước ứng dụng | Tìm tranh có sẵn; chụp ảnh thật | Cho thấy đúng thứ ứng dụng làm; không vướng bản quyền hay ảnh người |
| Chia hai nửa màn hình | Một thẻ giữa trang | Lấp đầy màn rộng, mắt đi từ form sang phần giới thiệu |
| Giữ nhãn ở nơi có số đo giả lập | Bỏ hẳn | Không để người xem tưởng số giả là số thật |

## Kiểm chứng

- API **573/573**, web **489/489**, E2E **96/96** trên ba trình duyệt; typecheck và build đạt.
- Xem ảnh chụp ở 1000, 1366, 1536, 1920 px, iPhone 13 và iPhone SE 320 px chữ lớn (giả lập): không tràn ngang.

**Chưa kiểm:** điện thoại thật, trình đọc màn hình, người dùng thật.

Ảnh: [đăng nhập](evidence/v21-trang-cong-khai/dang-nhap.webp), [trang chủ](evidence/v21-trang-cong-khai/trang-chu.webp), [Hôm nay](evidence/v21-trang-cong-khai/hom-nay.webp).
