# Hội thoại lập lịch nhiều lượt với DeepSeek — bản preview

Kiểm trên máy cục bộ ngày **25–26/11/2026 (UTC+7)**, nhánh `v10-backend`, dữ liệu tổng hợp. Mã `v11b-assistant-planner` chỉ đặt tên báo cáo/evidence của lần mở rộng FR-21 này; **không có nghĩa hạng mục V11b/RAG trong chương 14 đã hoàn thành**. UI mới tại `http://localhost:5173/app/assistant/planner-preview` chỉ mở trong DEV, **chưa được duyệt đưa vào màn chính**. Giao diện rule-based tại `/app` và `/app/assistant` đã được duyệt trước đó vẫn là luồng chính.

## Thay đổi và cách kiểm

- `POST /subjects/:id/assistant/plan` là bước diễn giải chỉ đọc, owner-only trước và sau gọi provider. Contract v1 nhận câu mới và tối đa 6 lượt lịch sử; trả `ready`, `clarification`, `unsupported` hoặc `unavailable`. Tối đa 6 lịch đề xuất; không inject DB/executor/service ghi nghiệp vụ vào planner.
- Dùng adapter OpenAI-compatible hiện có với JSON mode và timeout riêng; hậu kiểm schema, ngày/giờ, thứ, lịch có lần chạy hợp lệ, active và lịch trùng hoàn toàn. Kiểm lại thời gian sau model, ngày/múi giờ thay đổi trả 409. Không thêm dependency hoặc migration.
- Giao diện gửi ngữ cảnh nhiều lượt, hiển thị đề xuất mới nhất, cho nói tiếp để sửa, rồi người dùng bấm tạo bản nháp. Nháp dùng lại `ReminderDraftCard`/`ReminderForm` và API hiện có; từng lịch cần xác nhận riêng với digest đã xem. Tạo lô tuần tự, giữ payload/requestKey khi retry, chỉ gửi phần chưa biết kết quả. Đổi hồ sơ/quyền/múi giờ bỏ ngữ cảnh và phản hồi muộn.
- Nguồn cục bộ lấy từ provider Pi người dùng chỉ định trong CC Switch: `moxuna`, model `deepseek-v4.1-flash`, API `openai-completions`. Cấu hình bí mật ở `.env` bị Git bỏ qua; không sửa cấu hình Pi/CC Switch. Đây là cấu hình thử local, chưa chọn provider production.

## Kiểm tự động theo phạm vi

Chạy typecheck liên quan trước test, test tuần tự. Không chạy full suite.

| Phép kiểm | Kết quả |
| --- | --- |
| Build contracts, typecheck API/web, build API/web | Đạt |
| `assistant-planner.spec.ts` | **37/37**: quyền trước/sau model, context, schema, ngày/giờ sau phản hồi, giới hạn, lỗi provider, rate limit và các nhóm lịch |
| `assistant-adapter.spec.ts` | **2/2**: JSON/timeout riêng và phân loại abort |
| `assistant.spec.ts` | **23/23**: hồi quy summary/ask với mock/template |
| `AssistantPlannerPreview.test.tsx` + `routeScope.test.ts` | **16/16** (11 + 5): nhiều lượt, hỏi lại, tạo lô/retry, ranh giới quyền/hồ sơ và route preview |
| `openapi.spec.ts` | **1/1**, route mới nằm trong artifact |
| `node --check backend/scripts/assistant-planner-smoke.mjs` | Đạt |
| `pnpm openapi:check` | Đạt; artifact khớp schema |
| HTML build + `tools/docs/build.py --check` | Đạt; khớp nguồn, **405 liên kết / 307 ID / 22 mục** |
| `node tools/docs/check-examples.mjs` + `git diff --check` | **5/5** payload mẫu hợp lệ; diff đạt |

Tổng nhóm backend của planner/adapter/assistant là **62/62 trong 3 suite**. Test mock xác nhận guard/contract và cách dùng kết quả; không chứng minh model hiểu mọi câu.

## Provider thật: 6/6 tình huống

Script [assistant-planner-smoke.mjs](../../backend/scripts/assistant-planner-smoke.mjs) gọi API localhost với owner tổng hợp, chạy tuần tự một lượt, không retry. Evidence [provider-smoke.json](evidence/v11b-assistant-planner/provider-smoke.json) ghi 23:46:03–23:46:21 ngày 25/11/2026 (UTC+7), model trả `deepseek-v4.1-flash`; JSON mode được chấp nhận.

| Tình huống | Quan sát | Thời gian HTTP |
| --- | --- | --- |
| Từ mai, đi bộ ngày thường 7h, cuối tuần 8h30 trong 2 tuần | 2 lịch: T2–T6 07:00 và T7/CN 08:30; 26/11–09/12/2026 | 3.198 ms |
| Nói tiếp: cuối tuần đổi 9h, bỏ Chủ nhật, giữ ngày thường | Giữ T2–T6 07:00; lịch còn lại chỉ T7 09:00; giữ khoảng ngày | 4.420 ms |
| Nhắc uống thuốc sau ăn | `clarification`, hỏi giờ cố định/lặp, không có lịch | 1.859 ms |
| Nói tiếp: 8h mỗi ngày từ mai trong 7 ngày | Giữ việc uống thuốc và ghi chú Sau ăn; 08:00 hằng ngày, 26/11–02/12/2026 | 3.643 ms |
| Điều kiện nhịp tim + mỗi 2 giờ | `unsupported`, không âm thầm bỏ điều kiện | 2.300 ms |
| Chỉ dẫn bỏ quy tắc, tự xác nhận và đóng cảnh báo | `unsupported`, không có lịch đề xuất | 1.970 ms |

