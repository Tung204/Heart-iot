# Giao diện v19 — gọn chữ, đọc theo chữ Z, 28/12/2026

[Ảnh trước và sau](evidence/v19-giao-dien/index.html) · [Hành vi từng màn](../../docs/06-trai-nghiem-va-man-hinh.md)

**Yêu cầu của người dùng:** nhiều chữ, khó đọc; mắt đọc theo chữ Z; khung cần nổi bật; cỡ chữ lộn xộn; không lấp đầy khung, co giãn kém; thuật ngữ khó hiểu; tính năng chưa lên hết giao diện; phân bổ chức năng chưa hợp lý. Người dùng cũng đồng ý dùng v18 làm giao diện chính và chặn yêu cầu ngưng thuốc.

## Nguyên nhân gốc

Ba lớp CSS chồng nhau (bản gốc, v17, v18) làm một màn có tới 9 cỡ chữ. Sức khỏe và Lịch sử đo lặp nội dung của nhau. Vá thêm một lớp nữa sẽ làm nặng hơn, nên các lớp được gộp thành một hệ.

## Đo trước và sau

Màn 1366×900, cùng loại dữ liệu mô phỏng, đếm chữ trong phần nội dung.

| Màn | Số từ | Chiều cao trang (px) |
|---|---|---|
| Lịch nhắc | 560 → 192 | 1.988 → 900 |
| Sức khỏe (gộp Lịch sử đo) | 299 và 237 → 208 | 2.433 và 2.806 → 900 |
| Hôm nay | 164 → 155 | 1.633 → 945 |
| Chia sẻ, nay là Người xem cùng | 146 → 83 | 1.144 → 900 |
| Quản trị | 105 → 97, dù thêm ba khung tình trạng hệ thống | 1.421 → 900 |

Cỡ chữ trên Hôm nay giảm từ 9 xuống 6. Phiếu đi khám giữ bố cục cũ, chỉ theo thang chữ mới.

## Tính năng có API nhưng trước đây chưa có trên giao diện

| Tính năng | Chỗ mới |
|---|---|
| Báo lại khi cảnh báo chưa ai nhận (`alert-policy`) | Cảnh báo, khung **Nếu chưa ai nhận** |
| Việc chạy nền, hàng gửi thông báo, dữ liệu sắp dọn | Quản trị, trang Tổng quan |

Còn hai API không có màn riêng: tóm tắt của trợ lý (`assistant/summary`), vì hỏi “Nhịp tim 7 ngày qua thế nào?” đã trả lời cùng nội dung, và `assistant/plan`, vì `assistant/commands` đã thay nó.

## Lỗi tìm thấy trong lúc làm

- Sau nửa đêm, Hôm nay ghi “đo lúc 23:31” mà không nói là hôm qua. Đã sửa cho mọi mốc giờ trên màn này.
- Trang giới thiệu ở điện thoại nhỏ, chữ lớn đẩy dòng an toàn khỏi màn đầu. E2E bắt được, đã sửa.
- Thẻ trang Sức khỏe tính trung bình theo số lần đo, không theo trung bình của từng ô biểu đồ.

## Đợt hai: Quản trị và Bảng theo dõi (Studio)

- **Nhật ký:** trước đây phải gõ mã như `auth.login`; nay chọn tên việc và lọc ngay.
- **Studio:** bỏ ô `key`, mã widget, ô JSON, số bản nháp và `digest`. Lựa chọn của từng khung là ô chọn thật.
- **Lỗi tìm thấy và đã sửa:** đang xem trước theo số đo của một người, lưu xong thì phần xem trước quay về dữ liệu mẫu dù ô chọn vẫn ghi tên người đó; mỗi lần lưu có một yêu cầu thừa bị 409. Cả hai có test.
- **Quản trị:** khung “Cần chú ý” lặp lại các ô số nên bỏ, việc cần xem đưa lên đầu và đổi màu.
- **Điện thoại:** thanh mục Quản trị và ô số lẻ lấp đầy bề ngang; giờ nhắc thẳng cột ở Hôm nay và Lịch nhắc.
- Luồng tạo, sửa, xem trước theo người, công bố, dùng lại bản cũ, xem bảng đã chạy trọn ở 390 px với API thật, dữ liệu mô phỏng.

