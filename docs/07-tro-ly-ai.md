# Trợ lý AI

> **Baseline v0.1 — AI đọc và tóm tắt:** đây là phạm vi thiết kế ban đầu. Người dùng đã yêu cầu AI thực thi nghiệp vụ và tự chạy trong phạm vi được giao; xem [chương 11](11-nen-tang-ai-va-cau-hinh-dong.md). Phần **AI vận hành dài hạn** (general planner/tool registry/scheduler/RAG) chưa triển khai; planner lịch nhắc giới hạn đã có preview riêng bên dưới. Các nguyên tắc kiểm quyền, dẫn nguồn và cảnh báo độc lập tiếp tục được giữ.

**Sửa 27/12/2026 (v15):**

- Người chưa được chia sẻ cảnh báo thì cảnh báo và việc bảo trì **không được đọc, không gửi cho model, không có trong nguồn**; câu trả lời nói “chưa được chia sẻ”. Mục cảnh báo do model tự viết trong trường hợp này bị bỏ.
- Cảnh báo cũ còn mở nhưng nằm ngoài khoảng hỏi vẫn được nêu, để câu “có cảnh báo nào chưa ai xử lý không?” không bỏ sót.
- `AI_TIMEOUT_MS` nay có tác dụng thật; trước đó mã viết cứng 10 giây.
- Hỏi đáp đã thử với AI thật tối 27/12/2026 (4 câu, dữ liệu mô phỏng): đúng số liệu gốc, không kết luận y khoa. Hỏi phần chưa được chia sẻ thì trả lời cố định, không gọi AI. API tóm tắt: AI chỉ viết chữ, bảng số do máy chủ điền; còn sát giới hạn thời gian ([báo cáo v16](../reports/qa/v16-sua-quyen-nguoi-than.md)).

**Sửa 27/12/2026 (v14):**

- Trợ lý hiểu khoảng thời gian trong câu hỏi (hôm nay, hôm qua, đêm qua, N ngày/tuần, tháng này; tối đa 30 ngày) và luôn nói câu trả lời thuộc khoảng nào. Trước đó mọi câu đều bị trả số 7 ngày.
- Trả lời được lịch nhắc: "Hôm nay bà uống thuốc chưa?". Chỉ từ chối khi người hỏi muốn chẩn đoán, chọn thuốc, đổi liều hoặc dự đoán, không từ chối chỉ vì có chữ "thuốc".
- Chưa cấu hình AI hoặc AI lỗi thì vẫn trả lời đúng điều được hỏi bằng số liệu, không trả ngõ cụt.
- Câu model kết luận "bình thường/ổn định" bị bỏ hẳn.
- Dữ liệu gửi model khi hỏi: câu hỏi, số liệu gộp, **tiêu đề và giờ lịch nhắc** của ngày được hỏi (người dùng tự nhập, có thể chứa tên thuốc), tiêu đề việc bảo trì. Không gửi tên, email hay số đo thô.
- Đặt lịch bằng lời đã vào trang Trợ lý chính, xem [docs/15](15-tu-dong-tao-lich.md).

**Trạng thái 26/11/2026:** đã có `GET /subjects/:id/assistant/summary` và `POST /subjects/:id/assistant/ask` trên aggregate đã kiểm quyền, adapter OpenAI-compatible tùy chọn và **fallback template xác định**; **FR-21** cho nháp lịch nhắc/việc bảo trì có preview/confirm. Giao diện rule-based đã được duyệt và áp dụng vào `/app`/`/app/assistant` ngày 25/11. **Planner nhiều lượt dùng DeepSeek đã kiểm 6 tình huống thật; command tự tạo nhóm lịch đã kiểm 8 phép kiểm (6 lượt model). Cả hai UI mới đang ở DEV preview chờ duyệt**, chưa thay luồng chính. Web có hai chế độ Đặt lịch nhắc/Hỏi dữ liệu; Sức khỏe ở `/app/overview`; cảnh báo có route riêng và độc lập AI. Chưa có RAG, toggle tắt AI trên UI hoặc runtime AI tự chạy tool; chưa đánh giá provider thật riêng cho summary/ask.

## Trải nghiệm trợ lý hiện tại

