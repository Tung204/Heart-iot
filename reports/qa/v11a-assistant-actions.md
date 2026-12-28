# Trợ lý web — hành động có kiểm soát (FR-21 backend + web lịch nhắc)

Ngày: **21/11/2026**; cập nhật **25/11/2026**. Phạm vi hiện tại: backend và lịch nhắc trong hội thoại trên `/app` cùng `/app/assistant`; người dùng đã duyệt preview và luồng đã được áp dụng vào mã cục bộ. Chưa deploy hay nghiệm thu với giảng viên. Các mục có ngày bên dưới giữ bằng chứng theo từng lượt.

## Đã làm

- Contract `packages/contracts/src/assistant.ts`:
  - capability `care_reminder.create` và `maintenance_task.create`; schema câu lệnh `from-text` và `update`;
  - catalog việc trợ lý **được/không được** làm;
  - trạng thái nháp `draft|confirmed|cancelled|expired`;
  - schema tạo/xem/xác nhận/hủy nháp.
- Bảng `assistant_drafts` + migration `0009_dapper_gladiator.sql`; payload nháp được validate lại khi xác nhận.
- API:
  - `GET /subjects/:id/assistant/capabilities`;
  - `POST /subjects/:id/assistant/drafts` (chỉ chủ hồ sơ, **không ghi** `care_reminders`/`maintenance_tasks`);
  - `POST /subjects/:id/assistant/drafts/from-text` (parser rule-based cho câu đơn giản, không LLM);
  - `PATCH /assistant/drafts/:id` (sửa preview còn hạn trước confirm);
  - `GET /subjects/:id/assistant/drafts` (nháp còn hạn, owner-only);
  - `requestKey` tùy chọn trên hai endpoint tạo nháp, unique theo actor;
  - `GET /assistant/drafts/:id`;
  - `POST /assistant/drafts/:id/confirm` (tạo lịch nhắc hoặc việc bảo trì trong cùng transaction với cập nhật nháp);
  - `POST /assistant/drafts/:id/cancel`.
- Audit `assistant.draft.create|confirm|cancel`; metadata không chứa tiêu đề/ghi chú/liều thuốc.
- `RemindersService.createWithTx` và `MaintenanceService.createTaskWithTx` dùng chung phần ghi giữa API thường và xác nhận nháp.

## Ranh giới can thiệp

**Được:** tạo nháp lịch nhắc chăm sóc và nháp việc bảo trì thiết bị, để người dùng xem trước và xác nhận.

**Không được:** tự xác nhận/đóng/hủy cảnh báo, đổi cấu hình/ngưỡng thiết bị, cấp/thu quyền, xóa dữ liệu, chẩn đoán/kê đơn, tự gửi tin khẩn, điều khiển firmware. Catalog này được trả qua API để UI hiển thị; backend vẫn kiểm quyền ở từng endpoint.

Prompt summary/ask của trợ lý cũng được bổ sung quy tắc **không tự tạo/sửa/xóa** lịch nhắc, cảnh báo, công việc hay quyền; câu trả lời chat không thay cho preview/confirm.

**Đã có:** parser rule-based cho câu đơn giản (giờ, hằng ngày, thứ 2–6, “mai”), từ chối liều lượng/khoảng phức tạp, hiểu “trong N ngày/tuần” và ngày kết thúc dạng ngày/tháng(/năm); mặc định cả tuần, dời sang mai nếu mọi giờ hôm nay đã qua. Giao diện lịch nhắc trên màn chính cho xem/sửa/xác nhận/hủy và khôi phục nháp còn hạn. **Chưa có:** hiểu câu phức tạp/LLM, UI nháp bảo trì, nháp xuất phiếu; parser chỉ áp dụng cho lịch nhắc.

## Kiểm chứng thật ngày 21–22/11/2026

| Lệnh/hạng mục | Kết quả |
| --- | --- |
| `backend/test/assistant-actions.spec.ts` | **11/11 test pass** |
| `backend/test/assistant-draft-parser.spec.ts` | **11/11 test pass** (thêm 4 test ngày kết thúc) |
| Full API (22/11/2026) | **35 suite / 325 test pass** |
| Randomized seed `20261121` | **325/325 test pass** |
| `pnpm -r typecheck`, `nest build` | pass |
| Docs `--check` | khớp nguồn, **373 liên kết/296 ID/22 mục** |

