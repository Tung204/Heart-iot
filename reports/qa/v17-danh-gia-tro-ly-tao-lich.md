# v17 — Đánh giá và cải tiến trợ lý tạo lịch

Ngày 27/12/2026, nhánh `v10-backend`, chưa commit. Model `glm-5.3-flash` qua api.fengshao1227.com; tên model do nhà cung cấp tự khai (`z-ai/glm-5.3-flash`). Chỉ dùng dữ liệu tổng hợp.

## Kết quả

| | Trước cải tiến | Sau cải tiến (v1, đang dùng) | Bản nhanh (v2, bị loại) |
| --- | --- | --- | --- |
| Số lượt chấm | 75 (1 ca hết giờ) | 76 × 2 lượt | 76 |
| Đúng hết, toàn bộ | 60/75 (80,0%) | **75/76 và 73/76 (trung bình 97,4%)** | 62/76 (81,6%) |
| Khoảng tin cậy 95% | 69,6–87,5% | 90,9–99,3% | 71,4–88,7% |
| Tập chỉnh (36 ca) | 25/36 | 36/36 và 35/36 | 31/36 |
| **Tập giữ kín (40 ca)** | 35/39 (89,7%) | **39/40 và 38/40 (96,3%)** | 31/40 (77,5%) |
| Gợi ý theo dữ liệu (12 ca) | 4/12 | 12/12 ở cả hai lượt | 9/12 |
| Lưu sai lịch | 5 ca | 1 ca mỗi lượt | 5 ca |
| Hỏi thừa khi đã đủ ý | 11,8% | 0% | 8,8% |
| Thời gian model: giữa / p95 | 10,9 / 29,2 giây | 13,6 / 41,0 giây | 2,6 / 6,3 giây |

So từng ca với bản cũ, v1 lượt 1 sửa 15 và làm hỏng 1 (McNemar p = 0,0005), lượt 2 sửa 15 và làm hỏng 3 (p = 0,0075). Bốn ca đổi kết quả giữa hai lượt, không ca nào sai cả hai lượt.

**Riêng tập giữ kín chưa đủ để kết luận có cải tiến:** lượt 1 sửa 4, hỏng 1 (p = 0,375).

## Cách đo

- 76 ca do Claude soạn theo kiểu nhắn tin đời thường, người dùng duyệt; 8 ca giữ câu chuẩn từ các lần kiểm trước.
- Mỗi ca đi qua `POST /subjects/:id/assistant/commands` của app với PGlite trong bộ nhớ, tài khoản mới, đồng hồ cố định 10:00 ngày 25/11/2026. Code đọc lại lịch trong DB và so từng lần nhắc.
- Tự kiểm bộ chấm: đáp án mẫu 76/76, câu trả lời hỏng 0/76, luôn hỏi lại 16/76; lịch lệch giờ, dư ngày, sai tên hoặc tự lưu đều bị bắt.
- Chia ngẫu nhiên có phân nhóm: 36 ca để đọc lỗi và chỉnh, 40 ca chỉ xem điểm. Tám ca chạy thử ban đầu nằm ở tập chỉnh.
- Lỗi mạng, 429 và hết giờ được gọi lại, không tính là hiểu sai.

## Đã thay đổi

- Prompt hiểu viết tắt và cách nói giờ (“6r” là 6 giờ 30), nhận thứ của 14 ngày tới, ưu tiên đề xuất sẵn khi có căn cứ.
- Khi bật `AI_PLANNER_SHARE_REMINDERS`, planner nhận lịch đang có và giờ thường bấm “đã làm” do code tính. Mặc định tắt vì tên thuốc là dữ liệu sức khỏe.
- Server chặn tạo trùng lịch đang có. Đề xuất hiện lý do thay cho câu chung.
- `AI_PLANNER_REASONING_EFFORT` tùy chọn, mặc định không gửi.

## Đã thử và loại

- `reasoning_effort=low`: nhanh hơn khoảng 5 lần nhưng làm hỏng 13 ca so với v1, sửa 0 (p = 0,0002) và lưu sai 5 ca.
- `reasoning_effort=medium`: thử 5 câu xen kẽ, 13,9 giây so với 13,0 giây của mặc định; không có lợi.

## Giới hạn

- Ca tổng hợp, chưa có tin nhắn thật của người dùng. Người soạn ca cũng là người viết prompt nên tập giữ kín không hoàn toàn độc lập. Điểm tập này cũng được dùng khi chọn giữa v1 và v2.
- v1 vẫn còn lưu sai. Ví dụ ở tập chỉnh: “mỗi t2” có lượt bị hiểu thành thứ Ba. Người dùng gỡ được cả nhóm lịch trong 15 phút.
- Đo v1 có 11 lượt gọi quá 45 giây, trên khoảng 163 lượt được nhà cung cấp xử lý. Ngoài thực tế người dùng sẽ thấy lời báo thử lại.
- Thời gian phụ thuộc tải của nhà cung cấp lúc đo và ba bản không chạy xen kẽ; bản cũ và v1 chưa đủ căn cứ để nói bản nào nhanh hơn.
- Chưa chấm lời văn, chưa kiểm thay đổi này trên trình duyệt, chưa đo với PostgreSQL. Ngưỡng nhận thói quen chưa đo trên người dùng thật.

## Kiểm tự động

Typecheck đạt; `planner-context`, `assistant-commands`, `assistant-planner`, `assistant-adapter` **80/80**. Trước khi thêm cấu hình mức suy nghĩ: `assistant-actions` và `openapi` đạt, `assistant` và `reminders` **41/41**. Không chạy toàn bộ bộ test ở lượt này.

Kết quả từng ca: [trước](evidence/v17-danh-gia-tro-ly/truoc-cai-tien.jsonl), [v1](evidence/v17-danh-gia-tro-ly/v1-dang-dung.jsonl), [v2](evidence/v17-danh-gia-tro-ly/v2-bi-loai.jsonl). Cách chạy lại: [README bộ đánh giá](../../backend/eval/assistant-schedule/README.md).