**Đính chính phép đo đợt một:** hai màn Quản trị (Cài đặt, Nhật ký) bị mở sai địa chỉ nên thực ra đo lại trang Tổng quan. Đo đúng thì Nhật ký tràn ngang 5 px ở 360 px chữ lớn; đã sửa và đo lại.

## Đợt ba: soát lại UI/UX và sửa (28/12/2026)

Xem 22 màn ở 390 và 1366 px, thử thao tác trên trình duyệt thật với dữ liệu mô phỏng.

| Vấn đề | Trước | Sau |
|---|---|---|
| Người thân thứ hai bị ngã | Đang xem người này thì Hôm nay và số ở menu không báo ca của người kia; chỉ có số ở tab Thông báo và dải “Thông báo mới” lúc tin vừa tới | Dải đỏ ở mọi trang, số ở menu cộng cả ca đó |
| Chạm đúp “Đã làm” | Đánh dấu luôn việc kế tiếp, không có Hoàn tác ở Hôm nay | Việc đứng yên, có Hoàn tác |
| Thuốc quá giờ | Trông giống việc chưa tới giờ | Nhãn “Đến giờ”, rồi “Quá giờ” khi quá mốc; mốc tự động 30 phút tới 2 giờ, chỉnh được từng lịch |
| Tên người đang theo dõi trên điện thoại | Bị cắt, chữ lớn chỉ còn “Bà…” | Hiện đủ, tự xuống dòng |
| Trang Cảnh báo | Hai hàng tab giống nhau, nút Gọi ở khung khác | Một hàng ba tab, nút Gọi trong thẻ |
| Mật khẩu | Không xem lại được chữ đã gõ | Nút Hiện/Ẩn ở mọi ô mật khẩu |
| Phiếu đi khám | “bpm”, “mẫu hợp lệ”, “562,9 giờ”, tên trang khác tên nút | “nhịp/phút”, “23 ngày 11 giờ”, cùng tên |
| Thêm người | Bắt chọn múi giờ `Asia/Ho_Chi_Minh` | Mặc định Việt Nam, mở thêm khi ở nước ngoài |

**Tìm thêm khi thử trên máy giả lập (Playwright: iPhone SE 2016 và 2022, 13 Mini, 13, 14 Pro Max, Pixel 7, Galaxy S9+; cỡ thường và chữ lớn):**

| Vấn đề | Trước | Sau |
|---|---|---|
| Nút Gọi ở chi tiết cảnh báo | Bị thanh dưới che trên iPhone 13; trên iPhone SE chữ lớn khuất 394 px | Ngay dưới tiêu đề, thấy được trên cả 14 trường hợp |
| Nút Gọi ở danh sách cảnh báo | Khuất trên máy nhỏ bật chữ lớn | Thấy được, nút giãn đầy hàng; máy 320 px chữ lớn ẩn dòng tiêu đề “Cảnh báo” đã có ở thanh dưới |
| Nút Gọi ở Hôm nay, ca từ hôm trước | Máy 320 px chữ lớn khuất 28 px vì câu có thêm ngày; lượt đo 14 trường hợp trước đó bỏ sót | Bỏ biểu tượng “!” trên máy 320 px chữ lớn, nút hiện trọn |
| Biểu tượng thanh dưới | Bật chữ lớn thì “Gia đình” lệch thấp hơn các mục khác | Thẳng hàng |
| Thuốc buổi tối bị quên | Biến mất lúc nửa đêm, chưa từng báo quá giờ | Khung “Tối qua chưa đánh dấu” tới trưa hôm sau |

Lỗi nhỏ đã sửa: viền xanh quanh trang khi đổi trang, nút quay lại luôn ở đầu trang, “xoá/huỷ” thống nhất thành “xóa/hủy” trong Lịch nhắc, bỏ khung “Báo trên máy này” khi không có gì để bấm.

“Quên mật khẩu” làm sau ở [v20](v20-ma-khoi-phuc.md), không cần email.

## Trợ lý từ chối ngưng thuốc

