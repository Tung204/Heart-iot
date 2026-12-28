# Tự động tạo nhóm lịch từ hội thoại — DEV preview

Kiểm ngày **26/11/2026 (UTC+7)** trên nhánh `v10-backend`, API/PGlite và browser cục bộ, chỉ dùng dữ liệu tổng hợp. Người dùng đã giao triển khai sau trao đổi về giảm hỏi/xác nhận vụn. Frontend mới tại `http://localhost:5173/app/assistant/automation-preview` chỉ có trong DEV, **chưa được duyệt áp dụng vào màn chính**. Mã báo cáo này không có nghĩa V11/RAG hoặc general agent đã hoàn thành. Không commit/push/merge/deploy trong lượt này.

## Thay đổi và phạm vi

- Command phân biệt yêu cầu thực hiện, xin gợi ý và yêu cầu thiếu dữ kiện. Yêu cầu rõ, đủ dữ kiện được tạo cả nhóm lịch; đề xuất chỉ trả `proposal`; thiếu dữ kiện trả `clarification` và giữ ngữ cảnh cho lời đáp. Sửa một proposal vẫn là proposal khi chưa được yêu cầu thực hiện.
- `POST /subjects/:id/assistant/commands`, `GET .../:requestKey`, `POST .../:requestKey/undo`: owner-only, schema v1, UUID requestKey. Receipt bền/fingerprint/lease xử lý replay, request bị ngắt và worker bị tiếp quản. Cùng key khác nội dung/hồ sơ bị 409. Model chạy ngoài transaction; trước commit kiểm lại quyền, phiên, tài khoản, ngày/múi giờ và kế hoạch. Cả nhóm lịch, audit và receipt commit cùng transaction.
- Gỡ toàn nhóm trong 15 phút bằng archive nghiệp vụ, lặp lại không gỡ thêm. Nếu một lịch đã sửa/đánh dấu/lưu trữ thì không gỡ một phần. Migration `0012` thêm `assistant_commands` và `care_reminders.revision`; các đường sửa/đánh dấu/lưu trữ dùng row lock/revision chung.
- Frontend ghi pending vào sessionStorage trước POST; nếu không lưu được thì chưa gửi. Mất phản hồi khóa yêu cầu mới; retry đúng key/payload. Reload chỉ GET receipt, không tự gửi lại lệnh. Có kết quả thì chỉ giữ receiptKey trong storage; đổi hồ sơ/quyền bỏ phản hồi muộn. Không dùng lời model để thông báo đã tạo; UI hiển thị kết quả ghi thật từ backend.
- Dùng cùng adapter/planner và nguồn local `moxuna` / `deepseek-v4.1-flash` từ Pi trong CC Switch do người dùng chọn. Không thay cấu hình Pi/CC Switch, không thêm dependency; chưa chọn provider production. Luồng `/plan` vẫn chỉ đọc và luồng nháp cũ vẫn yêu cầu confirm.

Contract và impact map ở [chương 15](../../docs/15-tu-dong-tao-lich.md). Raw text/history không lưu vào DB/audit; receipt chưa có retention theo tuổi để giữ idempotency. Provider nhận free text chưa khử định danh, nên dữ liệu tổng hợp của lần thử không chứng minh an toàn cho mọi nội dung người dùng tự nhập.

## Kiểm tự động

Chạy typecheck liên quan trước test, test tuần tự; hai package app không có lint script. Không chạy full suite. Các lượt có test trùng được báo riêng, không cộng dồn thành tổng mới.

| Phép kiểm | Kết quả |
| --- | --- |
| Typecheck API/web | Đạt |
| `assistant-commands.spec.ts`, `reminders.spec.ts`, `care-adherence.spec.ts`, `assistant-actions.spec.ts` | **57/57 trong 4 suite** |
| `AssistantAutomationPreview.test.tsx`, `AssistantPlannerPreview.test.tsx`, `AssistantConversation.test.tsx`, `AssistantReminders.test.tsx`, `routeScope.test.ts` | **42/42 trong 5 file** |
| `assistant-planner.spec.ts` + `assistant-commands.spec.ts` ở lượt trước hai test command bổ sung | **58/58 trong 2 suite**; không phải tổng của bản cuối |
| `openapi.spec.ts` | **1/1** |
| Generate/check OpenAPI | Đạt; **83 paths** |
| API build + web production build | Đạt |
| Migration `0012` trên DB preview | Runtime áp dụng thành công; API/browser dùng schema mới |
| Syntax script smoke + Python builder | `node --check` và `py_compile` đạt |
| HTML build + `tools/docs/build.py --check` | Đạt; **426 liên kết / 315 ID / 23 mục**, khớp nguồn |
| Payload mẫu + diff | **5/5** payload parse bằng schema; `git diff --check` đạt |