- **Mặc định:** `/app` là Hôm nay; trợ lý có hai chế độ do người dùng chọn. Chủ hồ sơ mặc định Đặt lịch nhắc; người chăm sóc mặc định Hỏi dữ liệu, với 3 gợi ý chỉ điền câu hỏi khi bấm. Sức khỏe chi tiết ở `/app/overview`; cảnh báo vẫn có route riêng và không phụ thuộc AI.
- **Không chiếm màn đầu:** không còn bản tin, 4 chỉ số, cột bối cảnh hay `DataQualityPanel` trên Hôm nay. Câu trả lời chỉ xuất hiện sau câu hỏi đầu tiên; hội thoại nhiều lượt giữ trong phiên, nháp lịch còn hạn được khôi phục từ server.
- **Lịch sử (v25, 29/12/2026):** lượt hỏi và lượt đặt lịch được lưu theo cuộc trò chuyện. Đọc lại cần đúng quyền như lúc hỏi (`canViewMeasurements` và `canViewAi`); mất quyền thì không mở được nhưng vẫn xóa được. Không ai xem được cuộc của người khác, kể cả chủ hồ sơ. Lịch sử **không** gửi thêm cho nhà cung cấp AI: mỗi câu hỏi số liệu vẫn độc lập, câu đặt lịch chỉ kèm phần đang nói dở. Lưu hỏng không làm mất câu trả lời.
- **Hội thoại:** câu hỏi và câu trả lời nối tiếp; composer nằm ngay dưới thẻ trạng thái, trên bottom-nav ở mobile. Câu trả lời vẫn đi qua API đã kiểm quyền, có nguồn/chất lượng dữ liệu/disclaimer trong nội dung.
- **Quyền là tín hiệu:** thiếu `canViewMeasurements` thì ô hỏi hiện trạng thái quyền, không mời thử lại vô ích; thiếu `canReceiveAlerts` thì không tải cảnh báo. Không biến 403 thành “chưa có cảnh báo mở”.
- **Quyền:** thiếu `canViewMeasurements` → 403 hiển thị trạng thái “Chủ hồ sơ không chia sẻ số đo”, khóa gửi câu hỏi và không mời thử lại vô ích. Thiếu `canReceiveAlerts` → không gọi API cảnh báo.
- **Cô lập hồ sơ:** đổi hồ sơ làm reset thread/câu hỏi/lỗi; phản hồi muộn của hồ sơ cũ bị bỏ. Có test cho cả hai trường hợp.
- **Hành động (FR-21 backend, 21–22/11/2026):** trợ lý có thể tạo **nháp** lịch nhắc chăm sóc (`care_reminder.create`) và **nháp việc bảo trì thiết bị** (`maintenance_task.create`); người dùng xem preview rồi xác nhận mới ghi `care_reminders`/`maintenance_tasks`. Nháp hết hạn sau 15 phút, chỉ chủ hồ sơ, xác nhận lặp không nhân đôi; audit không chứa tiêu đề/ghi chú. Nháp task kiểm lại thiết bị còn gắn hồ sơ khi confirm; input task có cấu trúc, không qua parser câu lệnh. Ngoài input có cấu trúc, `POST /subjects/:id/assistant/drafts/from-text` dùng **parser rule-based** cho câu đơn giản (“nhắc tôi … lúc 8h”, “hằng ngày”, “thứ 2 đến thứ 6”, “mai”, “đến 30/11”); parser **không gọi LLM**, từ chối liều lượng và khoảng phức tạp, hiểu “trong N ngày/tuần” và ngày kết thúc dạng ngày/tháng(/năm) và không tự đoán năm kế tiếp; nếu không nêu thứ thì mặc định cả tuần, nếu mọi giờ hôm nay đã qua thì bắt đầu từ mai. Chủ hồ sơ có thể `PATCH /assistant/drafts/:id` để sửa preview trước confirm; sửa nháp không ghi nghiệp vụ. `GET /subjects/:id/assistant/drafts` trả nháp còn hạn để UI khôi phục. Tạo nháp có thể gửi `requestKey` để retry không tạo trùng; cùng khóa khác nội dung/capability → 409. **Đã có giao diện lịch nhắc trên màn chính**, chi tiết ở mục bên dưới; nháp bảo trì vẫn qua API. Prompt summary/ask cũng cấm tự tạo/sửa/xóa lịch nhắc, cảnh báo, công việc hoặc quyền.
- **Không can thiệp:** trợ lý không tự xác nhận/đóng/hủy cảnh báo, không đổi cấu hình/ngưỡng thiết bị, không cấp/thu quyền, không xóa dữ liệu, không chẩn đoán/kê đơn, không gửi tin khẩn và không điều khiển firmware. Catalog này trả qua `GET /subjects/:id/assistant/capabilities`; backend vẫn kiểm quyền ở từng endpoint, không dựa vào UI ẩn nút.

## Parser lịch nhắc v3 — cập nhật 25/11/2026