Test kiểm: catalog owner/caregiver/outsider; tạo nháp không ghi lịch/task; xác nhận tạo đúng một bản ghi; xác nhận lặp không nhân đôi; caregiver 403/outsider 404; nháp hết hạn → 409 + `expired`; hủy/digest sai không tạo lịch; sửa nháp trước confirm dùng nội dung mới; danh sách chỉ trả nháp còn hạn; `requestKey` lặp trả cùng nháp, khác nội dung → 409; nháp task sửa rồi confirm tạo task đúng một lần; thiết bị đã tháo làm confirm 400 và transaction giữ nháp `draft`; audit không chứa nội dung nháp. Parser kiểm giờ/ngày, hằng ngày, thứ 2–6, nhiều giờ, “mai”, giờ đã qua, ngày kết thúc có/không năm; từ chối liều/thiếu giờ/ngày không hợp lệ/trước ngày bắt đầu/bị lặp.

## Cập nhật 21/11/2026 — ngày kết thúc cho nháp lịch nhắc

- `PARSER_VERSION` tăng từ **1 lên 2**; audit `assistant.draft.create` từ `from-text` ghi `parserVersion: 2`.
- Hỗ trợ `đến/tới [hết] [ngày] dd/mm[/yyyy]`; không có năm dùng năm của `startsOn`.
- Không tự đoán năm kế tiếp: ngày kết thúc trước `startsOn` trả 422 `end_before_start`; ngày không tồn tại trả `invalid_end_date`; nhiều cụm ngày trả `ambiguous_end_date`.
- Khoảng tương đối như “trong 7 ngày” vẫn bị từ chối (`unsupported_end`); ngày bắt đầu khác “hôm nay/mai” vẫn bị từ chối.
- Test parser tăng **7 → 11**; full API **325 test/35 suite** (22/11/2026), randomized **325/325**. Docs `--check` **373 liên kết/296 ID/22 mục**. OpenAPI không đổi vì schema `from-text` không đổi.

## Cập nhật 22/11/2026 — nháp việc bảo trì

- Thêm capability `maintenance_task.create`; contract `assistantDraftSchema`/`createAssistantDraftSchema` dùng discriminated union, input task bỏ `subjectId` vì hồ sơ nằm trên path.
- Nháp task lưu payload có cấu trúc (`deviceId`, `kind`, `title`, `priority`, `dueAt`, `notes`) trong `assistant_drafts`; **không cần migration** vì cột `capability`/`payload` đã tổng quát.
- `confirm` nhánh task gọi `MaintenanceService.createTaskWithTx` trong cùng transaction, kiểm lại thiết bị còn gắn hồ sơ; lỗi làm cuộn cả trạng thái nháp. Kết quả trả `result.type = maintenance_task`.
- `PATCH` chọn schema theo capability đã lưu; `requestKey` vẫn unique theo actor và so cả capability/nội dung.
- Thêm 2 test trong `assistant-actions.spec.ts`: luồng tạo nháp → sửa → confirm task và rollback khi thiết bị đã tháo; tổng **11/11**.

## Cập nhật 25/11/2026 — thời hạn ngày/tuần và sửa thứ

Mục tiêu: phát triển FR-21 từ hiện trạng thành lịch chăm sóc có thời hạn; giữ bước xem trước và xác nhận. Không thêm dependency, endpoint, migration hoặc UI.

- Parser v3 nhận “trong N ngày/tuần”, N nguyên dương, ngày kết thúc bao gồm cả ngày bắt đầu; dùng `common/local-date.ts` và timezone hồ sơ. Tuần là 7 ngày lịch, không phải 7 occurrence. Kiểm số nguyên an toàn và phạm vi ngày ISO bốn chữ số.
- Sửa mapping thứ: “thứ 2–thứ 6” → `[1,2,3,4,5]`; thứ Bảy/Chủ nhật → `[6,7]`. Test cũ kỳ vọng `[2,3,4,5,6]` trái contract nên được sửa theo bất biến ISO, không thay contract để khớp lỗi parser.
- Từ chối nhiều thời hạn, duration + ngày kết thúc, số không hợp lệ và các cụm khoảng phức tạp chưa hỗ trợ. Kiểm hồi quy câu “8h tối ngày mai”: bỏ dấu không được nhầm “tối” thành giới từ “tới”.
- Audit tăng `parserVersion` 2 → 3. Lịch và nháp cũ không được tự chuyển đổi; cần chủ hồ sơ kiểm lại thứ trước khi tiếp tục dùng hoặc xác nhận. Không thể dịch toàn bộ mảng ngày trong DB vì có lịch tạo từ biểu mẫu vốn đã đúng.