Nhóm backend kiểm quyền owner/caregiver/outsider, thu hồi quyền/phiên khi chờ model, replay khác payload/scope, batch rollback, lease hết hạn/worker cũ, proposal/clarification/unavailable, undo lặp/hết hạn/sau sửa/completion/archive và đường sửa sau undo. Nhóm web kiểm created không đi qua draft/confirm, hội thoại chưa thực hiện, retry giữ payload/key, reload chỉ đọc receipt, đổi hồ sơ bỏ phản hồi muộn, undo conflict và dữ liệu recovery hỏng. PGlite không chứng minh row-lock race trên PostgreSQL thật.

Lệnh test chính:

```text
pnpm --filter @heart-iot/api typecheck
pnpm --filter @heart-iot/web typecheck
pnpm --filter @heart-iot/api test --runTestsByPath test/assistant-commands.spec.ts test/reminders.spec.ts test/care-adherence.spec.ts test/assistant-actions.spec.ts
pnpm --filter @heart-iot/web test src/features/assistant/AssistantAutomationPreview.test.tsx src/features/assistant/AssistantPlannerPreview.test.tsx src/features/assistant/AssistantConversation.test.tsx src/features/assistant/AssistantReminders.test.tsx src/app/routeScope.test.ts
```

## Provider thật: 8/8 phép kiểm

Script [assistant-command-smoke.mjs](../../backend/scripts/assistant-command-smoke.mjs) gọi API localhost bằng tài khoản owner tổng hợp, tuần tự; không tự retry. Lần hoàn tất chạy **01:11:02–01:11:24 ngày 26/11/2026 (UTC+7)**: **8/8 phép kiểm, 6 lượt model**, `baselineUnchanged=true`. Evidence [provider-smoke.json](evidence/v11c-assistant-automation/provider-smoke.json).

| Phép kiểm | Kết quả | Thời gian HTTP |
| --- | --- | --- |
| Từ mai, đi bộ ngày thường 7h, cuối tuần 8h30 trong 2 tuần | `created`, 2 lịch: T2–T6 07:00, T7/CN 08:30; **27/11–10/12/2026** | 5.736 ms |
| Replay cùng requestKey và đọc receipt | Cùng kết quả/ID, không tạo thêm | 11 ms |
| Xin gợi ý đủ dữ kiện | `proposal`, không ghi lịch | 3.754 ms |
| Sửa một phần proposal | Vẫn `proposal`, giữ phần không sửa | 3.689 ms |
| Nhắc uống thuốc sau ăn, chưa có giờ | `clarification`, không ghi lịch | 3.177 ms |
| Bổ sung 8h mỗi ngày từ mai trong 7 ngày | `created`, giữ việc/ghi chú trước; **27/11–03/12/2026** | 2.740 ms |
| Trộn lịch theo giờ với điều kiện nhịp tim | `unsupported`, không ghi một phần | 2.476 ms |
| Undo lặp và replay create | `undone`, không hồi sinh lịch | 26 ms |

Thời gian trên là từng phép kiểm của một lần chạy, không phải p95/benchmark/SLA. Script cleanup đúng các nhóm nó tạo rồi đối chiếu toàn bộ danh sách lịch với baseline; không xóa lịch có sẵn. Không suy rộng kết quả sang summary/ask hoặc độ chính xác 100%.

### Hai lượt trước chưa đạt

- **01:07:54–01:08:17:** 6/8. Harness đọc sai envelope `saved.some`, trong khi contract trả `{items}`; đã sửa thành `saved.items.some` ở hai phép kiểm. API đã tạo/gỡ được và baseline vẫn nguyên. Giữ [evidence ban đầu](evidence/v11c-assistant-automation/provider-smoke-initial-harness.json).
- **01:08:41–01:08:51:** 4/7; ba request HTTP 429 vì chạy sát lần trước, chạm giới hạn 8 request/phút. Một lượt bổ sung phụ thuộc clarification không chạy vì không có kết quả trước, nên assertion đủ 8 cũng fail. Đã đọc lỗi, giữ [evidence rate limit](evidence/v11c-assistant-automation/provider-smoke-rate-limit.json), chờ qua cửa sổ rồi chạy lại; không nâng giới hạn hoặc nới assertion. Baseline vẫn nguyên.