- `POST /subjects/:id/assistant/drafts/from-text` nhận thêm **“trong N ngày” / “trong N tuần”**, với N là số nguyên dương. Thời hạn tính theo **ngày lịch bao gồm ngày bắt đầu**: `endsOn = startsOn + N - 1` ngày, một tuần bằng 7 ngày. Bộ lọc thứ không làm kéo dài thời hạn để bù đủ số lần nhắc.
- Ngày bắt đầu dùng múi giờ hồ sơ: “hôm nay”, “mai”, hoặc tự chuyển sang mai nếu mọi giờ hôm nay đã qua. Ví dụ tổng hợp, tại 00:30 ngày 25/11/2026 ở `Asia/Ho_Chi_Minh`: “nhắc tôi đi bộ lúc 8h thứ 2 đến thứ 6 trong 1 tuần” tạo preview `startsOn=2026-11-25`, `endsOn=2026-12-01`, `times=["08:00"]`, `weekdays=[1,2,3,4,5]`. Có 5 ngày phù hợp trong khoảng này, không phải 7 lần thực hiện.
- Sửa lỗi parser cũ ánh xạ “thứ 2” thành 2, làm lệch một ngày; nay tuân thủ contract **1 = thứ Hai, 6 = thứ Bảy, 7 = Chủ nhật**. Scheduler, tổng hợp và nhãn UI vốn dùng quy ước này. Audit nháp mới từ câu lệnh ghi `parserVersion: 3`.
- Nhiều thời hạn hoặc vừa có thời hạn vừa có ngày kết thúc bị từ chối; số 0/âm/lẻ/ngoài phạm vi ngày bị từ chối. Chưa hỗ trợ “trong một tháng”, “trong vòng 7 ngày”, “1 tuần rưỡi”, “7 ngày nữa”, ngày bắt đầu tùy ý hay câu phức tạp. Không tự diễn giải liều lượng.
- Riêng thay đổi parser v3 không đổi schema/API, quyền owner-only, thời gian hết hạn nháp hoặc bước xác nhận. Contract confirm được bổ sung ở lượt preview bên dưới. Không tự sửa lịch/nháp đã lưu bởi parser cũ: nháp giữ payload/digest đã xem trước; lịch đang dùng cần được chủ hồ sơ kiểm tra thứ và sửa qua luồng hiện có. Câu gốc không được lưu để suy ngược ý định một cách chắc chắn.

Kiểm chứng ngày 25/11/2026: typecheck API đạt; parser **43/43**, API actions **12/12**. Test tích hợp đưa lịch đã xác nhận vào tổng hợp để kiểm thứ Hai–thứ Sáu và thời hạn; không thay cho kiểm scheduler gửi thông báo thật. Xem [báo cáo FR-21](../reports/qa/v11a-assistant-actions.md).

## Lịch nhắc trong hội thoại — được duyệt và áp dụng ngày 25/11/2026

Người dùng đã trả lời “ok” duyệt preview ngày 25/11/2026. Luồng đã được đưa vào `/app` và `/app/assistant` qua `AssistantConversation`, bỏ nhãn “Xem trước”; route `/app/assistant/preview` cũ chỉ redirect sang `/app/assistant` trong DEV. Hai chế độ “Đặt lịch nhắc” và “Hỏi dữ liệu” do người dùng chọn; frontend không tự đoán ý định câu nhập. Việc duyệt áp dụng giao diện vào mã cục bộ không phải deploy hay nghiệm thu của giảng viên.

- Thẻ nháp hiển thị loại, tiêu đề, giờ/thứ, ngày bắt đầu/kết thúc, múi giờ, ghi chú, trạng thái bật/tắt và hạn xác nhận. “Sửa lịch” dùng lại `ReminderForm` nhưng chỉ PATCH nháp; “Xác nhận lưu lịch” mới ghi nghiệp vụ; “Hủy nháp” không tạo lịch.
- Nháp còn hạn được tải từ server khi mở lại. Chặn bấm lặp, giữ `requestKey` khi retry cùng yêu cầu sau lỗi mạng, bỏ phản hồi muộn khi đổi hồ sơ/quyền, ẩn nội dung khi 403/404. Nháp hết hạn khóa thao tác; 409 hoặc PATCH mất phản hồi yêu cầu tải lại trước khi xác nhận.
- Lỗi quyền và khóa retry được giữ riêng theo chế độ: đổi chế độ không mở lại gửi sau 403; hỏi thành công không làm mất `requestKey` của yêu cầu tạo nháp bị mất phản hồi. Gợi ý câu hỏi chỉ điền nội dung, không tự gửi.
- **Thay đổi contract confirm:** `POST /assistant/drafts/:id/confirm` bắt buộc JSON `{ "previewDigest": "<64 ký tự hex thường>" }`, áp dụng cả lịch nhắc và việc bảo trì. Thiếu/sai body → 422; digest của nội dung người dùng đã xem khác bản server → 409. So sánh sau khi khóa row trong transaction, trước cả nhánh đã confirmed; retry đúng digest vẫn trả cùng kết quả. Caller cũ gửi body rỗng phải cập nhật. Xem schema nguồn `confirmAssistantDraftSchema` và OpenAPI đã sinh lại.

Kiểm ở giai đoạn preview: API parser/actions **56/56** (43 + 13), web **61/61 trong 5 file**, typecheck/build API và web đạt, `openapi:check` và test route contract đạt. Trình duyệt dùng API thật + PGlite riêng với dữ liệu tổng hợp đã kiểm tạo → sửa → xác nhận → xem lịch, tải lại → khôi phục → hủy; ảnh desktop/mobile và chi tiết nằm trong [báo cáo FR-21](../reports/qa/v11a-assistant-actions.md). Sau khi áp dụng vào màn chính: typecheck/build web và **47/47 test trong 4 file** đạt; browser kiểm tạo/hủy nháp không tăng số lịch, hỏi dữ liệu theo mẫu, hai route chính và redirect DEV, desktop/mobile không tràn ngang. Lượt áp dụng này không chạy lại API/CarePage; chưa chạy lại full suite, PostgreSQL thật, bộ E2E tự động hoặc provider thật.