### Bản đồ ảnh hưởng

| Đường dữ liệu | Xử lý trong lượt này |
| --- | --- |
| `from-text` → parser → nháp/preview/audit | Đổi cách phân tích thời hạn và mapping thứ; kiểm `createReminderSchema`, tăng phiên bản parser |
| confirm → transaction → `care_reminders` | Giữ quyền và transaction hiện có; test preview không tạo lịch, retry tạo cùng nháp, confirm lặp chỉ tạo một lịch |
| reminders → scheduler/tổng hợp → nhãn UI/export | Đối chiếu contract ISO và helper dùng chung; test lịch thật đã lưu qua `buildCareAdherence` có 5 occurrence trong một tuần, cuối tuần bằng 0; không đổi consumer |
| Dữ liệu đã lưu, AI summary/ask, task draft, cảnh báo | Không migrate lịch cũ; không thêm quyền/tool, không đổi luồng cảnh báo hoặc parser việc bảo trì |

### Kiểm chứng ngày 25/11/2026

Chạy tuần tự trên Windows, nhánh `v10-backend`; Node v24.22.2, pnpm 12.5.1, TypeScript 5.9.3, Jest 30.5.2; integration dùng PGlite và dữ liệu tổng hợp.

| Lệnh | Kết quả |
| --- | --- |
| `pnpm --filter @heart-iot/api typecheck` | Đạt; package chưa có script lint |
| `pnpm --filter @heart-iot/api test --runTestsByPath test/assistant-draft-parser.spec.ts` | 43/43; gồm ngày thường/mai/giờ đã qua, từng thứ, nhiều thời hạn, ngày nhuận/qua năm, timezone/DST và khoảng sai |
| `pnpm --filter @heart-iot/api test --runTestsByPath test/assistant-actions.spec.ts` | 12/12; gồm preview → confirm → tổng hợp, idempotency và lỗi 422 không ghi thêm nháp |

Kiểm tài liệu: build contracts đạt; `node tools/docs/check-examples.mjs` đạt 5/5 payload. HTML được sinh lại từ Markdown; kiểm liên kết/ID và đối chiếu nguồn bằng `build.py --check`.

Không chạy lại full suite, web/E2E, PostgreSQL hoặc provider thật trong lượt này. Các số toàn bộ API ở phần trước là bằng chứng có ngày của các lượt cũ, không phải kết quả của parser v3. Chưa kiểm việc gửi thông báo theo đồng hồ thực và chưa đánh giá chất lượng diễn giải trên tập câu người dùng ngoài grammar đã nêu.

## Cập nhật 25/11/2026 — preview lịch nhắc trong hội thoại

Mục này lưu kết quả ở giai đoạn preview trước khi được duyệt; trạng thái sau khi áp dụng vào màn chính nằm ở mục kế tiếp.

### Hành vi và contract

- Route `/app/assistant/preview` chỉ đăng ký khi `import.meta.env.DEV`. `/app` và `/app/assistant` giữ giao diện hiện tại. Giao diện mới có nhãn “Xem trước”, hai chế độ do người dùng chọn: “Đặt lịch nhắc” và “Hỏi dữ liệu”. Chưa được người dùng chấp nhận áp dụng chính thức.
- Thẻ nháp hiển thị tiêu đề, loại, giờ/thứ, khoảng ngày, timezone, ghi chú, trạng thái bật/tắt và hạn xác nhận. Dùng lại `ReminderForm` để sửa qua PATCH nháp; xác nhận mới ghi lịch, sau đó có liên kết xem lịch tại `/app/care`.
- Tải lại trang khôi phục nháp còn hạn từ server; chặn bấm lặp, giữ `requestKey` khi retry cùng yêu cầu; không tự retry mutation. Reset theo hồ sơ/quyền và bỏ phản hồi muộn A → B → A; query nằm dưới scope hồ sơ để purge khi thu hồi quyền. Hết hạn khóa thao tác; 403/404 ẩn nội dung; 409 hoặc mất phản hồi PATCH yêu cầu tải lại nháp.
- **Thay đổi contract cho caller:** `POST /assistant/drafts/:id/confirm` bắt buộc body `{ "previewDigest": "<64 ký tự hex thường>" }`, áp dụng cả `care_reminder.create` và `maintenance_task.create`. Thiếu/sai body → 422. Backend khóa row trong transaction rồi so digest client đã xem với nháp hiện tại, trước cả nhánh `confirmed`; stale → 409, retry đúng digest vẫn idempotent. Cách cũ chỉ kiểm digest payload nội bộ không chặn trường hợp nháp bị sửa ở tab khác trước lúc confirm bắt đầu.
- Không thêm dependency/migration. Không gọi provider AI và không thay đường cảnh báo.