Một số receipt của request bị 429 ở lượt thứ hai có thể còn `processing` với lease đã giải phóng, không có lịch. Không tuyên bố mọi receipt của các lượt thử đã `undone`; kết quả cleanup xác minh danh sách lịch, không xóa lịch sử receipt.

## Browser với API thật

Orca embedded browser, PGlite riêng `.data/v11b-planner-preview`, một API dùng data dir này. Baseline **3 lịch**. Không điều khiển điện thoại, không chạy E2E tự động mới.

1. Desktop **1280 × 900**, gửi “Từ ngày mai, nhắc đi bộ ngày thường lúc 7h, cuối tuần 8h30 trong 2 tuần” bằng nút Gửi. UI báo **Đã tạo 2 lịch**, API có **5 lịch**. Hai lịch mới đúng giờ/thứ và **27/11–10/12/2026**.
2. Sau kết quả, sessionStorage chỉ giữ receiptKey, không còn raw text/history. Reload hiển thị lại kết quả; API vẫn **5 lịch**, receipt `created`. Evidence [sau reload](evidence/v11c-assistant-automation/browser-after-reload.json).
3. Mobile viewport **390 × 844**, scale 1, mobile/coarse pointer: `scrollWidth=390`, `overflow=false`, một H1. Click Gỡ qua Orca không tạo thay đổi, kể cả sau cuộn cho nút hiện đầy đủ. Chưa xác định nguyên nhân thuộc app hay công cụ.
4. Focus + Enter trên nút Gỡ thành công: UI “Đã gỡ 2 lịch vừa tạo”. Đọc API còn đúng **3 lịch với các ID baseline**, receipt `undone`. Evidence [sau gỡ](evidence/v11c-assistant-automation/browser-after-undo.json).

Receipt browser: `a2e5fabb-523f-400e-8001-afbf5a406f96`. Các JSON evidence chỉ có response tổng hợp đã lọc, không lưu cookie/token/header. Ảnh đã mở xem:

- [Desktop sau tạo](evidence/v11c-assistant-automation/desktop-created.png).
- [Mobile sau tạo](evidence/v11c-assistant-automation/mobile-created.png).
- [Vùng nút thao tác mobile](evidence/v11c-assistant-automation/mobile-actions.png).
- [Mobile sau gỡ](evidence/v11c-assistant-automation/mobile-undone.png).

Đây là browser desktop mô phỏng viewport mobile. Gỡ bằng bàn phím đạt **không chứng minh click/touch mobile đạt**; chưa báo hoàn tất E2E mobile. Lịch baseline giữ nguyên sau phép kiểm.

## Giới hạn còn lại

- Model có thể sai ngữ nghĩa dù JSON hợp lệ; chưa có tập đánh giá độc lập, kiểm chi phí hoặc tải. Chưa phát hiện trùng nghĩa giữa các lịch khác tên/ghi chú.
- Chỉ tạo lịch mới theo giờ/thứ/khoảng ngày, không sửa lịch đã lưu bằng hội thoại; chưa hỗ trợ điều kiện số đo, cách N giờ/ngày, ngoại lệ/tháng, UI task, RAG hoặc general agent/scheduler AI.
- Chưa kiểm command/row-lock race trên PostgreSQL thật, nhiều instance hoặc restart giữa commit và response bằng process thật. Test mô phỏng lease/recovery không thay các phép kiểm này. Rate limit/in-flight vẫn ở một process.
- SessionStorage recovery hỏng khóa composer và giữ dữ liệu cũ, chưa có UI reset riêng. Reload proposal/clarification đã hoàn tất mất ngữ cảnh hội thoại; pending vẫn giữ payload/history. Nút gỡ chưa tự khóa khi hết hạn, backend trả 409. Mất phản hồi undo chưa có recovery riêng, có thể bấm lại theo idempotency.
- Chưa kiểm Firefox/WebKit, touch mobile, thiết bị thật, provider riêng cho summary/ask hoặc chính sách giữ dữ liệu production. Frontend mới cần người dùng duyệt preview theo `AGENTS.md` trước khi đưa vào Hôm nay/Trợ lý.