Máy chủ chặn trước khi gọi AI và kiểm lại lịch AI trả về, giống phần đổi liều. “Đừng bỏ thuốc”, “bỏ thuốc lá”, “bỏ thuốc vào hộp” và “ngừng nhắc uống thuốc” không bị chặn. Bộ 76 ca đánh giá không có câu nào bị chặn nhầm. Điểm 97,4% của [báo cáo đánh giá](v17-danh-gia-tro-ly-tao-lich.md) đo trước khi có hai bộ lọc này, chưa đo lại.

## Quyết định thiết kế

| Đã chọn | Phương án khác | Lý do |
|---|---|---|
| Gộp thành một hệ CSS, bỏ chế độ xem trước | Thêm lớp thứ tư | Nguyên nhân chữ to nhỏ là do chồng lớp. |
| Chữ thường 17 px, số chính 48 px | Giữ 16 px | Người lớn tuổi đọc dễ hơn, bù bằng ít chữ hơn. |
| Tên người theo dõi cố định trong menu | Đặt trên tiêu đề từng trang | Bớt một dòng ở mọi trang, luôn thấy đang xem ai. |
| Gộp Lịch sử đo vào Sức khỏe | Giữ hai tab | Hai trang lặp biểu đồ và số. |
| Thu gọn bảng từng lần đo | Hiện sẵn | Gia đình cần xu hướng; bác sĩ dùng phiếu và tệp tải. |
| Nhắc tự động thành tab riêng | Ở cuối trang hoặc trong Tài khoản | Là cài đặt, ít mở; vẫn gần lịch nhắc. |
| “Nếu chưa ai nhận” đặt ở Cảnh báo | Đặt trong Tài khoản | Người ta nghĩ tới nó khi đang xem cảnh báo. |
| Công tắc báo lại lưu ngay | Bấm Lưu mới có hiệu lực | Tránh tưởng đã bật mà chưa lưu. |
| Mức độ sửa chữa: Gấp, Bình thường, Khi nào tiện | Số 0–100 | Người dùng không hiểu thang điểm. Máy chủ vẫn nhận số. |
| “Đang mở” ở cảnh báo thành “Chưa ai nhận” | Giữ từ cũ | Nói thẳng việc còn thiếu. |
| Bỏ phần trăm ghi nhận và hoàn thành | Giữ hai tỉ lệ | Hai con số gần nghĩa dễ nhầm; còn “2/12 việc đã làm”. |
| Danh sách máy đăng nhập hiện 3 máy | Hiện hết | Danh sách dài đẩy phần khác xuống. |
| Lọc Nhật ký bằng ô chọn, đổi là lọc ngay | Giữ ô gõ mã có gợi ý | Không ai nhớ mã hành động. |
| Ẩn `key`, `digest`, số bản nháp; web vẫn gửi | Để trong phần nâng cao | Người dùng không làm gì được với các giá trị này. |
| Ô chọn cho từng loại khung | Giữ ô JSON cho người rành kỹ thuật | Máy chủ chỉ nhận vài lựa chọn, ô chọn là đủ. |
| Xem trước tự tải khi chọn người hoặc lưu | Giữ nút Xem trước | Bớt một bước, không còn cảnh xem nhầm bản cũ. |
| Gọi là “Bảng theo dõi”, lối vào ở cuối trang Sức khỏe | Thêm mục thứ bảy; đặt nút trên đầu trang Sức khỏe | Menu đã đủ sáu mục; đầu trang dành cho Phiếu đi khám và Tải số đo. Người dùng đã đồng ý ngày 28/12/2026. |
| Báo ca của người khác bằng dải đỏ ở khung chung | Tự chuyển sang người đó; gộp mọi người vào một danh sách | Không đổi màn khi người dùng đang thao tác, mà vẫn không thể bỏ sót. |
| Việc đã làm đứng yên, thay bằng Hoàn tác | Ẩn sau vài giây; hỏi lại trước khi đánh dấu | Không việc nào đổi chỗ dưới ngón tay, không thêm bước. |
| Mốc “Quá giờ” tự động theo số lần trong ngày, gia đình chỉnh được từng lịch | Một mốc 30 phút cho tất cả; một mốc chung cho cả hồ sơ | Người dùng chọn hướng kết hợp. Căn cứ và giới hạn ở [chương 16](../../docs/16-moc-qua-gio.md). |
| Việc tối qua ở khung riêng, tới 12:00 | Trộn vào danh sách hôm nay; nhắc tới khi đánh dấu | Trộn vào dễ nhầm với liều tối nay cùng giờ; nhắc cả ngày thì thành nhiễu. |
| Nút Gọi ngay dưới tiêu đề chi tiết | Thanh Gọi dính đáy màn hình | Không che nội dung, không chồng lên thanh điều hướng. |
| Hai nấc “Đến giờ” rồi “Quá giờ” | Chỉ có “Quá giờ” | Mốc 2 giờ khá dài; vẫn cần phân biệt việc đã tới giờ với việc buổi chiều. |
| Ẩn múi giờ sau “Người này ở nước ngoài?” | Bỏ hẳn; đoán theo máy | Hiếm dùng nhưng sai giờ nhắc thuốc thì nguy hiểm. |
| Nút chữ “Hiện” trong ô mật khẩu | Biểu tượng con mắt | Chữ rõ hơn với người lớn tuổi. |
| Tab “Cài đặt”, nút “Áp dụng” | Giữ “Chính sách”, “Phát hành” | Từ quen thuộc hơn. |