### Bản đồ ảnh hưởng của preview và confirm

| Đường ảnh hưởng | Thay đổi/kiểm chứng |
| --- | --- |
| Shared contract → controller → service | `confirmAssistantDraftSchema` + validation body; kiểm digest client dưới khóa transaction; áp dụng cả reminder/task |
| Frontend API → card → cache hồ sơ | Gửi digest đã hiển thị, PATCH chỉ sửa nháp, refresh sau xung đột; invalidation reminders/adherence/visit-report sau confirmed |
| Form/route dùng chung | `ReminderForm` nhận dữ liệu nháp và nhãn submit tùy chọn; route DEV; kiểm hồi quy CarePage/AssistantPage/AssistantReminders/routeScope |
| Caller khác → contract artifact | Cập nhật confirm trong test và `postgres-smoke.mjs`; sinh lại OpenAPI; smoke PostgreSQL thật chưa chạy lại |
| Quyền/hết hạn/mất kết nối | Test caregiver, 403, hết hạn, retry giữ khóa, PATCH mất phản hồi, digest stale và phản hồi hồ sơ cũ |

### Kiểm chứng tự động

Chạy tuần tự trong từng nhóm kiểm; API integration dùng PGlite và dữ liệu tổng hợp. Không có script lint trong package API/web; bắt đầu bằng typecheck liên quan.

| Lệnh/hạng mục | Kết quả ngày 25/11/2026 |
| --- | --- |
| `pnpm build:contracts` | Đạt |
| `pnpm --filter @heart-iot/api typecheck` và `pnpm --filter @heart-iot/web typecheck` | Đạt |
| API `assistant-actions.spec.ts` + `assistant-draft-parser.spec.ts` | **56/56**, gồm 13 actions + 43 parser |
| Web `AssistantActionsPreview.test.tsx`, `AssistantPage.test.tsx`, `AssistantReminders.test.tsx`, `CarePage.test.tsx`, `routeScope.test.ts` | **61/61 trong 5 file** |
| `pnpm --filter @heart-iot/api build` và `pnpm --filter @heart-iot/web build` | Đạt |
| `pnpm openapi:check` | Đạt, artifact khớp schema nguồn |
| API `openapi.spec.ts` | **1/1**, route contract khớp |
| `node tools/docs/check-examples.mjs` | **5/5**, payload mẫu đúng schema |
| HTML build + `--check` | Đạt, khớp nguồn; **394 liên kết, 302 ID, 22 mục** |
| `git diff --check` | Đạt |

Web kiểm tạo/sửa/xác nhận digest mới một lần, retry sau lỗi mạng, khôi phục/hủy, xung đột/mất phản hồi PATCH buộc tải lại, nháp hết hạn trong tab, 403, caregiver chỉ hỏi dữ liệu, đổi hồ sơ A → B → A và màn chính chưa bật hành động. API bổ sung kiểm body confirm thiếu/sai → 422; digest client cũ → 409 trước/sau confirmed và retry digest đúng không nhân bản.

### Kiểm trực tiếp trên trình duyệt

Orca browser dùng Vite cổng 5173, API đã build cổng 3000 và PGlite riêng `.data/v11assistant-preview` với seed tổng hợp; không cấu hình AI provider/MQTT/Web Push. Thực hiện tối 25/11/2026 theo Asia/Ho_Chi_Minh, sau 08:00.

