# v23 — Gọn các màn còn lại, đặt lịch tức thì

Ngày 29/12/2026, nhánh `v10-backend`. Mình tự soát các màn người dùng chưa chụp, theo đúng những điều đã bị chê ở v22: rối, để trống, câu thừa, thiếu thông minh. Dữ liệu tổng hợp. Đã commit trên `v10-backend`.

## Đã đổi

| Màn | Trước | Nay |
| --- | --- | --- |
| Trợ lý | Câu đơn giản cũng đợi AI, đo một lần 15,6 giây | Câu nói rõ việc và giờ được hiểu ngay, đo một lần 0,07 giây; AI hỏng vẫn đặt được |
| Tài khoản | Mọi form mở sẵn, cao 1706 px; máy khác chỉ ghi “Máy khác” | Vừa một màn 900 px; mỗi mục một dòng, form mở khi bấm; máy có tên “Chrome trên Windows” |
| Gia đình | 3 tab; ô chỉ mô tả chức năng | Bỏ tab; ô nói nhịp tim, ai xem cùng, vòng đeo ra sao |
| Sửa chữa | Trang riêng, form 7 ô | Nằm dưới vòng đeo; chọn vòng bị gì, đoán sẵn theo tình trạng, có cách thử trước |
| Thông báo | Bấm “Đánh dấu đã đọc” từng cái | Bấm dòng là mở đúng nơi và thành đã đọc; có nút đọc hết |
| Hôm nay | Sáng sớm biểu đồ và vận động trống | Cho xem hôm qua, ghi rõ là hôm qua |
| Sức khỏe | “Thời gian có số đo 54,5%” và câu miễn trừ | Số giờ có số đo; nhãn mô phỏng nhỏ cạnh ô chọn khoảng |

## Lỗi thật tìm ra

- Ô “thời gian có số đo” đếm theo số lần đo nên ghi 54,5% (khoảng 13 giờ), trong khi biểu đồ ngay dưới có số đo hơn 20 giờ. Nay tính theo khoảng trống.
- Danh sách máy đăng nhập không cho biết máy nào là máy lạ, và máy đang dùng không đứng đầu như chú thích trong mã.
- Nút đọc hết chỉ gửi những thông báo đang hiện, để thông báo vừa tới không bị đánh dấu nhầm.

## Quyết định

| Đã chọn | Phương án khác | Lý do |
| --- | --- | --- |
| Câu đơn giản hiểu bằng luật, chặt chẽ | Hạ mức suy nghĩ của AI cho mọi câu | Báo cáo v17: mức thấp lưu sai 5 ca. Luật chỉ nhận khi hiểu từng chữ, còn lại vẫn hỏi AI |
| “7 giờ” không nói sáng hay tối thì chuyển cho AI | Đoán là buổi sáng | Đoán sai là nhắc uống thuốc lệch 12 giờ |
| Chưa nói lặp thì chỉ đề xuất | Tạo luôn lịch hằng ngày | Giữ đúng quy tắc trợ lý đang dùng |
| Chỉ lưu tên trình duyệt và hệ điều hành | Lưu cả User-Agent, địa chỉ IP | Đủ để nhận ra máy lạ, bớt dữ liệu cá nhân |
| Việc sửa chữa nằm trong trang Vòng đeo | Giữ trang riêng | Bớt một tab và một danh sách nhiều người |
| Bỏ ô hạn xử lý khi báo hỏng | Giữ đủ ô | Có ô “Cần sửa gấp”; API vẫn nhận hạn |
| Sáng sớm xem hôm qua | Khung 24 giờ trượt | Giữ trục 0–24 giờ khớp với giờ nhắc |

## Kiểm chứng

- API **630/630**, web **516/516**, E2E **96/96** trên ba trình duyệt; typecheck, build API, OpenAPI đạt.
- Bộ hiểu câu: 11 câu mẫu đúng hoặc nhường đúng, 28 câu phải nhường AI đều nhường. Trên bộ 76 câu đánh giá, nó nhận 3 câu: 2 câu đúng đáp án, câu còn lại đã có lịch y hệt nên máy chủ chặn trùng lúc lưu.
- Chạy thật trên web đang mở: hai lần đo, đề xuất sau 65 và 42 ms, bấm tạo sau khoảng 0,13 giây, gỡ xong lịch mẫu còn nguyên; không lỗi 5xx.
- Một lượt chạy test API song song hỏng 5 ca ở `notifications-care` vì hai tiến trình tranh nhau thư mục tạm; chạy riêng và chạy lại toàn bộ với thư mục tạm tách nhau đều đạt.

## Chưa kiểm

- Đa số câu gõ tắt, không dấu vẫn qua AI nên vẫn chậm như cũ (khoảng 15 giây ở lần đo v22). Chưa đo lại bộ 76 câu với AI.
- Tên máy dựa vào thông tin trình duyệt tự khai, có thể sai hoặc bị giả; iPad có thể hiện là máy Mac.
- Cách thử trước khi báo hỏng là mẹo chung, chưa đối chiếu với vòng đeo thật.
- Điện thoại thật và trình đọc màn hình.

Ảnh: [Hôm nay](evidence/v23-gon-man-hinh/hom-nay.webp), [Tài khoản](evidence/v23-gon-man-hinh/tai-khoan.webp), [Gia đình](evidence/v23-gon-man-hinh/gia-dinh.webp), [Vòng đeo](evidence/v23-gon-man-hinh/vong-deo.webp), [Thông báo](evidence/v23-gon-man-hinh/thong-bao.webp), [Trợ lý](evidence/v23-gon-man-hinh/tro-ly.webp).