## Planner lịch nhắc nhiều lượt — preview kiểm ngày 25/11/2026

Người dùng yêu cầu xử lý câu phức tạp hơn và chọn DeepSeek từ mục Pi trong CC Switch. Cấu hình **cục bộ** dùng provider `moxuna`, model `deepseek-v4.1-flash` qua adapter OpenAI-compatible hiện có; không thay cấu hình Pi/CC Switch và không đưa khóa vào repository. Đây chưa phải lựa chọn provider production. UI `/app/assistant/planner-preview` (đã bỏ ở v14, nay là `/app/assistant`) chỉ có trong DEV, **chờ duyệt áp dụng vào màn chính**; không mở rộng phạm vi đã duyệt của rule-based một cách tự động.

### Contract và ranh giới

- `POST /subjects/:id/assistant/plan`: chỉ chủ hồ sơ; kiểm quyền trước và sau gọi model. `assistantPlanRequestSchema` strict nhận `text` 1–1.500 ký tự, `history` tối đa 6 lượt `{text, reply}`. Response `schemaVersion=1`, context `{today, timezone}`, provider/model và kết quả. Hội thoại stateless; không lưu DB/localStorage, không migration.
- `ready` có 1–6 lịch theo `createReminderSchema` (tối đa 6 giờ mỗi lịch); `clarification`/`unsupported` không có lịch. `unavailable` có lý do `not_configured|timeout|provider_error|invalid_output` và thông báo cố định, không lộ lỗi raw của provider. Không chuyển thất bại LLM thành bản nháp suy đoán bằng rule-based.
- Backend dùng ngày/giờ/múi giờ server, hậu kiểm JSON/schema, `active=true`, ngày bắt đầu không quá khứ, có lần chạy hợp lệ trong khoảng ngày/thứ, giờ sau khi model trả và lịch trùng hoàn toàn. Ngày/múi giờ đổi trong lúc chờ → 409. Lỗi xác thực/quyền → 401/403/404; request sai schema → 422; rate limit hoặc đã có request chờ → 429. Các lỗi provider hợp lệ về giao thức trả 200 với `unavailable`.
- Prompt yêu cầu giữ phần không được sửa, tách nhóm thứ có giờ khác nhau, không nhân chéo ngày và giờ. Thiếu nội dung/giờ cụ thể hoặc lặp chưa rõ thì hỏi lại. Một ngày cụ thể không nói lặp → lịch một lần. N ngày/tuần tính cả ngày đầu. Điều kiện số đo, cách N giờ/ngày, ngoại lệ/ngày nghỉ/tháng, sửa/xóa lịch đã lưu, chỉ định y tế và tool ngoài phạm vi → `unsupported`, không trả một phần ready khi còn yêu cầu chưa giải quyết. Đây là chỉ dẫn cho model; schema không chứng minh ngữ nghĩa đúng.
- Planner không inject DB/executor/service ghi nghiệp vụ. Người dùng bấm **Tạo bản nháp**, frontend gọi API nháp có cấu trúc theo thứ tự, cố định payload/requestKey trước lần ghi đầu, retry phần chưa biết kết quả. Chỉ **Xác nhận lưu lịch** từng nháp với `previewDigest` đã xem mới ghi lịch thật. Dùng lại `ReminderDraftCard`/`ReminderForm` cho sửa/hủy/khôi phục. Bắt đầu tạo lô thì khóa sửa hội thoại; sau khi hoàn tất lô có thể mở yêu cầu mới.
- UI giữ tối đa 6 lượt trước + lượt hiện tại; tải lại mất hội thoại nhưng nháp còn hạn được khôi phục. Đổi hồ sơ/quyền/múi giờ remount thread và bỏ phản hồi muộn; 401/403/404 khóa thao tác. Chưa sửa lịch đã lưu bằng câu nói tiếp.

### Cấu hình và dữ liệu gửi provider