1. Ban đầu danh sách có **2 lịch**. Nhập “nhắc tôi đi bộ lúc 8h thứ 2 đến thứ 6 trong 1 tuần”; preview hiển thị **08:00, T2–T6, 26/11/2026 → 02/12/2026**, timezone `Asia/Ho_Chi_Minh`. API danh sách vẫn **2 lịch**.
2. Sửa tiêu đề thành “Đi bộ buổi sáng”, bấm “Cập nhật bản nháp”; card cập nhật và focus về tiêu đề, API vẫn **2 lịch**.
3. Bấm “Xác nhận lưu lịch” bằng bàn phím; UI báo đã lưu, API có **3 lịch** với đúng một lịch mới: `times=["08:00"]`, `weekdays=[1,2,3,4,5]`, `startsOn=2026-11-26`, `endsOn=2026-12-02`. Liên kết “Xem lịch nhắc” mở `/app/care` và hiển thị lịch đúng.
4. Tạo nháp “nhắc tôi uống nước lúc 10h ngày mai trong 2 ngày”, tải lại trang; nháp được khôi phục với khoảng 26–27/11/2026. Hủy nháp hiện “Nháp đã hủy; không tạo lịch nhắc.”; API danh sách vẫn **3 lịch**.
5. Desktop **1440 × 1000**, `scrollWidth=1425 ≤ innerWidth=1440`; mobile viewport **390 × 844**, `scrollWidth=390 = innerWidth=390`. Đã mở xem ảnh: nội dung ngày/timezone và các nút đủ chỗ, không tràn ngang. Đây là viewport mô phỏng trên browser desktop, chưa kiểm điện thoại thật.
6. Console sau điều hướng/tải lại và hủy nháp chỉ có log Vite/React DevTools, không có error trong log được đọc; không dùng kết quả này để khẳng định mọi màn không có lỗi.

Ảnh đã kiểm: [desktop](evidence/v11-assistant-actions/desktop.png), [mobile](evidence/v11-assistant-actions/mobile.png). Ảnh chụp card đã sửa trước bước xác nhận.

Chưa chạy lại full suite, bộ E2E tự động, PostgreSQL thật, provider hoặc firmware cho thay đổi này. Kiểm browser trên không chứng minh scheduler đã gửi thông báo theo đồng hồ thực hoặc khả dụng với người cao tuổi. Giao diện sản phẩm chỉ được áp dụng sau bước duyệt theo `AGENTS.md`.

## Cập nhật 25/11/2026 — áp dụng frontend sau khi người dùng duyệt

Người dùng trả lời **“ok”** cho đề nghị đưa preview vào màn chính. Luồng lịch nhắc đã được áp dụng trong mã cục bộ ngày 25/11/2026. Xác nhận này chỉ dành cho giao diện FR-21 đã xem; không thay trạng thái của các preview v9/v10 khác, không phải deploy hoặc nghiệm thu của giảng viên.

### Hành vi sau khi áp dụng

- `/app` và `/app/assistant` cùng dùng `AssistantConversation`; bỏ nhãn “Xem trước”. Route `/app/assistant/preview` cũ chỉ đăng ký trong DEV và redirect sang `/app/assistant`.
- Chủ hồ sơ mặc định Đặt lịch nhắc; người chăm sóc mặc định Hỏi dữ liệu, không được tạo nháp. Giữ luồng hỏi nhiều lượt, ba gợi ý chỉ điền nội dung, validation, trạng thái đang trả lời, thông báo quyền/429 và dữ liệu dẫn nguồn.
- Tách lỗi và khóa retry theo chế độ. Chuyển qua lại giữa đặt lịch/hỏi không xóa lỗi 403 để mở lại gửi; hỏi thành công không làm mất `requestKey` của nháp bị mất phản hồi. Retry cùng yêu cầu vẫn dùng khóa cũ.
- Component được reset theo hồ sơ/quyền; phản hồi muộn sau A → B → A bị bỏ. Giữ card xem/sửa/xác nhận/hủy, khôi phục nháp và invalidation sau khi lưu. Màn Hôm nay vẫn có trạng thái, liên hệ, cảnh báo và lịch cần làm độc lập với trợ lý.
- Không đổi backend, contract, dependency hoặc migration trong bước áp dụng frontend này.

### Kiểm chứng sau khi áp dụng

Chạy tuần tự ngày 25/11/2026, nhánh `v10-backend`. Package web chưa có script lint nên bắt đầu bằng typecheck.

| Lệnh/hạng mục | Kết quả |
| --- | --- |
| `pnpm --filter @heart-iot/web typecheck` | Đạt |
| `pnpm --filter @heart-iot/web test src/features/assistant/AssistantConversation.test.tsx src/features/assistant/AssistantPage.test.tsx src/features/assistant/AssistantReminders.test.tsx src/app/routeScope.test.ts` | **47/47 trong 4 file**, lượt cuối lúc 23:06 theo Asia/Ho_Chi_Minh |
| `pnpm --filter @heart-iot/web build` | Đạt, 310 module |