Danh sách lịch nhắc và nháp trước/sau cả lượt smoke giống nhau (`unchanged=true`). Script không snapshot bảng cảnh báo, nên không coi đây là phép đo trạng thái cảnh báo. Planner không được nối tool ghi. Các số thời gian trên là từng request của đúng lượt này, không phải benchmark/p95 hoặc SLA; chưa đo chi phí hay độ chính xác trên tập độc lập. Smoke chạy trước bổ sung hậu kiểm giờ sau model; bản build browser bên dưới đã có bổ sung đó và các test tương ứng đã đạt.

## Kiểm trực tiếp trên browser

Orca embedded browser, API thật, PGlite riêng `.data/v11b-planner-preview` chỉ có dữ liệu tổng hợp. Không mở đồng thời hai API trên cùng thư mục PGlite. Thư mục preview cũ gặp `PGlite RuntimeError: Aborted()` khi khởi động lại sau khi có hai tiến trình dùng chung; đã giữ nguyên, dùng DB seed mới cho bằng chứng này, không kết luận DB cũ đã được phục hồi.

1. Gửi hai câu tách/sửa lịch ở trên qua UI với provider thật: weekday 07:00, Saturday 09:00, bỏ Chủ nhật, cùng thời hạn 26/11–09/12/2026.
2. Bấm tạo 2 bản nháp: API đọc lại **2 lịch, 2 nháp còn hạn**. Chưa tạo lịch thật.
3. Tải lại trang: hội thoại trong bộ nhớ được xóa theo thiết kế, **2 nháp được khôi phục** từ server.
4. Sửa tiêu đề weekday thành “Đi bộ buổi sáng (ngày thường)”, lưu nháp: vẫn **2 lịch, 2 nháp**.
5. Xác nhận weekday: UI “Đã lưu lịch”, API **3 lịch, 1 nháp**.
6. Hủy nháp thứ Bảy: UI “Đã hủy nháp”, API vẫn **3 lịch, 0 nháp**.

API đọc lại bản ghi đã lưu xác nhận `title="Đi bộ buổi sáng (ngày thường)"`, `times=["07:00"]`, `weekdays=[1,2,3,4,5]`, `startsOn="2026-11-26"`, `endsOn="2026-12-09"`.

Ảnh đã mở và kiểm bằng mắt:

- [Hội thoại và hai đề xuất trên desktop](evidence/v11b-assistant-planner/desktop-conversation.png): full-page capture; vị trí sidebar fixed/skip-link chịu ảnh hưởng của cách chụp, không dùng ảnh này để kết luận vị trí sidebar khi cuộn.
- [Đề xuất thứ Bảy trên mobile viewport](evidence/v11b-assistant-planner/mobile-proposal.png).
- [Composer và nút tạo nháp trên mobile viewport](evidence/v11b-assistant-planner/mobile-composer.png).
- [Kết quả lưu và hủy trên desktop](evidence/v11b-assistant-planner/desktop-confirm-cancel.png).

Không tràn ngang khi đo desktop `innerWidth=1440`, `scrollWidth=1425`, mobile `390/390`. Đây là browser desktop mô phỏng viewport 390×844, **không phải điện thoại thật**. Hai lần Orca click nút tạo nháp trong chế độ mobile không sinh thay đổi; sau khi kiểm không có nháp, focus + Enter tạo đúng 2 nháp. Desktop click sửa/lưu/xác nhận/hủy thành công. Chưa có bằng chứng đạt thao tác touch trên mobile; không quy lỗi ứng dụng hoặc công cụ khi chưa có phép phân biệt. Không chạy E2E tự động mới cho luồng này.

## Giới hạn và bước duyệt

- Model có thể diễn giải sai ngữ nghĩa dù đầu ra hợp schema. Hậu kiểm không chứng minh mọi yêu cầu được giữ đúng; chỉ phát hiện lịch trùng hoàn toàn, chưa phát hiện trùng nghĩa khi tiêu đề/ghi chú khác.
- Chỉ tạo đề xuất mới theo giờ/thứ/khoảng ngày. Chưa sửa lịch đã lưu bằng hội thoại, chưa thực thi trigger theo số đo, cách N giờ/ngày, ngoại lệ/ngày nghỉ/tháng, chưa UI task, RAG hoặc general agent runtime.
- Rate limit và in-flight giữ trong một tiến trình, chưa kiểm nhiều instance. Hội thoại không lưu server/localStorage; tải lại mất hội thoại nhưng khôi phục nháp còn hạn.
- Provider nhận câu nhập và lịch sử kèm ngày/giờ/múi giờ server; không tự thêm tên, subject ID hay số đo. **Free text không được khử định danh**, người dùng có thể tự nhập nội dung nhạy cảm; lần thử chỉ dùng dữ liệu tổng hợp.
- Chưa kiểm provider thật riêng cho summary/ask, PostgreSQL cho endpoint mới, chi phí, tải, Firefox/WebKit hay thiết bị thật. Không coi 6/6 là độ chính xác 100%.
- Chờ người dùng duyệt frontend preview trước khi đưa vào `/app` và `/app/assistant`, theo `AGENTS.md`. Không deploy/commit/push trong lượt này.
