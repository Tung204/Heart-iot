# Tổng quan và ý tưởng

## Bài toán

Người thân cần biết người cao tuổi có đang đeo thiết bị, dữ liệu có còn mới và một cảnh báo đã có ai xử lý hay chưa. Chỉ hiển thị số nhịp tim và gửi thông báo chưa giải quyết được việc mất kết nối, báo động giả hoặc không ai nhận trách nhiệm.

**Hướng đề xuất:** một hệ thống theo dõi tại nhà, lấy vòng đời cảnh báo và chất lượng dữ liệu làm trung tâm. Thiết bị ghi nhận nhịp tim, vận động và dấu hiệu nghi té ngã; người dùng có thể hủy báo nhầm; người thân xem tình trạng và xác nhận đang hỗ trợ. AI giúp đọc dữ liệu đã ghi nhận.

Đối tượng đầu tiên là một người được theo dõi và một số người thân được cấp quyền. Đây là phạm vi prototype học thuật; số người dùng thực tế và mô hình triển khai cần xác định sau.

## Nguồn yêu cầu và phần phát triển thêm

Đề cương gốc yêu cầu IoT, nhịp tim, bước chân/mức vận động, phát hiện té ngã, web/app có tài khoản, chia sẻ người thân, admin và trợ lý AI. Bản này bổ sung đề xuất: trạng thái dữ liệu cũ, quyền chia sẻ có thể thu hồi, xác nhận xử lý cảnh báo, chống gửi trùng, simulator và phép đo đánh giá.

Không tự bổ sung SpO₂, huyết áp, ECG, gọi cấp cứu tự động, loa phát giọng nói trên thiết bị đeo hoặc ứng dụng native vào MVP ban đầu tại nhà. Thiết bị đeo giữ thiết kế tối giản để tránh to và cồng kềnh; mọi xử lý trợ lý AI đặt ở phía server/web. Nếu cần thêm phần cứng mới, phải xem tác động đến cảm biến, kích thước, nguồn, dữ liệu và thời gian. Riêng **các hạng mục mở rộng người dùng bổ sung ngày 18/11/2026 (`FR-15`–`FR-23`)** — gồm tiện ích chăm sóc tại nhà, 4 nâng cấp trợ lý AI trên web và nhánh theo dõi ngoài nhà GPS + SIM 4G — được xếp vào giai đoạn phát triển tiếp theo trong [yêu cầu](02-yeu-cau-va-pham-vi.md), đã triển khai từng phần trên web/backend; firmware và nhánh GPS + SIM 4G chưa có. Trạng thái từng yêu cầu được ghi riêng, không coi cả nhóm đã hoàn tất.

## So sánh hướng sản phẩm

| Hướng | Giá trị | Khó khăn cần chứng minh | Đánh giá cho đồ án |
| --- | --- | --- | --- |
| Một thiết bị đeo cổ tay + Wi-Fi + web | Ít thành phần, dễ thao tác, có thể đo PPG tại vị trí đeo | Nhiễu vận động; cử động tay dễ tạo báo ngã giả; tiêu thụ pin Wi-Fi | Ứng viên khảo sát, chưa chốt hình dạng |
| IMU đeo thân/thắt lưng + đo nhịp tim theo phiên | Tách bài toán chuyển động và đo quang học; dễ so sánh vị trí | Hai thao tác/thiết bị; không được mô tả là đo nhịp tim liên tục | Phương án dự phòng có thể kiểm chứng trên bàn |
| BLE qua điện thoại hoặc thiết bị có kết nối di động | Có khả năng theo dõi ngoài nhà | Gateway, ứng dụng nền, vùng phủ, SIM và pin | Mở rộng sau prototype Wi-Fi |

Đề xuất bắt đầu bằng **prototype trên bàn, rồi khảo sát vị trí đeo**. Một MAX30102 gắn trên mạch thử không chứng minh được nhịp tim ổn định khi đeo và đi lại. Thuật toán IMU được thử ở thắt lưng cũng không mặc nhiên đúng cho cổ tay.

## Ý tưởng tạo khác biệt có thể đánh giá

1. **Cảnh báo có vòng đời:** nghi ngã → cửa sổ hủy → xác nhận từ thiết bị → gửi cảnh báo → người thân xác nhận → kết thúc có lý do. Có lịch sử thao tác và thông báo tới muộn.
2. **Dữ liệu biết chất lượng:** hiển thị rõ `valid`, `poor_signal`, `not_worn`, dữ liệu cũ và thiết bị offline. Không vẽ tiếp một đường đo như thể vẫn đang nhận dữ liệu.
3. **AI có bằng chứng:** mỗi tóm tắt chỉ rõ khoảng dữ liệu và phần bị thiếu; giải thích kiến thức chung phải có nguồn đã duyệt. Không để AI tự quyết định có gửi cảnh báo hay không.

## Kịch bản demo đề xuất

### Hướng phát triển từ hiện trạng ngày 25/11/2026

**Đề xuất trọng tâm: hoàn thiện vòng chăm sóc có thể kiểm chứng.** Sản phẩm giúp gia đình biết hôm nay cần làm gì, việc nào đã được ghi nhận và cảnh báo nào đang có người hỗ trợ. Ba hướng dưới đây nối tiếp nền tảng hiện có; chưa phải thứ tự triển khai đã được người dùng hoặc giảng viên chốt. Kế hoạch có trạng thái tiếp tục nằm ở Obsidian.