Các test bao phủ hành vi màn chính mới, hồi quy hỏi/nhắc hôm nay/quyền/hồ sơ, lỗi 403 giữ qua chuyển chế độ và retry nháp sau một lượt hỏi thành công. File `AssistantActionsPreview.test.tsx` của giai đoạn trước được đổi thành `AssistantConversation.test.tsx`. Không chạy lại API/CarePage trong bước này vì không sửa backend hoặc form dùng chung; các số 56 API và 61 web phía trên thuộc lượt preview.

Kiểm trực tiếp bằng Orca browser với cùng API thật/PGlite và seed tổng hợp:

1. Mở `/app`, thấy “Trợ lý của bạn” cùng hai chế độ, không có nhãn preview. Nhập “Nhắc tôi đi bộ lúc 8h thứ 2 đến thứ 6 trong 1 tuần”; card hiển thị 08:00, T2–T6, 26/11/2026 → 02/12/2026, `Asia/Ho_Chi_Minh`. Số lịch vẫn 3; hủy nháp bằng bàn phím báo đã hủy và API vẫn 3 lịch.
2. Chuyển Hỏi dữ liệu, bấm “Nhịp tim tuần này” chỉ điền câu hỏi, chưa có câu trả lời. Bấm gửi trả nội dung theo mẫu với nhãn dữ liệu mô phỏng, nguồn và giới hạn khi chưa cấu hình AI provider.
3. `/app/assistant` có cùng giao diện; `/app/assistant/preview` redirect đúng về `/app/assistant` trong DEV.
4. Desktop 1440 × 1000 có `scrollWidth=1425`; mobile viewport 390 × 844 có `scrollWidth≤390`. Đã mở xem ảnh: thẻ lịch và nút không tràn ngang. Đây là viewport mô phỏng trên desktop, chưa kiểm điện thoại thật.
5. Console được đọc sau các thao tác và điều hướng chỉ có log Vite/React DevTools, không có error; kết quả giới hạn trong lượt kiểm này.

Ảnh màn chính đã kiểm: [desktop](evidence/v11-assistant-actions/main-desktop.png), [mobile](evidence/v11-assistant-actions/main-mobile.png). Nháp trong ảnh đã được hủy sau khi chụp.

Tài liệu được cập nhật cùng thay đổi; payload mẫu, HTML sinh lại/`--check` và `git diff --check` được kiểm trước khi bàn giao. Không chạy full suite, E2E tự động, PostgreSQL thật hoặc provider thật trong bước áp dụng này.

## Giới hạn hiện tại

- FR-21 đã có backend + web lịch nhắc trên màn chính, **chưa phải trợ lý hội thoại tự hiểu yêu cầu**. Parser chỉ là rule-based cho câu đơn giản, không gọi LLM, hiểu ngày kết thúc và thời hạn nguyên ngày/tuần nhưng chưa hiểu câu phức tạp hoặc khoảng tháng/năm.
- Giao diện lịch nhắc đã được người dùng duyệt và áp dụng vào mã cục bộ; UI nháp bảo trì chưa có. Không thay trạng thái duyệt của preview UI v10 ở nhánh khác.
- Chưa có nháp xuất phiếu; parser câu lệnh vẫn chỉ cho lịch nhắc. Retention cho nháp đã hết hạn có thể bật qua `RETENTION_ASSISTANT_DRAFT_DAYS` (mặc định tắt, xem `v12-retention.md`).
- Chưa kiểm PostgreSQL thật, tải đồng thời nhiều instance hay provider AI thật.
- Không thay đổi đường cảnh báo; trợ lý không có quyền ack/resolve/cancel.

## File chính

- `packages/contracts/src/assistant.ts`
- `backend/src/assistant/{assistant-actions.service,assistant-draft-parser,assistant.controller,assistant.module}.ts`
- `backend/src/reminders/reminders.service.ts`
- `backend/src/maintenance/maintenance.service.ts`
- `backend/src/database/schema.ts`, `backend/drizzle/0009_dapper_gladiator.sql`, `0011_absent_pete_wisdom.sql`
- `backend/test/assistant-actions.spec.ts`, `backend/test/assistant-draft-parser.spec.ts`
- `frontend/src/features/assistant/{AssistantConversation,ReminderDraftCard}.tsx`, `assistant-actions.css`, `api.ts`
- `frontend/src/features/assistant/AssistantConversation.test.tsx`, `frontend/src/features/care/ReminderForm.tsx`