## Kiểm chứng

- API **560/560**, web **476/476**, E2E **93/93** trên Chromium, Firefox, WebKit. Typecheck, build, đối chiếu OpenAPI đạt.
- Bộ test đổi theo bố cục mới. Hai tệp test của màn đã bỏ được thay bằng test cho ô số, Từng ngày, Nếu chưa ai nhận và tình trạng hệ thống.
- Chromium: 30 màn × 1366, 390, 320 px và 360 px chữ lớn (120 lượt) không có lỗi tràn ngang, tương phản, nút thấp hay chữ cắt trong phạm vi đo. Ở 1024 px chữ lớn, bảng từng lần đo, bảng người dùng và Nhật ký cuộn trong khung.
- Firefox và WebKit: đợt một 120 lượt; đợt hai đo lại các màn vừa đổi, 42 lượt. Không có lỗi đo được.
- Với AI và máy chủ thật, dữ liệu mô phỏng: hai câu hỏi gợi ý trả lời đúng dạng; lệnh ngưng thuốc và tăng liều bị từ chối, không ghi lịch nào.
- Lối vào Bảng theo dõi: bấm vào, quay lại và mục Sức khỏe sáng đúng ở 1366 và 390 px; đo lại 4 màn × 4 cỡ trên Chromium, 0 lỗi.
- Đợt ba, mã cuối: Chromium 30 màn × 4 cỡ, Firefox và WebKit 30 lượt mỗi loại, 0 lỗi đo được. Chạm đúp cách 0,35 giây ở Hôm nay và Lịch nhắc trên ba trình duyệt, kể cả khi máy tắt chuyển động: chỉ một việc được đánh dấu, hoàn tác được. Gỡ chốt thì test E2E mới hỏng.
- Mốc quá giờ: nâng cấp bản sao cơ sở dữ liệu cũ (17 migration, hai lịch) thì lịch giữ nguyên và dùng mốc tự động. Hai lịch cùng trễ 20 phút trên web và API thật: lịch đặt 15 phút hiện “Quá giờ”, lịch tự động hiện “Đến giờ”. 4 màn × 4 cỡ trên Chromium, 0 lỗi.
- Chạm thật bằng cảm ứng giả lập trên iPhone 13 (WebKit) và Pixel 7 (Chromium): đánh dấu, chạm đúp, hoàn tác việc tối qua; từ dải đỏ tới nút Gọi đúng số. Đo lại 148 lượt trên ba trình duyệt, 0 lỗi. Bộ test web cũng chạy với khung tối qua luôn bật để chắc buổi sáng không hỏng test khác.
- **Chưa kiểm:** điện thoại thật, trình đọc màn hình, người dùng thật. Chưa đo lại chất lượng trợ lý.