| Hướng | Giá trị người dùng | Nền tảng đã có trong repository | Phần phát triển tiếp và cách chứng minh |
| --- | --- | --- | --- |
| **Trợ lý biến yêu cầu thành lịch chăm sóc** | Nhập “nhắc tôi đi bộ lúc 8h thứ 2 đến thứ 6 trong 1 tuần”, xem ngày/giờ cụ thể rồi xác nhận | Backend nháp/preview/confirm, sửa/hủy nháp, lịch nhắc và tổng hợp 7/30 ngày; parser v3 bổ sung thời hạn ngày/tuần; giao diện đã duyệt trên màn chính có tiêu đề, múi giờ, thứ và khoảng ngày, đã kiểm retry/hết hạn/đổi hồ sơ/quyền | Đánh giá tỷ lệ diễn giải đúng trên tập câu có đáp án, tách khỏi tỷ lệ tạo lịch thành công; kiểm tiếp khả dụng với người dùng thật |
| **Cảnh báo có người nhận trách nhiệm** | Người thân thấy cảnh báo, nhận hỗ trợ và biết khi nào chưa có ai phản hồi | Vòng đời incident, nhận xử lý, outbox, chính sách leo thang; nền tảng Web Push sau cờ | Hoàn thiện service worker/đăng ký nhận thông báo và kiểm trình duyệt thật. Demo gửi trùng, mất mạng, thu hồi quyền và dừng leo thang sau khi nhận xử lý. Ghi riêng thời điểm xếp hàng, gửi và người dùng xác nhận; không coi transport gửi thành công là bằng chứng người thân đã đọc |
| **Bộ thử nghiệm thiết bị có thể phát lại** | Chứng minh hệ thống xử lý đúng khi dữ liệu xấu hoặc mạng gián đoạn | Simulator, contract ingest/ACK, trạng thái chất lượng dữ liệu và cách ly | Tạo tập kịch bản có nhãn cho hoạt động thường ngày/nghi ngã, replay cùng dữ liệu qua simulator rồi firmware theo contract. Ghi phiên bản cảm biến, vị trí đeo, thuật toán và điều kiện; đo báo nhầm/bỏ sót, độ trễ, pin bằng thiết bị thực. Không suy ra độ chính xác cảm biến từ test backend |

**Phần triển khai trong lượt 25/11/2026:** backend FR-21 hiểu “trong N ngày/tuần”, tính cả ngày bắt đầu theo múi giờ hồ sơ; sửa ánh xạ thứ trong tiếng Việt sang ISO weekday. Giao diện `/app` và `/app/assistant` có tạo/sửa/xác nhận/hủy và khôi phục nháp; confirm bắt buộc digest đã xem để chặn nội dung cũ. Chỉ tạo nháp, chủ hồ sơ phải xác nhận mới ghi lịch. Đây là parser rule-based, chưa phải LLM tự thực thi; preview đã kiểm với API thật/PGlite tổng hợp trên desktop và mobile; người dùng đã duyệt và luồng đã được đưa vào màn chính ngày 25/11/2026. Đây là thay đổi mã cục bộ, chưa deploy hoặc nghiệm thu với giảng viên. Chi tiết hành vi ở [trợ lý AI](07-tro-ly-ai.md), bằng chứng ở [báo cáo FR-21](../reports/qa/v11a-assistant-actions.md).

Kịch bản chăm sóc đề xuất dùng dữ liệu tổng hợp: tạo nháp lịch một tuần → đổi giờ trên preview → xác nhận hai lần nhưng chỉ có một lịch → ghi nhận một lần thực hiện và một lần bỏ qua → xem tổng hợp 7 ngày. Trường hợp không có ghi nhận phải hiển thị “chưa ghi nhận”, không suy diễn người dùng đã bỏ thuốc hoặc không vận động. Các quy tắc chủ động dùng schema/version/validation hiện có; không mã hóa cứng lịch sinh hoạt vào giao diện.

### Kịch bản cảnh báo và mất kết nối

Người thân được mời vào hồ sơ theo dõi và xem dữ liệu tổng hợp từ simulator. Một sự kiện nghi ngã xuất hiện; lần đầu được hủy trên thiết bị giả lập, lần sau hết cửa sổ hủy và tạo cảnh báo. Người thân nhận cảnh báo trên dashboard, xác nhận đang xử lý, rồi đóng với kết quả “báo nhầm” hoặc “đã hỗ trợ”.

Sau đó mô phỏng mất mạng, gửi lại cùng sự kiện, thu hồi quyền chia sẻ và một ngày thiếu dữ liệu. Hệ thống phải giữ đúng số cảnh báo, chặn quyền đã thu hồi, và AI nói rõ dữ liệu thiếu. Khi thay simulator bằng phần cứng, giữ nguyên hợp đồng dữ liệu.

## Giới hạn đã biết

Wi-Fi chỉ phục vụ vùng có mạng đã cấu hình. Cảnh báo tại chỗ có thể hoạt động khi mất mạng, nhưng báo từ xa cần đường truyền. Nhịp tim là dữ liệu cảm biến cần đối chiếu, không phải chẩn đoán. Chưa có ngân sách, thời lượng pin, độ chính xác hoặc biểu mẫu trường để cam kết.

Chi tiết phạm vi ở [yêu cầu](02-yeu-cau-va-pham-vi.md); các lựa chọn chưa chốt ở [quyết định dự thảo](decisions/0001-dinh-huong-prototype.md).
