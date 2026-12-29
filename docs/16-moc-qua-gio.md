# 16. Mốc “Quá giờ” của lịch nhắc

> Trạng thái: đã có trong mã (28/12/2026). Mốc mặc định dựa trên hướng dẫn cho bệnh viện, **chưa** được bác sĩ hoặc dược sĩ duyệt cho ứng dụng này.

## Nhãn này nói gì

**Quá giờ** nghĩa là đã quá mốc mà chưa ai đánh dấu, gia đình nên gọi hỏi. Nhãn **không** khuyên còn được uống thuốc hay phải bỏ liều; việc đó hỏi bác sĩ, dược sĩ hoặc xem tờ hướng dẫn.

## Quy tắc

| Lịch | Mốc tự động | Căn cứ |
|---|---|---|
| Một lần trong ngày | 2 giờ | ISMP: thuốc hằng ngày, hằng tuần, hằng tháng trong khoảng 2 giờ; NHS SPS: phần lớn thuốc trễ tới 2 giờ là chấp nhận được; nghiên cứu hộp thuốc điện tử tại nhà cũng tính đúng giờ là tới 2 giờ sau giờ hẹn |
| Nhiều lần, cách nhau từ 4 giờ | 1 giờ | ISMP: dùng nhiều lần trong ngày nhưng không dày hơn mỗi 4 giờ |
| Có hai lần cách nhau dưới 4 giờ | 30 phút | ISMP: xếp vào nhóm cần đúng giờ |
| Gia đình tự đặt | 15, 30 phút, 1, 2 hoặc 4 giờ | ISMP: thuốc cần đúng giờ trong 30 phút; NICE QS164: levodopa trong 30 phút |

- Trước mốc, việc đã tới giờ có nhãn nhẹ **Đến giờ**.
- `overdueAfterMinutes` nằm trên từng lịch nhắc; `null` là tự động, API nhận 5–720 phút. Hàm `automaticOverdueMinutes` trong `packages/contracts` là nguồn duy nhất.
- Quy tắc áp dụng cho mọi loại việc. Với đi bộ hay đo chỉ số thì đây chỉ là mốc tiện dùng, không có căn cứ y khoa.
- AI không được tự chọn mốc: lược đồ lịch do AI đề xuất không có trường này.

## Việc buổi tối

Danh sách việc hôm nay sang trang lúc nửa đêm, nên liều 22:30 với mốc 2 giờ từng không bao giờ báo quá giờ. Nay việc từ 18:00 hôm trước chưa đánh dấu hiện trong khung **Tối qua chưa đánh dấu** ở Hôm nay và Lịch nhắc, từ nửa đêm tới 12:00 trưa. Đánh dấu ghi vào đúng ngày hôm trước. Sau trưa, việc đó chỉ còn trong tổng hợp 7/30 ngày.

Khung có câu “Nếu quên uống, đừng uống gấp đôi. Hỏi bác sĩ hoặc dược sĩ.”, theo NHS SPS: không uống gấp đôi để bù liều quên, trừ khi người kê đơn dặn.

Buổi tối đáng chú ý vì dễ quên hơn buổi sáng:

| Nghiên cứu | Người tham gia | Sáng | Tối |
|---|---|---|---|
| Hộp thuốc điện tử (PMC2911441) | 38 người, trung bình 82 tuổi, sống độc lập; viên vitamin C hai lần/ngày trong 5 tuần | 78,3% đúng giờ | 67,4% đúng giờ |
| Lọ thuốc điện tử (Ann Behav Med 55(3):280) | 51 người đái tháo đường típ 2, 30–70 tuổi, khoảng một tháng | quên trung bình 3,96 viên | quên trung bình 5,27 viên (p = 0,02) |

Mốc 18:00 và 12:00 là lựa chọn thiết kế, không lấy từ nghiên cứu.

## Vì sao không dùng một mốc 30 phút

Bản đầu của v19 dùng 30 phút cho mọi việc, là lựa chọn không có căn cứ. ISMP khảo sát gần 18.000 điều dưỡng và kết luận rằng bắt buộc 30 phút cho mọi thuốc là rủi ro, vì ít thuốc thật sự cần đúng giờ tới vậy. Báo quá sớm nhiều lần cũng dễ khiến gia đình bỏ qua nhãn.

## Giới hạn

- ISMP viết cho **bệnh viện**, không phải tại nhà, và nói rõ đây là đồng thuận chuyên gia, không phải thực hành đã được nghiên cứu khoa học chứng minh.
- Các nghiên cứu tại nhà không dùng chung một khoảng: nghiên cứu hộp thuốc tính từ 1 giờ trước tới 2 giờ sau, nghiên cứu khác lấy ±25% khoảng cách giữa hai liều. Nghiên cứu hộp thuốc cho 2 giờ cả với lịch hai lần/ngày, rộng hơn mốc 1 giờ ở đây; ứng dụng chọn mốc chặt hơn của ISMP và để gia đình nới ra khi cần.
- Hai nghiên cứu ở trên có mẫu nhỏ và đo lúc mở hộp, không đo việc uống. Nghiên cứu thứ hai không phải riêng người cao tuổi.

## Nguồn

1. ISMP (2011). *Acute Care Guidelines for Timely Administration of Scheduled Medications*. <https://www.ismp.org/sites/default/files/attachments/2018-02/tasm.pdf> — đã đọc bản gốc.
2. NHS Specialist Pharmacy Service. *Advising on missed or delayed doses of medicines*, cập nhật 04/03/2025. <https://sps.nhs.uk/articles/advising-on-missed-or-delayed-doses-of-medicines/> — đã đọc trang gốc.
3. NICE QS164 (2018). *Parkinson's disease*, Quality statement 4. <https://www.nice.org.uk/guidance/qs164/chapter/quality-statement-4-levodopa-in-hospital-or-a-care-home> — trang chặn truy cập tự động, mới đọc trích đoạn.
4. *An Electronic Pillbox for Continuous Monitoring of Medication Adherence*. <https://pmc.ncbi.nlm.nih.gov/articles/PMC2911441/> — đã đọc toàn văn qua công cụ tóm tắt.
5. *Time-of-Day Differences in Treatment-Related Habit Strength and Adherence*, Annals of Behavioral Medicine 55(3):280. <https://academic.oup.com/abm/article/55/3/280/5857734> — đã đọc toàn văn qua công cụ tóm tắt.
