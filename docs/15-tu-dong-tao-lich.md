# Tự động tạo lịch từ hội thoại — v1

Ngày thiết kế/triển khai: 26/11/2026. Người dùng đã giao triển khai sau trao đổi về giảm hỏi lại. Từ v14 (27/12/2026) giao diện nằm trong trang Trợ lý chính theo yêu cầu làm lại toàn bộ của người dùng. Đây là lát cắt tạo lịch chăm sóc, không phải general agent hay ủy quyền chạy nền.

## Hành vi và contract

- `POST /subjects/:id/assistant/commands`: `schemaVersion: 1`, UUID `requestKey`, `text`, tối đa 6 lượt `history` chưa thực thi. Yêu cầu tạo lịch rõ ràng và đủ dữ kiện được ghi ngay; xin đề xuất chỉ trả đề xuất; thiếu dữ kiện quan trọng thì hỏi. Model chỉ diễn giải `intent: execute | propose` cùng kế hoạch; quyền, lịch hợp lệ và kết quả ghi do backend quyết định.
- Lời đáp bổ sung giờ cho một yêu cầu tạo lịch đang thiếu giờ tiếp tục ý định tạo. Lời đáp sửa một đề xuất vẫn là đề xuất trừ khi người dùng yêu cầu thực hiện. History là dữ liệu không đáng tin; không đưa kết quả đã thực hiện vào ngữ cảnh để tự tạo lại.
- Từ 27/12/2026: nếu người dùng đã nhờ đặt lịch và đề xuất chỉ điền phần còn thiếu, một lời đồng ý hoặc chỉnh giờ là đủ để tạo. Nếu ban đầu chỉ xin gợi ý thì phải nói tạo/lưu.
- Trước khi ghi, server so với lịch đang có trong cùng transaction. Có lịch cùng tên việc đã nhắc đủ mọi lần thì trả `clarification`, không ghi cả nhóm. Khác tên việc thì chưa nhận ra là trùng.
- `message` của `proposal` là lời giải thích của model kèm câu cố định “(Lịch này chưa được tạo.)”; `created` vẫn dùng câu của server.
- `GET /subjects/:id/assistant/commands/:requestKey` khôi phục kết quả hoặc trạng thái đang xử lý. `POST .../:requestKey/undo` gỡ toàn bộ lịch thuộc đúng lần tạo. Không sửa lịch đã lưu qua hội thoại trong phiên bản này.
- Receipt có schema/version, fingerprint input chuẩn hóa + subject, trạng thái, lease và kết quả. Unique `(actorUserId, requestKey)`. Cùng key khác nội dung/hồ sơ trả 409. Cùng key đang chạy trả 409; hết lease được thử lại. Worker hết lease không được commit nếu đã có worker mới nhận việc.
- Không giữ transaction trong lúc gọi model. Reserve trước model; khi ghi kiểm lại chủ hồ sơ, trạng thái tài khoản, phiên đăng nhập, ngày/múi giờ và lịch. Cả batch, audit và receipt kết quả commit cùng transaction. Lỗi bất kỳ lịch nào rollback toàn bộ.
- `created` chỉ do server trả sau commit, kèm bản ghi lịch thực tế. Reply của model không được dùng làm thông báo thành công. Undo idempotent, dùng archive nghiệp vụ; nếu một lịch bị sửa/lưu trữ hoặc có completion thì cả batch trả conflict. Revision tăng trong service sở hữu để phát hiện cả sửa rồi đổi về như cũ.

## Impact map

| Đường ảnh hưởng | Thay đổi/giữ bất biến |
| --- | --- |
| Contracts/OpenAPI | Command riêng; đường plan chỉ đọc và nháp confirm cũ giữ nguyên |
| Planner/adapter | Dùng cùng giới hạn tốc độ, timeout, schema và validation lịch; thêm ý định thực thi, không inject writer |
| Commands/DB/audit | Receipt chống trùng, transaction batch, kiểm quyền ở commit, không audit raw text/title/note |
| Reminders API/AI/manual | Dùng chung create/archive; update/complete/undo serialize bằng row lock và revision |
| Scheduler/history/adherence/export | Archive/periods giữ quy tắc cũ, completion không bị xóa khi gỡ |
| Frontend | Tab “Đặt lịch nhắc” của `/app/assistant`; chưa cấu hình AI thì dùng luồng nháp; retry giữ nguyên key/payload; đổi hồ sơ/quyền bỏ phản hồi muộn; history chỉ giữ việc chưa thực hiện |
| Retention | Receipt chưa tự xóa theo tuổi để không phá idempotency; cascade theo tài khoản/hồ sơ. Từ v25 (29/12/2026) câu hỏi và câu trả lời lưu ở `assistant_conversations`/`assistant_messages` theo yêu cầu của người dùng, riêng từng tài khoản, tối đa 50 cuộc mỗi hồ sơ, xóa được; audit và receipt vẫn không chứa câu gốc. Tab chỉ giữ yêu cầu chưa rõ kết quả, xóa khi có kết quả/mất quyền |

