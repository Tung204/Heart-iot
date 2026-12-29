# v24 — Hỏi cách chăm sóc, trả lời có nguồn (FR-23)

Ngày 29/12/2026, nhánh `v10-backend`. Dữ liệu tổng hợp. Đã commit trên `v10-backend`.

## Vì sao làm

Trước đó trợ lý từ chối mọi câu hỏi cách chăm sóc. Thử thật trên bản cũ: “Cách phòng ngã trong nhà” chờ 4,7 giây rồi trả lời “nằm ngoài dữ liệu theo dõi”. Đây là yêu cầu FR-23, chưa làm từ 18/11/2026.

## Đã làm

- 14 hướng dẫn soạn sẵn, mỗi mục có nguồn. Thẻ trả lời có nút **Gọi 115** khi cần, các bước, điều nên tránh, liên kết nguồn.
- Câu quen thuộc được chọn bằng luật; câu lạ thì AI chọn mã mục trong danh sách. **AI không viết lời khuyên nào.**
- Không có mục phù hợp thì nói thẳng là chưa có hướng dẫn.
- Trang cảnh báo nghi ngã có khung **Nếu đúng là bị ngã**, không cần AI.
- Sửa kèm: khung chat tự cuộn xuống cuối, che câu gọi 115 trên điện thoại; Hôm nay không còn báo nhầm “chưa đo” trong lúc đang tải hôm qua; Gia đình có hai người thì ô xếp dọc, không lẻ.

## Nguồn

Đã mở và đối chiếu từng trang ngày 29/12/2026. Ngày trong ngoặc là ngày trang ghi xem lại hoặc cập nhật.

| Hướng dẫn | Nguồn |
| --- | --- |
| Người thân vừa bị ngã | [NHS](https://www.nhs.uk/conditions/falls/) (2025-03-06), [CDC](https://www.cdc.gov/falls/data-research/facts-stats/index.html) (2026-09-08) |
| Nghi đột quỵ | [Bệnh viện Bạch Mai](https://bachmai.gov.vn/bai-viet/so-cuu-dot-quy-tai-nha-nhung-thao-tac-%E2%80%9Csong-con%E2%80%9D-ban-can-biet?id=66dbd998-49e4-4350-b1c7-042985aa42e0) (2026-01-08), [CDC](https://www.cdc.gov/stroke/signs-symptoms/index.html) (2026-12-15) |
| Đau ngực, khó thở | [CDC](https://www.cdc.gov/heart-disease/about/heart-attack.html) (2024-10-24) |
| Quên uống thuốc | [MedlinePlus](https://medlineplus.gov/ency/patientinstructions/000613.htm) (2026-07-15), [NHS](https://www.nhs.uk/medicines/antibiotics/) (2022-11-11) |
| Phòng ngã trong nhà | [MedlinePlus](https://medlineplus.gov/ency/patientinstructions/000052.htm) (2026-04-09), [CDC](https://www.cdc.gov/falls/prevention/index.html) (2026-01-27), [Bệnh viện Nguyễn Tri Phương](https://bvnguyentriphuong.com.vn/lao-khoa/phong-te-nga-cho-nguoi-cao-tuoi) (không ghi ngày) |
| Uống nhiều loại thuốc | [MedlinePlus](https://medlineplus.gov/ency/patientinstructions/000883.htm) (2026-07-22), [MedlinePlus](https://medlineplus.gov/ency/patientinstructions/000613.htm) (2026-07-15) |
| Cất giữ thuốc | [MedlinePlus](https://medlineplus.gov/ency/patientinstructions/000534.htm) (2026-01-14) |
| Đo huyết áp tại nhà | [CDC](https://www.cdc.gov/high-blood-pressure/measure/index.html) (2026-10-13) |
| Nhịp tim lúc nghỉ | [Hội Tim mạch Hoa Kỳ](https://www.heart.org/en/health-topics/high-blood-pressure/the-facts-about-high-blood-pressure/all-about-heart-rate-pulse) (2024-05-13) |
| Chóng mặt khi đứng dậy | [NHS](https://www.nhs.uk/conditions/low-blood-pressure-hypotension/) (2023-07-11) |
| Uống đủ nước | [NHS](https://www.nhs.uk/conditions/dehydration/) (2026-05-01) |
| Mệt vì nắng nóng | [NHS](https://www.nhs.uk/conditions/heat-exhaustion-heatstroke/) (2026-05-28) |
| Ngủ ngon hơn | [CDC](https://www.cdc.gov/sleep/about/index.html) (2024-05-15) |
| Vận động cho người từ 65 tuổi | [CDC](https://www.cdc.gov/physical-activity-basics/guidelines/older-adults.html) (2025-12-04) |

Số cấp cứu 999/911 trong nguồn nước ngoài đổi thành 115. Trang NHS về quên thuốc viết cho kháng sinh nên chỉ lấy ý “không uống gấp đôi để bù”, còn lại hướng về tờ hướng dẫn và dược sĩ.

## Quyết định

| Đã chọn | Phương án khác | Lý do |
| --- | --- | --- |
| Nội dung soạn sẵn, AI chỉ chọn mục | AI đọc tài liệu rồi tự viết câu trả lời | Lời khuyên sức khỏe sai có thể gây hại; cách này không thể bịa |
| Thư viện nằm trong mã nguồn | Bảng `care_documents` có người duyệt, như kế hoạch cũ | 14 mục chưa cần màn quản lý; sửa nội dung có lịch sử Git và test |
| Vừa ngã, đột quỵ, đau ngực, quên thuốc đứng trước bước từ chối câu y khoa | Từ chối như câu chẩn đoán | Người hỏi có thể đang cần ngay; nội dung chỉ là gọi 115 hoặc hỏi dược sĩ |
| SOS không kèm hướng dẫn ngã | Hiện cho mọi cảnh báo | Chưa biết người đeo gặp chuyện gì |

## Kiểm chứng

- API **678/678**, web **523/523**, E2E **99/99** trên ba trình duyệt; build web/API, OpenAPI đạt.
- Bộ câu tự động: 28 câu vào đúng hướng dẫn, 13 câu hỏi số liệu hoặc xin dự đoán không bị nhầm sang hướng dẫn, 5 câu lạ được chuyển cho AI chọn.
- Thử 6 câu với AI thật: 2 câu khớp hoặc bị chặn bằng luật trả lời trong 0,1 giây, 3 câu AI chọn hoặc từ chối đúng trong 1,3–2,7 giây, 1 câu (“lẫn thuốc”) bị hiểu thành hỏi số liệu; đã sửa luật, thêm vào bộ kiểm và thử lại đúng trên máy chủ đang chạy.

## Chưa kiểm

- **Chưa có bác sĩ, điều dưỡng hay dược sĩ nào duyệt nội dung.** Nên nhờ người có chuyên môn đọc 14 mục trước khi bảo vệ.
- Trang của Viện Lão khoa Quốc gia Mỹ và WHO chặn công cụ tự động nên không dùng.
- Người chưa được cho hỏi trợ lý vẫn thấy hướng dẫn ngã ở trang cảnh báo, nhưng không hỏi được các mục khác.
- Điện thoại thật và trình đọc màn hình.

Ảnh: [câu trả lời](evidence/v24-huong-dan-cham-soc/tro-ly.webp), [điện thoại](evidence/v24-huong-dan-cham-soc/dien-thoai.webp), [cảnh báo](evidence/v24-huong-dan-cham-soc/canh-bao.webp).
