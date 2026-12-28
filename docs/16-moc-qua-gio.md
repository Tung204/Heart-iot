# 16. Mốc “Quá giờ” của lịch nhắc

> Trạng thái: đã có trong mã (28/12/2026). Mốc mặc định dựa trên hướng dẫn cho bệnh viện, **chưa** được bác sĩ hoặc dược sĩ duyệt cho ứng dụng này.

## Nhãn này nói gì

**Quá giờ** nghĩa là đã quá mốc mà chưa ai đánh dấu, gia đình nên gọi hỏi. Nhãn **không** khuyên còn được uống thuốc hay phải bỏ liều; việc đó hỏi bác sĩ, dược sĩ hoặc xem tờ hướng dẫn.

## Quy tắc

| Lịch | Mốc tự động | Căn cứ |
|---|---|---|
| Một lần trong ngày | 2 giờ | ISMP: thuốc hằng ngày, hằng tuần, hằng tháng trong khoảng 2 giờ; NHS SPS: phần lớn thuốc trễ tới 2 giờ là chấp nhận được |
| Nhiều lần, cách nhau từ 4 giờ | 1 giờ | ISMP: dùng nhiều lần trong ngày nhưng không dày hơn mỗi 4 giờ |
| Có hai lần cách nhau dưới 4 giờ | 30 phút | ISMP: xếp vào nhóm cần đúng giờ |
| Gia đình tự đặt | 15, 30 phút, 1, 2 hoặc 4 giờ | ISMP: thuốc cần đúng giờ trong 30 phút; NICE QS164: levodopa trong 30 phút |

- Trước mốc, việc đã tới giờ có nhãn nhẹ **Đến giờ**.
- `overdueAfterMinutes` nằm trên từng lịch nhắc; `null` là tự động, API nhận 5–720 phút. Hàm `automaticOverdueMinutes` trong `packages/contracts` là nguồn duy nhất.
- Quy tắc áp dụng cho mọi loại việc. Với đi bộ hay đo chỉ số thì đây chỉ là mốc tiện dùng, không có căn cứ y khoa.
- AI không được tự chọn mốc: lược đồ lịch do AI đề xuất không có trường này.

## Vì sao không dùng một mốc 30 phút

Bản đầu của v19 dùng 30 phút cho mọi việc, là lựa chọn không có căn cứ. ISMP khảo sát gần 18.000 điều dưỡng và kết luận rằng bắt buộc 30 phút cho mọi thuốc là rủi ro, vì ít thuốc thật sự cần đúng giờ tới vậy. Báo quá sớm nhiều lần cũng dễ khiến gia đình bỏ qua nhãn.

## Giới hạn

- ISMP viết cho **bệnh viện**, không phải tại nhà, và nói rõ đây là đồng thuận chuyên gia, không phải thực hành đã được nghiên cứu khoa học chứng minh.
- Các nghiên cứu tuân thủ tại nhà không dùng chung một khoảng: có nghiên cứu lấy ±25% khoảng cách giữa hai liều, có nghiên cứu lấy 90 phút hoặc vài giờ. Mới đọc qua trích đoạn tìm kiếm, chưa đọc toàn văn, nên không dùng làm căn cứ.
- Việc sau khoảng 22:00 với mốc 2 giờ sẽ sang ngày mới trước khi tới mốc, nên chỉ có nhãn **Đến giờ**. Việc chưa làm vẫn nằm trong tổng hợp 7/30 ngày.

## Nguồn

1. ISMP (2011). *Acute Care Guidelines for Timely Administration of Scheduled Medications*. <https://www.ismp.org/sites/default/files/attachments/2018-02/tasm.pdf> — đã đọc bản gốc.
2. NHS Specialist Pharmacy Service. *Advising on missed or delayed doses of medicines*, cập nhật 04/03/2025. <https://sps.nhs.uk/articles/advising-on-missed-or-delayed-doses-of-medicines/> — đã đọc trang gốc.
3. NICE QS164 (2018). *Parkinson's disease*, Quality statement 4. <https://www.nice.org.uk/guidance/qs164/chapter/quality-statement-4-levodopa-in-hospital-or-a-care-home> — mới đọc trích đoạn.