## Khôi phục và dữ liệu

Frontend ở `/app/assistant`, owner-only. Khi AI không phản hồi có nút “Đặt lịch theo mẫu câu”. Pending phải được lưu thành công vào sessionStorage trước POST; nếu lưu thất bại thì chưa gửi. Key lưu phân vùng theo user/subject/timezone. Khi mất phản hồi, UI giữ nguyên key/payload và khóa yêu cầu mới; tải lại chỉ GET receipt. Có kết quả thì storage bị xóa, cuộc trò chuyện đọc lại từ máy chủ; hội thoại tiếp nối giữ trong bộ nhớ. Vì vậy reload một proposal/clarification đã hoàn tất không khôi phục ngữ cảnh hội thoại; pending chưa rõ kết quả vẫn giữ đủ payload/history để retry đúng yêu cầu.

Receipt lỗi/không khớp schema trong storage khóa composer, hướng người dùng kiểm lịch Chăm sóc và giữ nguyên dữ liệu cũ; chưa có UI reset riêng. Nút gỡ chưa tự khóa khi hết 15 phút, backend trả 409. Nếu mất phản hồi undo có thể bấm gỡ lại theo cùng key (idempotent), chưa có cơ chế recovery riêng cho undo.

Schema chỉ chứng minh cấu trúc, không bảo đảm model hiểu đúng mọi câu. Provider nhận câu nhập/lịch sử cùng ngày/giờ/múi giờ; không tự thêm số đo hoặc định danh hồ sơ. Free text không được khử định danh. Cấu hình local dùng nguồn Pi do người dùng chọn, chưa đánh giá chính sách lưu của provider cho production; phép thử chỉ dùng dữ liệu tổng hợp.

## Kiểm chứng

Typecheck trước test. Test nhỏ phủ quyền và thu hồi trong lúc model chạy; execute/propose/clarification; replay khác payload/scope; batch rollback; mất phản hồi/retry; takeover lease; undo lặp, sửa lịch, completion và tranh chấp. Đối chiếu service lịch nhắc/nháp hiện có. Browser dùng hồ sơ tổng hợp, kiểm desktop/mobile, không điều khiển điện thoại. Kết quả thực đo ghi ở báo cáo QA sau khi chạy, không coi thiết kế này là bằng chứng đã đạt.

Docs chính thức đã đối chiếu: Drizzle transactions/select (docs hiện tại, không có bản index riêng 0.45.4); API cụ thể phải khớp types của dependency 0.45.4 trong repo và test PostgreSQL/PGlite tương ứng. Các giới hạn chưa kiểm phải ghi rõ trong QA.

Kết quả cục bộ ngày 26/11/2026: typecheck/build API và web đạt; commands/reminders/adherence/actions **57/57**, web liên quan **42/42**; OpenAPI check và test route **1/1**. Provider thật **8/8 phép kiểm với 6 lượt model**, cleanup giữ nguyên danh sách lịch baseline. Browser tạo → reload → gỡ và đọc API đạt; mobile không tràn ngang, gỡ bằng bàn phím đạt, click/touch mobile chưa có bằng chứng đạt. Chi tiết và lỗi từng lần thử tại [báo cáo QA](../reports/qa/v11c-assistant-automation.md).

Test PGlite không chứng minh tranh chấp row lock trên PostgreSQL thật; chưa kiểm command trên PostgreSQL hoặc nhiều instance. Rate limit/in-flight vẫn trong một process. Chưa đo độ chính xác ngữ nghĩa rộng, chi phí hoặc tải. Chưa commit/deploy hoặc hoàn tất general agent/RAG.
