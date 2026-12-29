# v20 — Quên mật khẩu bằng mã khôi phục

Ngày 28/12/2026, nhánh `v10-backend`. Dữ liệu tổng hợp. Đã commit trên `v10-backend`.

## Cách dùng

1. Đăng ký xong, ứng dụng hiện mã 20 chữ số một lần để ghi ra giấy. Tài khoản cũ tạo mã ở **Tài khoản → Mã khôi phục**, phải nhập lại mật khẩu.
2. Khi quên, bấm **Quên mật khẩu?** ở trang Đăng nhập, nhập email, mã và mật khẩu mới.
3. Vào được ngay. Mọi máy khác bị đăng xuất, mã cũ hết dùng, ứng dụng hiện mã mới.

## Quyết định

| Đã chọn | Phương án khác | Lý do |
| --- | --- | --- |
| Mã khôi phục tự cất | Gửi liên kết qua email; quản trị cấp lại mật khẩu | Đồ án chưa có dịch vụ email. Quản trị cấp lại thì quản trị vào được tài khoản có dữ liệu sức khỏe. |
| 20 chữ số, nhóm bốn | Chữ và số lẫn nhau | Dễ chép tay, không nhầm O với 0; bàn phím số trên điện thoại. |
| Hiện mã ngay sau đăng ký | Chỉ để trong Tài khoản | Lúc quên thì đã muộn; đây là lúc duy nhất chắc chắn người dùng thấy. |
| Không có mã thì nói thẳng chưa lấy lại được | Câu hỏi bí mật | Người trong nhà thường đoán được câu trả lời. |
| Một ô mật khẩu mới, có nút Hiện | Nhập hai lần | Bớt một ô; gõ sai vẫn còn mã mới để đặt lại. |
| Đổi mật khẩu thì hủy mã cũ, hiện luôn mã mới | Giữ mã cũ; chỉ nhắc người dùng tự tạo lại | Đổi mật khẩu thường vì nghi bị lộ. Giữ mã cũ thì người từng biết mật khẩu có thể đã tạo sẵn mã để vào lại. |

## Bảo mật

Đối chiếu [NIST SP 800-63B-4, phần khôi phục tài khoản](https://pages.nist.gov/800-63-4/sp800-63b/events/):

| Yêu cầu | Trong dự án |
| --- | --- |
| Mã ít nhất 64 bit | 20 chữ số ngẫu nhiên, khoảng 66 bit |
| Chỉ lưu dạng băm | scrypt; nhật ký và API không chứa mã |
| Dùng một lần, cấp mã mới | Đổi mật khẩu và mã trong cùng transaction; hai yêu cầu cùng mã chỉ một thành công |
| **Báo cho chủ tài khoản** | **Chưa đạt:** cần kênh ngoài ứng dụng như email. Hiện các máy cũ chỉ bị đăng xuất |

- Email lạ, chưa có mã và sai mã nhận cùng một câu lỗi; máy chủ băm một lần trong cả ba trường hợp.
- 10 lần thử mỗi 15 phút cho mỗi địa chỉ IP, tính cả lần đúng. Không khóa theo email nên không ai khóa hộ được người khác. Bộ đếm nằm trong bộ nhớ, chỉ đúng với một tiến trình API.
- Tài khoản bị quản trị khóa không tự mở lại bằng mã.
- Đổi mật khẩu trong Tài khoản hủy mã cũ cùng transaction. Bản đầu của v20 thiếu bước này; tìm ra khi tự rà lại, đã tái hiện bằng test rồi sửa.
- Vào phiên mới (đăng nhập, đăng ký, đặt lại mật khẩu) thì trình duyệt bỏ dữ liệu còn nhớ của tài khoản trước, vì phiên trước có thể hết hạn mà chưa đăng xuất.

## API và dữ liệu

`GET/POST /me/recovery-code`, `POST /auth/recover`. Migration `0018_recovery_code` thêm hai cột cho phép trống ở bảng `users`; tài khoản cũ giữ nguyên và chưa có mã.

## Kiểm chứng

- API **572/572** (12 test mới), web **489/489** (13 mới), E2E **96/96** trên ba trình duyệt. Typecheck, build API và OpenAPI đạt.
- API và web thật trên bản sao cơ sở dữ liệu cũ: Pixel 7, iPhone 13, iPhone SE 320 px chữ lớn (giả lập) và màn 1366 px đều đi trọn từ đăng ký, cất mã, quên mật khẩu tới máy cũ bị đăng xuất. Không tràn ngang.
- Lỗi tìm ra khi chạy thật và đã sửa: máy nhỏ giữ vị trí cuộn của form đăng ký nên mã nằm ngoài màn. Có test E2E giữ.
- Kịch bản mã bị tạo sẵn, chạy lại trên bốn cỡ máy đó với cơ sở dữ liệu tạm: đổi mật khẩu xong, mã cũ bị từ chối (400), mã mới dùng được (200), mã mới nằm trọn trong màn.

**Chưa kiểm:** điện thoại thật, trình đọc màn hình, người dùng thật. Chưa có người khác rà bảo mật.

Ảnh: [cất mã](evidence/v20-ma-khoi-phuc/cat-ma.webp), [quên mật khẩu](evidence/v20-ma-khoi-phuc/quen-mat-khau.webp), [Tài khoản](evidence/v20-ma-khoi-phuc/tai-khoan.webp).