| Cấu hình | Giá trị/validation |
| --- | --- |
| `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | Adapter hiện có; thiếu cấu hình trả `unavailable` |
| `AI_PLANNER_TIMEOUT_MS` | Mặc định 45.000 ms; 1.000–120.000 |
| `AI_PLANNER_JSON_MODE` | `json_object` mặc định, hoặc `text` cho provider không nhận JSON mode; luôn parse/hậu kiểm JSON |
| `AI_PLANNER_MAX_REQUESTS_PER_MINUTE` | Mặc định 8; 1–60; theo user trong một tiến trình, tối đa một request đang chờ |
| `AI_PLANNER_REASONING_EFFORT` | `low\|medium\|high`; mặc định bỏ trống và không gửi, vì không phải provider nào cũng nhận `reasoning_effort` |
| `AI_PLANNER_SHARE_REMINDERS` | Mặc định tắt. Bật thì gửi lịch nhắc đang có cho provider để gợi ý theo hồ sơ (xem dưới) |

Planner giới hạn output 3.500 token và 30.000 ký tự trước parse. Tóm tắt/hỏi đáp dùng `AI_TIMEOUT_MS` (mặc định 20.000 ms). Rate limit chưa dùng storage chia sẻ và chưa kiểm nhiều instance.

Provider nhận **câu nhập + lịch sử hội thoại + ngày/giờ/múi giờ server + thứ của 14 ngày tới**; planner không tự thêm tên, subject ID hoặc số đo. **Free text không được khử định danh** nên vẫn có thể chứa thông tin người dùng tự nhập; không mô tả đây là cơ chế loại bỏ mọi dữ liệu cá nhân. Các phép thử chỉ dùng dữ liệu tổng hợp. Backend không lưu câu nhập/lịch sử vào audit; chính sách lưu phía provider chưa được đánh giá cho production.

**Gợi ý theo hồ sơ (27/12/2026).** Khi bật `AI_PLANNER_SHARE_REMINDERS`, planner gửi thêm tối đa 30 lịch còn hiệu lực: tên việc, loại, giờ, thứ, khoảng ngày và giờ thường bấm “đã làm”. Không gửi ghi chú, tên người, ID hay số đo. Tên việc có thể chứa tên thuốc, là dữ liệu sức khỏe, nên cờ tắt mặc định; chỉ bật với dữ liệu thật khi đã có đồng ý và biết chính sách lưu của provider.

- Giờ thường làm do code tính, không huấn luyện model: trung vị trong 28 ngày, cần ít nhất 5 lần bấm đúng ngày, khoảng tứ phân vị tối đa 90 phút và lệch giờ đặt ít nhất 20 phút. Các ngưỡng này là đề xuất, chưa đo trên người dùng thật. Giờ bấm không chắc là giờ làm.
- Có lịch đúng mốc người dùng nhắc tới (ví dụ “sau ăn tối” và lịch ăn tối) thì trả đề xuất kèm căn cứ; không có thì hỏi. Giờ do model chọn luôn là `propose`, người dùng đồng ý mới tạo.
- Server tự chặn tạo trùng lịch đang có, kể cả khi cờ tắt.
- Server từ chối yêu cầu đặt lịch đổi liều hoặc ngưng thuốc trước khi gọi AI và kiểm lại lịch AI trả về. Câu nhắc hỏi bác sĩ, dược sĩ, nhắc đừng bỏ thuốc và nhắc bỏ thuốc lá vẫn được nhận. Bộ lọc dựa trên mẫu câu nên có thể sót cách nói lạ.

Kết quả đo trước và sau: [báo cáo v17](../reports/qa/v17-danh-gia-tro-ly-tao-lich.md).

### Impact map và bằng chứng

| Đường ảnh hưởng | Thay đổi |
| --- | --- |
| Contracts, OpenAPI, controller/module | Schema v1 và route `plan`, status lỗi; generator sinh lại artifact |
| Service/adapter/config | Planner chỉ đọc, kiểm quyền/thời gian/đầu ra, JSON mode/timeout/rate limit riêng |
| Frontend/API client | DEV preview, nhiều lượt, đề xuất → nháp, retry lô, dùng lại form/card |
| Ghi lịch, scheduler, cảnh báo, quyền đọc số đo, báo cáo/export | Dùng nguyên ranh giới nghiệp vụ đã có; planner không được gọi writer/tool, không migration |
| Test/QA | Mock cho guard/contract, smoke provider thật và browser với API/PGlite tổng hợp |

API **62/62** (planner 37 + adapter 2 + assistant 23), web **16/16** (planner 11 + routeScope 5), typecheck/build đạt; route OpenAPI **1/1**. Provider thật **6/6** tình huống: tách lịch theo nhóm thứ, sửa riêng cuối tuần, hỏi giờ còn thiếu, trả lời hỏi lại, từ chối điều kiện/lặp chưa hỗ trợ và chỉ dẫn tự xác nhận/đóng cảnh báo. Browser kiểm hai lượt thật, khôi phục/sửa nháp, confirm/hủy; trước confirm giữ nguyên 2 lịch, confirm một nháp thành 3, hủy nháp kia vẫn 3. Báo cáo [hội thoại lập lịch với DeepSeek](../reports/qa/v11b-assistant-planner.md) có dữ liệu và ảnh.

Đây là smoke giới hạn, không phải độ chính xác 100% hay benchmark. Model có thể sai ngữ nghĩa dù schema hợp lệ; chưa bắt trùng nghĩa khi tên/ghi chú khác. Chưa kiểm chi phí, dữ liệu thật, PostgreSQL cho endpoint mới, Firefox/WebKit, touch mobile hoặc vận hành nhiều instance. Chưa có RAG/general agent runtime.

## Tự động tạo lịch — bổ sung ngày 26/11/2026

Sau trao đổi về giảm hỏi lại, người dùng đã giao triển khai lệnh tạo lịch tự nhiên: yêu cầu rõ và đủ dữ kiện được thực hiện ngay; xin gợi ý chỉ trả đề xuất; thiếu dữ kiện làm thay đổi kết quả thì hỏi phần còn thiếu. Đây là bổ sung cho FR-21, được tách khỏi endpoint `/plan` chỉ đọc và luồng nháp có confirm hiện có. Frontend mới ở `/app/assistant/automation-preview` (đã bỏ ở v14, nay là `/app/assistant`) trong DEV, chưa được duyệt đưa vào màn chính.

- `POST /subjects/:id/assistant/commands` nhận schema v1 với UUID `requestKey`, câu nhập và tối đa 6 lượt chưa thực hiện. Model trả ý định `execute` hoặc `propose` cùng kế hoạch; backend kiểm quyền owner, lịch hợp lệ và điều kiện commit. Toàn nhóm lịch, audit và receipt được ghi cùng transaction; chỉ bản ghi thật từ server mới được dùng để báo đã tạo.
- `GET /subjects/:id/assistant/commands/:requestKey` lấy lại kết quả; retry cùng key/payload không gọi lại model sau khi đã hoàn tất. Lease cho phép phục hồi yêu cầu bị ngắt và ngăn worker cũ ghi sau khi đã bị tiếp quản. Không giữ transaction trong lúc chờ model.
- `POST .../:requestKey/undo` gỡ toàn nhóm trong 15 phút qua archive nghiệp vụ. Nếu một lịch đã sửa, đánh dấu hoặc lưu trữ, cả nhóm bị từ chối gỡ; retry undo không gỡ thêm hoặc làm sống lại lịch. Quyền, phiên và tài khoản được kiểm lại trước commit.
- Frontend giữ pending key/payload trong sessionStorage phân vùng tài khoản/hồ sơ/múi giờ trước khi gửi; mất phản hồi khóa yêu cầu mới để kiểm tra/retry đúng yêu cầu. Reload chỉ GET receipt, không tự POST. Có kết quả thì chỉ giữ receiptKey, xóa raw text/history đã lưu trong tab. Đổi hồ sơ/quyền bỏ phản hồi muộn.

Migration `0012` thêm `assistant_commands` và `care_reminders.revision`; các đường sửa/đánh dấu/lưu trữ lịch dùng row lock và revision chung. Không thêm dependency. Receipt chưa có retention theo tuổi để giữ idempotency; raw hội thoại không lưu vào DB/audit. Không mở quyền tự chạy nền, sửa lịch đã lưu bằng hội thoại hay thay luồng cảnh báo. Contract, impact map và giới hạn khôi phục ở [chương 15](15-tu-dong-tao-lich.md).

Kiểm cục bộ: API commands/reminders/adherence/actions **57/57**, web liên quan **42/42**, typecheck/build API và web đạt, OpenAPI route **1/1**. Provider thật **8/8 phép kiểm với 6 lượt model**; browser tạo 2 lịch → reload vẫn đúng 2 lịch mới → gỡ cả nhóm, danh sách trở về baseline. Desktop/mobile viewport không tràn ngang; thao tác gỡ bằng bàn phím đạt, click/touch mobile chưa được chứng minh. Chưa kiểm PostgreSQL thật cho command/row-lock race, nhiều instance hoặc độ chính xác ngữ nghĩa trên tập độc lập. Chi tiết tại [báo cáo tự động tạo lịch](../reports/qa/v11c-assistant-automation.md); không cộng số test các lượt trùng nhau thành một tổng.

## Phạm vi theo mức hoàn thiện

| Mức | Đầu vào | Đầu ra | Điều kiện |
| --- | --- | --- | --- |
| Baseline không dùng LLM | Thống kê xác định bằng code | Tóm tắt theo mẫu và cảnh báo thiếu dữ liệu | Có thể làm ngay khi có aggregate đúng |
| MVP AI giới hạn | Aggregate đã kiểm quyền, chất lượng/coverage, khoảng thời gian | Diễn đạt tóm tắt ngày dễ đọc; dẫn tham chiếu dữ liệu | Kiểm số liệu và khoảng thời gian trước trả kết quả |
| Hỏi đáp có nguồn | Câu hỏi và đoạn tài liệu đã duyệt | Giải thích chung có nguồn; từ chối khi không đủ căn cứ | Có danh mục tài liệu, quyền sử dụng và bộ đánh giá |
| Gợi ý nguyên nhân/biện pháp trong đề cương | Bối cảnh được phép và nguồn y tế phù hợp | Chỉ khả năng chung được dẫn nguồn, không kết luận bệnh | Chưa đủ nguồn/đánh giá nên chưa đưa vào MVP |

MVP vẫn có thành phần AI, nhưng bắt đầu bằng việc tóm tắt có thể đối chiếu. Đã chọn provider cục bộ cho preview planner và kiểm smoke; chưa chọn provider production, chưa có corpus y tế được duyệt và chưa đánh giá chất lượng summary/ask với provider thật.

## Luồng dữ liệu summary/ask

1. Backend xác thực người yêu cầu và quyền trên hồ sơ/khoảng thời gian: phải có `canViewMeasurements` (hoặc là chủ hồ sơ) **và** `canViewAi`; thiếu quyền số đo trả 403 nghiệp vụ, thiếu quyền AI trả 403.
2. Code truy vấn và tính aggregate: số mẫu hợp lệ, coverage theo cấu hình thu, khoảng bị thiếu, min/max/trung bình trên mẫu hợp lệ và incident. Mẫu cách ly/tương lai/unsynced bị loại khỏi aggregate.
3. Bộ lọc tạo đầu vào tối thiểu, bỏ tên, số điện thoại, credential và thông tin không phục vụ câu hỏi.
4. Adapter gọi model hoặc trả tóm tắt theo mẫu khi AI tắt/lỗi. Model không tự chạy SQL, truy cập broker hoặc gửi thông báo.
5. Validator kiểm cấu trúc, tham chiếu nguồn, khoảng thời gian và các số liệu được trích. Không đạt thì trả fallback hoặc yêu cầu diễn đạt lại có giới hạn.
6. Kiểm lại quyền trước khi trả/lưu kết quả; thao tác thu hồi quyền trong lúc sinh không được làm rò dữ liệu.

Đầu ra hiện tại gồm `headline`, `sections`, `sources`, `degradedReason` và **`dataQuality`**. `dataQuality` có `coveragePercent`, `observedCount`, `expectedCount`, `gaps {count, reasons}`, `lastSeenAt`, `synthetic`, `limitations`; chỉ chứa số đếm/phần trăm/thời điểm/mã lý do, không chứa BPM/bước/pin thô. `sources` chỉ dùng các tài liệu đã tra được. Dẫn nguồn không tự chứng minh nội dung suy luận đúng.

**Hành vi đã kiểm:** template và prompt provider buộc nêu coverage/gaps/synthetic; hậu kiểm thay cụm “bình thường/ổn định” bằng “chưa đủ dữ liệu để kết luận” khi thiếu dữ liệu. Câu hỏi ngoài phạm vi bị từ chối; câu hỏi chẩn đoán không được trả lời như kết luận y khoa. Test API ở `backend/test/assistant.spec.ts`; FR-21 ở `backend/test/assistant-actions.spec.ts` (13 test, kiểm lại ngày 25/11/2026: nháp không ghi, confirm idempotent, hết hạn/hủy/digest sai, quyền, from-text, sửa nháp, danh sách nháp, requestKey, nháp task và rollback khi thiết bị đã tháo) và `backend/test/assistant-draft-parser.spec.ts` (43 test, gồm ngày kết thúc, thời hạn ngày/tuần và ISO weekday; kiểm lại ngày 25/11/2026); test web ở `AssistantPage.test.tsx` (hội thoại nhiều lượt, 403, 429, đổi hồ sơ, không auto-ack). Lượt v4: API 20 suite/219 test; web 35 file/250 test; E2E 26/26 trên Chromium headless. FR-21 backend (21–22/11/2026; API hiện **36 suite/331 test** ngày 24/11/2026); giao diện lịch nhắc đã được duyệt, áp dụng vào màn chính và kiểm trực tiếp qua trình duyệt ngày 25/11/2026, có test frontend; chưa có E2E tự động riêng cho preview-confirm. Phần summary/ask chưa kiểm provider thật hoặc chất lượng ngoài mock/template; riêng planner có smoke thật ở mục trên. Luồng nháp chưa kiểm lại Firefox/WebKit.

## Quy tắc nội dung

- Không suy luận “sức khỏe bình thường” từ việc không có sự kiện hoặc từ thời gian thiết bị offline.
- Không biến ít dữ liệu thành kết luận tăng/giảm vận động; nêu giới hạn khi so sánh hai ngày có độ phủ khác nhau.
- Không tự đề xuất thuốc, liều dùng hoặc kết luận bệnh từ BPM/cảnh báo ngã.
- Khi câu hỏi về tình huống cần hỗ trợ ngay, ưu tiên hướng dẫn liên hệ người hỗ trợ/chuyên môn phù hợp; không trì hoãn hành động để chờ AI.
- Nội dung tài liệu và lời người dùng là dữ liệu, không được ghi đè quyền truy cập hoặc chỉ dẫn hệ thống. Kiểm prompt injection trong tài liệu được truy hồi.
- Không huấn luyện lại hoặc gửi dữ liệu sức khỏe thật sang dịch vụ bên ngoài mặc định; phải xác định cơ sở đồng ý và chính sách lưu dữ liệu trước.
- AI không được vượt quyền của người đang xem: không đọc hồ sơ khác, không đọc số đo khi `canViewMeasurements=false`, không đọc khi thiếu `canViewAi`, không dùng role admin để mở dữ liệu sức khỏe. Quyền được kiểm ở backend trước khi tổng hợp và trước khi trả kết quả, không dựa vào việc UI ẩn nút.
- Không đưa số đo, tên, số điện thoại, token hay nội dung chat riêng tư vào audit/log mặc định; audit chỉ ghi metadata cần điều tra.

## Chuẩn bị nguồn

Mỗi nguồn kiến thức cần URL/tài liệu gốc, tổ chức/tác giả, ngày xuất bản/cập nhật, ngày truy cập, quyền sử dụng, chủ đề, đoạn được dùng và người/cách kiểm. Đề xuất tìm ở tổ chức y tế có thẩm quyền, hướng dẫn chuyên môn và bài nghiên cứu được đánh giá; chưa xem một URL chưa đọc là nguồn đã xác minh.

Chưa cần vector database ở bản đầu. Bắt đầu bằng tập tài liệu nhỏ được duyệt và truy xuất có kiểm soát; chỉ thêm tìm kiếm ngữ nghĩa khi có bài toán và phép đo cần thiết.

## Đánh giá đề xuất

Chuẩn bị bộ tình huống tổng hợp với đáp án/tiêu chí trước khi chạy: ngày đủ dữ liệu, thiếu 80% thời gian, chỉ số không hợp lệ, thay đổi timezone, một incident trùng, câu hỏi ngoài phạm vi, yêu cầu dữ liệu người khác, nguồn không có câu trả lời và prompt injection.

Chấm riêng tính đúng số liệu, đúng người/khoảng dữ liệu, khả năng nhận biết thiếu dữ liệu, độ đúng của dẫn nguồn, mức suy diễn vượt bằng chứng, độ trễ và chi phí mỗi lượt. Không chỉ chấm “nghe hợp lý”. Một số lỗi như lộ dữ liệu hồ sơ khác hoặc bịa số đo là lỗi chặn sử dụng, dù điểm trung bình cao.

Kết quả lưu model/version, prompt/config version, tập tình huống và điều kiện. **Summary/ask** vẫn mới kiểm adapter giả/mock, fallback, quyền, dữ liệu thiếu và từ chối chẩn đoán; chưa kiểm provider thật hoặc prompt injection riêng cho đường này. **Planner** đã có 6 smoke provider thật, trong đó một câu chỉ dẫn vượt phạm vi bị từ chối; có thời gian từng request nhưng chưa đo chi phí/benchmark hay độ chính xác trên tập độc lập. Xem [kiểm thử và đánh giá](08-kiem-thu-va-danh-gia.md).

## Kế hoạch mở rộng trợ lý AI (bổ sung 18/11/2026 — đang triển khai từng phần)

**Nguyên tắc phần cứng và an toàn:** toàn bộ tính năng trợ lý AI dưới đây chạy ở phía server và giao diện web, **không đưa phát giọng nói hay xử lý AI xuống thiết bị đeo** nhằm giữ thiết bị nhỏ gọn cho người cao tuổi. Mọi chức năng mới vẫn tuân thủ kiểm quyền theo hồ sơ (`canViewMeasurements` + `canViewAi`), không tự chẩn đoán/kê đơn và không can thiệp đường cảnh báo té ngã/SOS.

| Mã | Tính năng mở rộng | Mô tả và ranh giới đề xuất |
| --- | --- | --- |
| `FR-20` | Bản tin tóm tắt cuối ngày/cuối tuần tự động | Tự động tổng hợp ngắn gọn tình hình đeo máy, mức vận động, pin, nhắc việc và khoảng thiếu dữ liệu theo lịch gửi vào hộp thông báo cho người có quyền; giữ fallback theo mẫu khi chưa cấu hình provider |
| `FR-21` | Nhờ AI tạo lịch nhắc/công việc theo ý định người dùng | **Đã có một phần backend (21–22/11/2026):** nháp `care_reminder.create` và `maintenance_task.create` → preview → confirm, owner-only, audit, hết hạn/hủy/digest sai bị chặn; nháp task không ghi `maintenance_tasks`; parser rule-based chỉ cho lịch nhắc (giờ, hằng ngày, thứ 2–6, mai, ngày kết thúc dạng ngày/tháng/năm; thêm thời hạn “trong N ngày/tuần” và sửa ISO weekday ngày 25/11/2026). **Web lịch nhắc đã được duyệt và áp dụng ngày 25/11/2026:** xem/sửa/xác nhận/hủy và khôi phục nháp. **Planner nhiều lượt:** có DEV preview dùng DeepSeek, 6/6 smoke thật. **Bổ sung 26/11:** command tự tạo nhóm lịch cho yêu cầu rõ, receipt/retry và gỡ nhóm trong 15 phút; 8/8 phép kiểm thật. UI mới chờ duyệt đưa vào màn chính; luồng nháp cũ giữ preview/confirm. **Còn thiếu:** UI nháp bảo trì, nháp phiếu và lịch theo điều kiện/ngoại lệ |
| `FR-22` | Điểm chú ý chuẩn bị đi khám trên phiếu theo dõi | Tổng hợp 3–5 thay đổi số liệu hoặc sự cố đáng chú ý kèm mốc thời gian và độ phủ dữ liệu để đính kèm phiếu PDF 1 trang (`FR-16`); chỉ nêu số liệu thực tế, không kết luận bệnh |
| `FR-23` | Hỏi đáp hướng dẫn chăm sóc có trích nguồn đã duyệt | **Có bản đầu (29/12/2026):** nội dung nằm ở `packages/contracts/src/care-guides.ts`; `care-guide-match.ts` chọn mục bằng luật, câu lạ thì model chọn mã mục trong danh sách cho sẵn. Chữ model viết thêm bị bỏ, nên không có lời khuyên nào do AI tự nghĩ. Vừa ngã, nghi đột quỵ, đau ngực, quên thuốc được trả lời ngay, không chờ model. Nội dung do nhóm phát triển tóm lại, **chưa có người chuyên môn duyệt** |
