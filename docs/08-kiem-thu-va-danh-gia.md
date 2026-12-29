# Kiểm thử và đánh giá

**Trạng thái 24/11/2026:** có thêm backend V10a (leo thang cảnh báo trong ứng dụng), nền tảng V10b (Web Push sau cờ), ingest MQTT sự kiện/ACK thử nghiệm, retention tùy chọn mặc định tắt, FR-21 backend cho nháp lịch nhắc và nháp việc bảo trì (parser chỉ cho lịch nhắc), quan sát job nền admin, tổng hợp outbox admin và OpenAPI cho quản trị, trợ lý, hồ sơ/số đo/phiếu đi khám/cảnh báo/thiết bị/chia sẻ chăm sóc/lịch nhắc/liên hệ khẩn cấp/bảo trì/cấu hình chính sách/thông báo/xác thực/studio/ingest telemetry/health/realtime; số mới nhất ngày 23/12/2026 (sau khi đổi giao diện hướng B và sửa hai test phụ thuộc ngày chạy): API **36 suite/335 test**, web **47 file/403 test**, contracts **10 test**, simulator **23 test** (máy cục bộ) và E2E **90/90** (30 × Chromium/Firefox/WebKit, CI run 51200490173). Các lát cắt phần mềm v1–v7 đã có test tự động và kết quả chạy thật trên dữ liệu tổng hợp; **chưa** có kết quả cho firmware, độ chính xác té ngã, Web Push thật trên trình duyệt, MQTT thật/benchmark PostgreSQL, khả dụng người cao tuổi hoặc p95. Đã có smoke PostgreSQL 17 thật (local + CI) và CI GitHub pass ngày 24/11/2026 và 23/12/2026 (run 51200490173). Ma trận T-01…T-15 dưới đây là thiết kế phép kiểm; chỉ dòng có bằng chứng trong bảng “Bằng chứng chạy” mới được coi là đã chạy một phần.

## Bằng chứng ngày 30/12/2026 — ghép giao diện master với tính năng v25 (v26)

API 692/692, web 544/544, E2E 114/114 trên ba trình duyệt. Quyết định, lỗi tìm thấy và phần chưa kiểm nằm trong [báo cáo v26](../reports/qa/v26-hop-nhat-giao-dien.md).

## Bằng chứng ngày 29/12/2026 — rà từng màn hình, lịch sử trò chuyện (v25)

API 688/688, web 541/541, E2E 108/108 trên ba trình duyệt. Chụp mọi trang với tài khoản có dữ liệu, tài khoản mới tinh và người xem cùng, ở 1400×800, 1024×768, 1920×1000 và 390×844. Lỗi tìm thấy và phần chưa kiểm nằm trong [báo cáo v25](../reports/qa/v25-ra-soat-man-hinh.md).

## Bằng chứng ngày 29/12/2026 — hướng dẫn chăm sóc có nguồn (v24)

API 678/678, web 523/523, E2E 99/99 trên ba trình duyệt. Nguồn, quyết định và phần chưa kiểm nằm trong [báo cáo v24](../reports/qa/v24-huong-dan-cham-soc.md).

## Bằng chứng ngày 29/12/2026 — gọn các màn còn lại, đặt lịch tức thì (v23)

API 630/630, web 516/516, E2E 96/96 trên ba trình duyệt. Phạm vi, quyết định và phần chưa kiểm nằm trong [báo cáo v23](../reports/qa/v23-gon-man-hinh.md).

## Bằng chứng ngày 28/12/2026 — trợ lý một khung, ghép vòng đeo, gọn các màn (v22)

Phạm vi, kết quả chạy, quyết định và phần chưa kiểm nằm trong [báo cáo v22](../reports/qa/v22-tro-ly-va-ghep-vong.md).

## Bằng chứng ngày 28/12/2026 — trang công khai và nhãn mô phỏng (v21)

API 573/573, web 489/489, E2E 96/96 trên ba trình duyệt. Lỗi, quyết định và phần chưa kiểm nằm trong [báo cáo v21](../reports/qa/v21-trang-cong-khai.md).

## Bằng chứng ngày 28/12/2026 — mã khôi phục mật khẩu (v20)

API 572/572, web 489/489, E2E 96/96 trên ba trình duyệt. Đối chiếu NIST, giới hạn và phần chưa kiểm nằm trong [báo cáo v20](../reports/qa/v20-ma-khoi-phuc.md).

## Bằng chứng ngày 28/12/2026 — giao diện v19

API 560/560, web 476/476, E2E 93/93 trên ba trình duyệt. Phạm vi, số đo trước và sau, phần chưa kiểm nằm trong [báo cáo v19](../reports/qa/v19-giao-dien.md).

## Bằng chứng ngày 27/12/2026 — hoàn thiện giao diện v18

API 543/543, web 457/457, E2E 81/81 trên ba trình duyệt. Phạm vi, lỗi đã sửa và phần chưa kiểm nằm trong [báo cáo v18](../reports/qa/v18-design.md).

## Bằng chứng ngày 27/12/2026 — đánh giá trợ lý tạo lịch (v17)

Bộ 76 ca tổng hợp chạy qua app với model thật `glm-5.3-flash`: đúng **80,0% trước, 97,4% sau cải tiến** (hai lượt đo); riêng 40 ca giữ kín 89,7% và 96,3%, chưa đủ để kết luận riêng tập này. Vẫn còn lưu sai 1 ca mỗi lượt. Kết quả đo trước khi có bộ lọc đổi liều và ngưng thuốc, chưa đo lại. Cách đo, phương án bị loại và giới hạn ở [báo cáo v17](../reports/qa/v17-danh-gia-tro-ly-tao-lich.md).

## Bằng chứng ngày 27/12/2026 — sửa quyền người thân (v16)

Kết quả chạy và giới hạn nằm trong [báo cáo v16](../reports/qa/v16-sua-quyen-nguoi-than.md).

## Bằng chứng ngày 27/12/2026 — thông báo đẩy, quyền cảnh báo, bản tin tuần (v15)

Kết quả chạy, phạm vi và phần chưa kiểm nằm trong [báo cáo v15](../reports/qa/v15-push-quyen-ban-tin.md).

## Bằng chứng ngày 27/12/2026 — rà soát lại logic (v14)

Đối chiếu code với yêu cầu gốc và sửa các luật sai về cảnh báo, đếm bước, lịch nhắc, trợ lý, phiếu khám và biểu đồ. API **482/482**, web **424/424**, simulator **23/23**, E2E **81/81** trên ba trình duyệt; kịch bản đóng vai thiết bị đạt trên PGlite và PostgreSQL 17; smoke PostgreSQL đạt. Chưa thử lại với AI thật, chưa có firmware. Danh sách lỗi, số đo và giới hạn: [báo cáo v14](../reports/qa/v14-logic-audit.md).

## Bằng chứng ngày 26/11/2026 — tự động tạo lịch từ hội thoại

Đã triển khai command riêng cho yêu cầu rõ và đủ dữ kiện: tạo nguyên nhóm lịch, receipt/retry chống trùng, gỡ cả nhóm trong 15 phút. Xin gợi ý vẫn chỉ đề xuất; thiếu dữ kiện hỏi và giữ ngữ cảnh. Frontend là DEV preview chưa được duyệt áp dụng màn chính; endpoint planner chỉ đọc và luồng nháp confirm cũ giữ nguyên contract.

Typecheck API/web trước test và build hai app đạt; không có lint script trong hai package app. Backend **57/57 trong 4 suite** (`assistant-commands`, `reminders`, `care-adherence`, `assistant-actions`), web **42/42 trong 5 file** (`AssistantAutomationPreview`, `AssistantPlannerPreview`, `AssistantConversation`, `AssistantReminders`, `routeScope`); OpenAPI route **1/1**, artifact **83 path**. Không chạy lại full suite.

Provider DeepSeek thật **8/8 phép kiểm, 6 lượt model**, danh sách lịch trước/sau cleanup không đổi. Lần đầu harness đọc sai envelope danh sách lịch; đã sửa theo contract. Lần hai chạm rate limit do chạy sát nhau; đã giữ bằng chứng, chờ qua cửa sổ giới hạn rồi kiểm lại đủ 8 phép kiểm. Browser API thật/PGlite tổng hợp: baseline 3 → tạo 2 lịch thành 5 → reload vẫn 5 → gỡ bằng bàn phím thành đúng 3 lịch ban đầu; desktop/mobile không tràn ngang. Click mobile qua Orca chưa kích hoạt nút gỡ, chưa xác định nguyên nhân; không coi bàn phím là bằng chứng touch đạt.

Chưa kiểm PostgreSQL thật cho command/row-lock race, nhiều instance, chất lượng model trên tập độc lập, Firefox/WebKit hoặc E2E tự động mới. Báo cáo có đầy đủ giới hạn, lệnh và artifacts: [tự động tạo lịch](../reports/qa/v11c-assistant-automation.md). Kết quả các ngày bên dưới là lịch sử riêng, không cộng dồn test trùng.

## Bằng chứng chạy ngày 25/11/2026 — lịch nhắc trong hội thoại

- Contracts build, typecheck và build API/web đạt; không có script lint trong hai package ứng dụng.
- API parser/actions **56/56** (43 + 13), thêm kiểm digest client cũ và body confirm bắt buộc; test route OpenAPI **1/1**, `openapi:check` đạt.
- Giai đoạn preview: web **61/61 trong 5 file**: `AssistantActionsPreview`, `AssistantPage`, `AssistantReminders`, `CarePage`, `routeScope`. Bao phủ tạo/sửa/xác nhận/hủy, retry không nhân nháp, hết hạn, 403, caregiver, xung đột/mất phản hồi PATCH, đổi hồ sơ A → B → A và màn chính chưa bật hành động.
- Orca browser + API thật + PGlite riêng/dữ liệu tổng hợp: tạo và sửa nháp giữ 2 lịch; confirm thành 3 lịch với đúng một bản mới; tải lại khôi phục nháp thứ hai rồi hủy vẫn 3 lịch. Kiểm desktop 1440 × 1000 và mobile viewport 390 × 844, không tràn ngang. Đây là kiểm trực tiếp trên browser desktop mô phỏng viewport mobile, không phải điện thoại thật hoặc bộ E2E tự động.

Sau khi người dùng duyệt “ok”, luồng đã được đưa vào `/app` và `/app/assistant`; route preview cũ redirect trong DEV. Typecheck/build web và **47/47 test trong 4 file** (`AssistantConversation`, `AssistantPage`, `AssistantReminders`, `routeScope`) đạt. Kiểm thêm việc giữ lỗi 403 và khóa retry khi đổi chế độ, gợi ý chỉ điền câu hỏi; browser kiểm màn chính tạo/hủy nháp giữ 3 lịch, hỏi theo mẫu, hai route chính/redirect và desktop/mobile. Lượt áp dụng không chạy lại API/CarePage; đây là kết quả cục bộ, chưa deploy hay nghiệm thu. Contract confirm bắt buộc `previewDigest` cho cả lịch nhắc và việc bảo trì; thiếu/sai body → 422, digest stale → 409, retry đúng digest vẫn idempotent. Không chạy lại full suite/PostgreSQL/provider/firmware trong lượt này. Báo cáo và ảnh: [FR-21](../reports/qa/v11a-assistant-actions.md).

## Bằng chứng planner ngày 25/11/2026 — cập nhật tài liệu 26/11/2026

Planner lịch nhắc nhiều lượt đang ở DEV preview chờ duyệt, dùng DeepSeek từ provider Pi trong CC Switch. Typecheck/build contracts/API/web đạt; backend **62/62** (planner 37 + adapter 2 + summary/ask 23), web **16/16** (planner 11 + routeScope 5), OpenAPI route **1/1**. Smoke thật **6/6**: tách nhóm ngày/giờ, sửa một phần, hỏi lại, trả lời hỏi lại, từ chối điều kiện và chỉ dẫn vượt phạm vi. Danh sách nháp/lịch không đổi sau smoke. Browser API thật + PGlite tổng hợp kiểm tạo/sửa nháp vẫn 2 lịch, confirm một nháp thành 3, hủy nháp kia vẫn 3; reload khôi phục 2 nháp. Không tràn ngang desktop/mobile viewport; touch mobile chưa được chứng minh. Chưa chạy full suite/PostgreSQL/E2E tự động mới hoặc đo chi phí/độ chính xác rộng. Chi tiết, thời gian từng request và ảnh tại [báo cáo planner](../reports/qa/v11b-assistant-planner.md). Các giới hạn có ngày bên dưới là lịch sử phiên bản lúc kiểm, không thay kết quả bổ sung này.

## Bằng chứng chạy ngày 25/11/2026 — parser v3

Typecheck API đạt; `assistant-draft-parser.spec.ts` **43/43** và `assistant-actions.spec.ts` **12/12**, chạy tuần tự. Đã kiểm thời hạn “trong N ngày/tuần”, thứ theo ISO, múi giờ/ngày nhuận/DST và preview → confirm → tổng hợp đúng thứ; retry không tạo thêm lịch. Báo cáo: [FR-21](../reports/qa/v11a-assistant-actions.md). Không chạy lại full suite/web/E2E/PostgreSQL/provider thật; số toàn bộ 331 test bên trên thuộc lượt 24/11/2026. Lịch/nháp cũ không được tự migrate. Các giới hạn trong phần lịch sử bên dưới mô tả phiên bản khi chạy.

## Chiến lược chạy

1. Chạy lint và type-check liên quan khi đã có toolchain. Với thay đổi chỉ có tài liệu, kiểm Markdown/liên kết/JSON và sự nhất quán.
2. Chạy test nhỏ nhất bao phủ hành vi thay đổi: quyền truy cập, state transition, tổng hợp, chống trùng hoặc parser hợp đồng do ứng dụng sở hữu.
3. Mở integration test khi chạm transaction DB, broker, thời gian, quyền realtime hoặc tác vụ gửi.
4. Dùng E2E cho đường demo quan trọng; race test cho xác nhận đồng thời; load/stress chỉ khi đánh giá giới hạn cụ thể. Full suite dành cho gate phát hành hoặc bằng chứng hồi quy rộng cần thiết.

Mặc định chạy tuần tự. Khi fail phải đọc bằng chứng và tìm nguyên nhân trước khi chạy lại. Không bỏ/skip/nới test hợp lệ để làm xanh.

## Bằng chứng chạy ngày 23/12/2026 (giao diện hướng B, sửa test phụ thuộc ngày chạy)

Môi trường: Windows, Node v24.19.0, pnpm 12.5.1, PGlite in-memory; worktree của nhánh `preview/heart-iot-thiet-bi` (tách từ đầu `v10-backend`), chạy tuần tự. CI GitHub chạy trên PR #3 vào `master`.

| Hạng mục | Lệnh / nơi chạy | Kết quả thật |
| --- | --- | --- |
| CI lượt đầu của PR #3 | run [51196493812](https://github.com/Tung204/Heart-iot/actions/runs/51196493812), commit `283ab86` | `Browser E2E` **pass 90/90** (30 × Chromium/Firefox/WebKit, 1,5 phút); `check` **fail**: API **4/335** test fail ở `measurements.spec.ts`, các bước sau Test chưa chạy; `PostgreSQL smoke` **fail**: tạo nháp lịch nhắc trả 422 `end_before_start` |
| Nguyên nhân | Đọc log CI, tái hiện ở máy | Cả hai là dữ liệu test cố định ngày đã qua; mã sản phẩm xử lý đúng. Fixture `createClaimedDevice` lùi mốc assignment “hiện tại − 35 ngày”, nên từ 18/12/2026 không còn bao các mẫu ngày cố định 13/11/2026 → mẫu bị cách ly `before_first_assignment`, tổng hợp ngày rỗng. Smoke tạo nháp “đến 30/11” không ghi năm; parser cố ý không đoán năm kế tiếp → sau 30/11 thành `end_before_start` |
| Sửa | `backend/test/measurements.spec.ts`, `backend/scripts/postgres-smoke.mjs` | Mốc assignment của fixture không muộn hơn 01/11/2026; smoke dùng ngày kết thúc = hôm nay + 7 ngày theo giờ Việt Nam, ghi rõ năm. Không đổi assertion hay mã sản phẩm |
| Tái hiện và kiểm sửa | `pnpm test -- test/measurements.spec.ts` (thư mục `backend`); parser thật trong `backend/dist` với câu cũ/mới | Trước sửa **4 fail / 8 pass** (đúng như CI); sau sửa **12/12**. Câu “đến 30/11” bị `end_before_start`; câu “đến 30/12/2026” hợp lệ (`startsOn` 2026-12-23, `endsOn` 2026-12-30) |
| Toàn bộ job `check` ở máy | `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm openapi:check` | typecheck đạt; test: contracts **10/10**, API **36 suite/335 test**, web **47 file/403 test**, simulator **23/23**; build đạt. `openapi:check` báo lệch chỉ vì Windows checkout artifact với CRLF (`core.autocrlf=true`) trong khi generator so chuỗi LF; sinh lại thì git không thấy khác nội dung và check đạt, không đổi file |
| Tài liệu, payload, MQTT | `build.py --check`, `check-examples.mjs`, `check-mqtt-exposure.mjs` | Khớp nguồn; **5/5** payload; **16/16** kiểm tĩnh |
| CI sau khi sửa | run [51200490173](https://github.com/Tung204/Heart-iot/actions/runs/51200490173), commit `e002af0` | **Pass cả ba job.** `check` 3m54s: contracts **10/10**, API **36 suite/335 test**, web **47 file**, simulator **23/23**, build, OpenAPI khớp schema (trên Linux), docs, payload **5/5**, MQTT **16/16**. `PostgreSQL smoke` 44s: PASS (nháp → confirm idempotent, đúng một lịch nhắc, logout thu hồi phiên). `Browser E2E` 2m6s: **90/90** |
| Giao diện hướng B | Web typecheck/unit/build; `node frontend/e2e/instrument-b-visual.mjs` | Như trên; 12 màn visual đạt, chi tiết ở [chương 6](06-trai-nghiem-va-man-hinh.md) |

**Giới hạn:** smoke PostgreSQL không chạy ở máy (cần PostgreSQL thật); ở máy chỉ kiểm phần parser, smoke đầy đủ sau sửa đạt trên CI. Các spec khác còn dùng ngày cố định (`reminders`, `alert-escalation`, `care-*`, `assistant-draft-parser`…) vẫn đạt ngày 23/12/2026 nhưng chưa rà xem có phụ thuộc ngày chạy kiểu này hay không.

## Bằng chứng chạy ngày 22/11/2026 (backend V10a + V10b + MQTT events + retention + FR-21/task draft + job/outbox + OpenAPI data groups/route contract)

Môi trường: Windows, Node v24.22.2, pnpm 12.5.1, PGlite in-memory; chạy trên nhánh `v10-backend`. Chỉ chạy lại phần backend bị thay đổi; **không chạy lại web/E2E** vì không sửa UI.

| Hạng mục | Lệnh | Kết quả thật |
| --- | --- | --- |
| API toàn bộ | `pnpm --filter @heart-iot/api test` | **36/36 suite, 331/331 test pass** |
| Chính sách cảnh báo | `alert-policy.spec.ts` | 4 test: mặc định tắt, owner-only, preview có người nhận/cảnh báo, version/validation |
| Chi tiết cảnh báo | `incidents.spec.ts` | thêm 1 test `recipients[].deliveries` (kênh/trạng thái/thời điểm) |
| Leo thang | `alert-escalation.spec.ts` | 10 test: mốc thời gian, dedupe, open-only, no_recipient, quyền, worker dừng sau ack, outbox push |
| Tuỳ chọn nhận thông báo | `notification-settings.spec.ts` | 3 test: mặc định tắt, bật preference, subscription CRUD, chặn endpoint/khóa sai và endpoint IP/localhost |
| Worker Web Push | `push-delivery.spec.ts` | 3 test: gửi thành công, 410 xoá subscription, lỗi tạm thời backoff, preference tắt |
| MQTT events/ACK | `ingest.spec.ts` | 1 test: handler MQTT nhận `fall.candidate`, tạo incident `suspected`, publish ACK đúng topic/JSON; duplicate + payload/topic sai bị chặn. Chi tiết: [`reports/qa/v12-mqtt-events.md`](../reports/qa/v12-mqtt-events.md) |
| Retention | `retention.spec.ts`, `admin.spec.ts` | 3 test retention: mặc định tắt không xóa; preview chỉ đọc đếm đúng lớp; bật chỉ xóa lớp cấu hình theo cutoff, giữ `pending`, giữ nháp trợ lý còn hiệu lực, audit đếm, chạy lại cùng ngày skip. Admin preview từ chối user thường. Chi tiết: [`reports/qa/v12-retention.md`](../reports/qa/v12-retention.md) |
| Job nền admin | `admin.spec.ts` | 1 test: user thường 403; admin thấy 3 job cố định; trạng thái `failed/ok/never/stale`; lần chạy gần nhất/lần thành công/lần thất bại; chỉ counter vận hành, không lộ email/nội dung sức khỏe; đọc không tạo run/audit. Chi tiết: [`reports/qa/v12-admin-jobs.md`](../reports/qa/v12-admin-jobs.md) |
| Outbox admin | `admin.spec.ts` | 1 test: user thường 403; đếm theo trạng thái/kênh/kind; `dueNow`/`inFlight`/tuổi bản ghi mở cũ nhất; không lộ title/body/người nhận/lỗi gửi. Chi tiết: [`reports/qa/v12-admin-outbox.md`](../reports/qa/v12-admin-outbox.md) |
| Trợ lý — hành động | `assistant-actions.spec.ts` | 11 test: catalog việc được/không được làm; nháp không ghi lịch/task; confirm tạo đúng một bản ghi và lặp không nhân đôi; caregiver 403/outsider 404; hết hạn/hủy/digest sai không ghi; nháp từ câu lệnh, từ chối liều, sửa nháp trước confirm, danh sách nháp còn hạn, `requestKey`, nháp việc bảo trì và rollback khi thiết bị đã tháo. Chi tiết: [`reports/qa/v11a-assistant-actions.md`](../reports/qa/v11a-assistant-actions.md) |
| Trợ lý — parser | `assistant-draft-parser.spec.ts` | 11 test: giờ/ngày, hằng ngày, thứ 2–6, nhiều giờ, “mai”, giờ đã qua, ngày kết thúc có/không năm, lỗi liều/thiếu giờ/ngày không hợp lệ/trước ngày bắt đầu/bị lặp |
| API randomized | `pnpm --filter @heart-iot/api test:random --seed=20261121` | **36/36 suite, 331/331 test pass** |
| Security headers | `security-headers.spec.ts` | 1 test: response 200 và 401 đều có `nosniff`, `DENY`, `no-referrer`, `Permissions-Policy`, CSP chặt, `Cache-Control: no-store` |
| Auth hardening | `auth.spec.ts` | 5 test: 10 sai cặp IP+email → 429; IP khác đăng nhập đúng; đúng reset bộ đếm; 30 sai/IP → 429; burst 20 song song chỉ 10 lần được kiểm |
| Typecheck API | `pnpm --filter @heart-iot/api typecheck` | pass |
| Migration | `drizzle/0006_yielding_gargoyle.sql`, `0007_fine_gambit.sql`, `0008_smart_wrecker.sql`, `0009_dapper_gladiator.sql`, `0010_confused_klaw.sql`, `0011_absent_pete_wisdom.sql` | 0006 mở `subject_rules.kind`; 0007 tạo preference/subscription + check channel; 0008 thêm index retention; 0009 tạo `assistant_drafts`; 0010 thêm index `expires_at` cho retention nháp; 0011 thêm `request_key` + unique index theo actor; PGlite test migrate từ DB rỗng; migration cũng đã chạy trên PostgreSQL 17 thật (local + CI) |
| Docs HTML | `build.py --check` | khớp nguồn, **381 liên kết/296 ID/22 mục** |
| Live smoke API | process thật + PGlite mới + `curl` | pass 23/11/2026: health, login 3 vai trò, owner/caregiver/admin 401/403 đúng, nháp → confirm tạo đúng một lịch, logout thu hồi phiên. PGlite, không phải PostgreSQL; chi tiết [`reports/qa/v12-live-smoke.md`](../reports/qa/v12-live-smoke.md) |
| CI GitHub Actions | `.github/workflows/ci.yml` | **pass** run [45438392309](https://github.com/Tung204/Heart-iot/actions/runs/45438392309) ngày 24/11/2026: `check` 3m52s + `PostgreSQL smoke` 42s + `Browser E2E` 2m33s (test 78/78 trong 49,9s). Chi tiết: [`reports/qa/v12-ci-local.md`](../reports/qa/v12-ci-local.md), [`reports/qa/v12-postgres-smoke.md`](../reports/qa/v12-postgres-smoke.md) |
| Browser E2E | `pnpm --filter @heart-iot/web test:e2e` | **78/78 pass** ngày 24/11/2026: 26 test × Chromium/Firefox/WebKit, local và job CI `Browser E2E`; API PGlite + seed ở cổng 3000, Playwright tự bật Vite 5173 |
| PostgreSQL tải ngắn | `pnpm --filter @heart-iot/api smoke:postgres-load` | pass 23/11/2026: 2 lượt × 5 giây × 3 endpoint × concurrency 1/10/25/50; khoảng 40k request/lượt, **0 lỗi**; p95 ở concurrency 50: health 47–51 ms, subjects 156–166 ms, alerts 281–285 ms. Local, một process, pool 10; chi tiết [`reports/qa/v12-postgres-load.md`](../reports/qa/v12-postgres-load.md) |
| OpenAPI route | `pnpm openapi:check` | pass; 79 path/99 operation, 105 schema, kiểm `$ref` và path param; test hợp đồng so route metadata 21 controller (toàn bộ controller backend) với artifact. **Chưa kiểm schema/response runtime**. Chi tiết: [`reports/qa/v12-openapi.md`](../reports/qa/v12-openapi.md) |
| MQTT exposure | `node infra/check-mqtt-exposure.mjs` | **16/16 kiểm tra đạt** (cấu hình tĩnh; chưa chứng minh broker chạy) |
| API thật | DB `.data/v10a`, API cổng 3023 | health/login 200; `POST /subjects/:id/alert-policy/previews` 200, chính sách bật 2 bậc, `recipientCount=2` (chủ hồ sơ + người thân), không cảnh báo |
| API thật V10b | API cổng 3024, `WEB_PUSH_ENABLED=true` | health/login 200; `GET/PUT /me/notification-preferences` 200 (`webPushAvailable=true`); `POST /me/push-subscriptions` 201 trả id/host, không trả endpoint/khóa |

**Giới hạn:** FR-21 mới có backend nháp lịch nhắc và nháp việc bảo trì; parser rule-based chỉ cho lịch nhắc (đã hiểu ngày kết thúc dạng ngày/tháng/năm), chưa hiểu câu phức tạp/khoảng tương đối, chưa có UI; retention cho nháp đã hết hạn có thể bật qua `RETENTION_ASSISTANT_DRAFT_DAYS` nhưng mặc định tắt. Retention mặc định tắt, mới có `GET /admin/retention/preview` chỉ đọc, chưa có API/UI cấu hình, chưa xóa toàn bộ hồ sơ/export/backup. API đã smoke trên PostgreSQL 17 thật (local + CI job `PostgreSQL smoke`, run 45438392309), nhưng chưa benchmark tải/multi-instance/backup. MQTT mới kiểm handler/ACK trong test, chưa mở broker/ACL/TLS thật và chưa xác thực thiết bị ở tầng ứng dụng (P0-1). Job nền mới có API đọc `job_runs` và test theo fixture; outbox mới có tổng hợp chỉ đọc, chưa có UI/cảnh báo khi kẹt; chưa có cảnh báo khi job quá hạn, chưa kiểm scheduler thật/nhiều tiến trình; PostgreSQL mới smoke luồng chính, chưa kiểm tải/failover. Web Push mới kiểm bằng transport giả và API thật với subscription giả; khóa subscription lưu trong DB dạng thô (chưa mã hóa at-rest); **chưa có service worker/UI**, chưa gửi tới push service thật/Chromium, chưa kiểm iOS. Chưa có E2E hai tài khoản, benchmark PostgreSQL hay đo p95; E2E chỉ desktop Chromium/Firefox/WebKit, chưa mobile thật/axe. OpenAPI đã phủ đủ route của toàn bộ 21 controller backend (gồm health/realtime) và test hợp đồng so đúng tập route; tuy vậy path vẫn khai báo thủ công, chưa kiểm schema/response runtime; đã có validator nội bộ + 10 test và CI đã chạy pass (run 45438392309) gồm `check`, `PostgreSQL smoke` và `Browser E2E`; chưa có validator độc lập/generated client. API đã chạy lại ngày 24/11/2026 (331/331, randomized 331/331); web unit không chạy lại trong lượt này; E2E 78/78 đã chạy lại ngày 24/11/2026 trên CI.

## Bằng chứng chạy ngày 18/11/2026 (giao diện v7)

Môi trường: Windows, Node v24.22.2, pnpm 12.5.1, PGlite in-memory cho API, Vitest (jsdom) cho web, Playwright Chromium cho E2E. Web unit và API chạy tuần tự để số liệu tái lập được; E2E chạy cấu hình mặc định của Playwright. Không dùng các con số này thay cho lần chạy ở máy khác.

| Hạng mục | Lệnh | Kết quả thật |
| --- | --- | --- |
| API | `pnpm --filter @heart-iot/api test` | **20/20 suite, 219/219 test pass**, 59,4 s |
| Web unit | `pnpm --filter @heart-iot/web exec vitest run --no-file-parallelism --maxWorkers=1` | **38/38 file, 346/346 test pass**, 112,0 s |
| Simulator | `cd tools/simulator && npm test` | **23/23 test pass**; phải chạy `pnpm build:contracts` trước vì worktree chưa có `packages/contracts/dist` |
| E2E | `pnpm --filter @heart-iot/web test:e2e` | **26/26 pass**, 7,0 s; Playwright tự bật Vite cổng 5173 và dùng API đang chạy ở cổng 3000 |
| Contracts build | `pnpm build:contracts` | pass (chạy để simulator test có `dist`) |
| Docs HTML | `tools/docs/.venv/Scripts/python.exe tools/docs/build.py` rồi `--check` | sinh lại `docs/html/index.html` (483.535 byte); `--check` báo khớp nguồn, 354 liên kết/275 ID |
| Payload mẫu | `node tools/docs/check-examples.mjs` | parse **5/5** payload mẫu bằng schema tương ứng |
| Typecheck | `pnpm -r typecheck` | **không chạy lại** trong lượt này |
| API randomized | `cd apps/api && pnpm test:random --seed=...` | **không chạy lại** trong lượt này |
| Web production build | `cd apps/web && pnpm build` | **không chạy lại** trong lượt này |
| Seed demo | `cd apps/api && pnpm seed` | **không chạy lại** trong lượt này |
| MQTT exposure | `node infra/check-mqtt-exposure.mjs` | **không chạy lại** trong lượt này |

**Kết luận có giới hạn:** trên máy dev ngày 18/11/2026, API 219 test, web 346 test, simulator 23 test và E2E 26 test đều xanh; HTML tài liệu và payload mẫu khớp nguồn. Lượt này **không** đo typecheck, build production, randomized, seed hay MQTT; không có bằng chứng nào cho PostgreSQL/MQTT thật, firmware, độ chính xác té ngã, p95 trên mạng thật hay khả dụng người cao tuổi — không dùng các con số trên để tuyên bố “release-ready”.

## Bằng chứng chạy ngày 15/11/2026 (trước v7 — lịch sử)

Môi trường: Windows, Node v24.22.2, pnpm 12.5.1, PGlite in-memory cho API, Vitest cho web, Playwright Chromium cho E2E. Đây là số đo trên nhánh master sau khi hợp nhất các fix cuối; không dùng số này thay cho lần chạy ở máy khác.

| Hạng mục | Lệnh | Kết quả thật |
| --- | --- | --- |
| API | `cd apps/api && pnpm test` | **20/20 suite, 219/219 test pass**, 228,8 s |
| Web unit | `cd apps/web && pnpm test` | **35/35 file, 250/250 test pass**, 12,3 s |
| Simulator | `cd tools/simulator && npm test` | **23/23 test pass** |
| Typecheck | `pnpm -r typecheck` | contracts/api/web/simulator **pass** |
| Contracts build | `pnpm build:contracts` | pass |
| API randomized | `cd apps/api && pnpm test:random --seed=20261115` | **20/20 suite, 219/219 test pass**; đã scope audit rollback/export theo đối tượng để không phụ thuộc thứ tự |
| E2E | `cd apps/web && pnpm test:e2e` | **26/26 pass**; gồm landing/login/public, Hôm nay, lịch sử và test 60 giây không refetch |
| Web production build | `cd apps/web && pnpm build` | **pass**; tách chunk theo route, chunk lớn nhất ~271 kB |
| Docs HTML | `python tools/docs/build.py --check` | pass sau khi sinh lại; xem log số link/ID/section ở handoff |
| Payload mẫu | `node tools/docs/check-examples.mjs` | parse đủ 5/5 payload bằng schema tương ứng |
| Seed demo | `cd apps/api && pnpm seed` | pass trên DB trống: 3 user, 2 hồ sơ, 1 thiết bị, 1.681 telemetry, 3 incident, 2 task, 2 outbox, 1 liên hệ khẩn cấp demo; `seed.spec.ts` xác nhận idempotent |
| MQTT exposure | `node infra/check-mqtt-exposure.mjs` | **không chạy lại** trong lượt này; cấu hình đã có kiểm regex trước đó, chưa chứng minh broker chạy |

**Kết luận có giới hạn:** bộ unit/integration API (219), web (250), randomized (219/219), E2E (26/26) và production build đã chạy xanh trên máy dev. Đây chưa phải bằng chứng cho PostgreSQL/MQTT thật, firmware, độ chính xác té ngã, p95 trên mạng thật hay khả dụng người cao tuổi; không dùng các con số này để tuyên bố “release-ready”.

### Đối chiếu T-01…T-14

| Phép kiểm | Bằng chứng hiện có | Phần chưa có/không đạt |
| --- | --- | --- |
| T-01 phiên | `auth.spec.ts`, `account.spec.ts`, `sse.spec.ts` S2/S3/S6; UI Settings | Chưa test logout/disable cắt SSE trong một kịch bản xuyên UI |
| T-02 quyền hồ sơ | `care.spec.ts`, `sse.spec.ts`, `assistant.spec.ts`, `studio.spec.ts` T12/T13, `notifications.spec.ts` N4–N10 | Chưa có E2E thật mời→accept→revoke xuyên API/web |
| T-03 chuyển thiết bị/dữ liệu cũ | `ingest.spec.ts` (assignment theo `measured_at`), `incidents.spec.ts` T19–T24 | Chưa chạy với thiết bị thật; chưa có UI xem vùng cách ly |
| T-04 chỉ số/coverage | `measurements.spec.ts`, `insights.spec.ts`; UI History/Insights | Chưa đo với dữ liệu cảm biến thật |
| T-05 vòng đời incident | `incidents.spec.ts` T1–T18; UI `AlertsPage` | Firmware/cửa sổ hủy thật chưa có |
| T-06 trùng/xung đột | `ingest.spec.ts`, `incidents.spec.ts` T5/T6/T19; simulator queue test | Chưa kill worker giữa transaction; chưa broker thật |
| T-07 outbox/restart | `notifications.spec.ts` N1–N3, `sse.spec.ts` | Chưa test crash/restart tiến trình gửi |
| T-08 hai người ack | `incidents.spec.ts` T7–T9; UI 409 | Chưa race test đa tiến trình |
| T-09 offline/clock/reboot | `devices.spec.ts`, `ingest.spec.ts`; UI offline/pin null | Chưa có thiết bị thật, buffer đầy hay mất nguồn |
| T-10 SOS/hủy | `incidents.spec.ts` T11; simulator `sos` | Không có nút SOS/anti-mistap trên firmware |
| T-11 AI thiếu dữ liệu/quyền | `assistant.spec.ts` (fallback, quyền, HR null, câu hỏi ngoài phạm vi), `dataQuality` test | Summary/ask chưa test prompt injection/provider thật; planner có 6 smoke thật riêng, không suy rộng sang summary/ask; chưa RAG |
| T-12 admin/export/xóa | `admin.spec.ts`, `subjects.spec.ts`, `measurements.spec.ts`, `retention.spec.ts`; UI archive/deletion-request | **Một phần**: retention env cho telemetry/outbox/realtime/AI summary/nháp trợ lý đã hết hạn; preview admin chỉ đọc; trạng thái job nền chỉ đọc `job_runs`; chưa xóa toàn bộ hồ sơ/backup, chưa có UI cấu hình/giám sát; đã smoke PostgreSQL 17, chưa benchmark/multi-instance |
| T-13 Web Push | Đăng ký, gửi thử, SOS khi app mở và khi đã rời app, đăng xuất | **Một phần**: đạt trên Chrome/Windows với dịch vụ đẩy thật và dữ liệu tổng hợp ([v15](../reports/qa/v15-push-quyen-ban-tin.md)); chưa kiểm Firefox, Safari, điện thoại, tắt hẳn trình duyệt |
| T-10b MQTT sự kiện | `ingest.spec.ts` handler MQTT; chưa có broker thật | **Một phần**: `fall.candidate` → incident + ACK; chưa kiểm QoS/retry/ACL broker |
| T-14 độ trễ p95 | Không có instrumentation p50/p95 | **Chưa đo**; NFR-07 vẫn là mục tiêu |
| T-15 trợ lý hành động | `assistant-actions.spec.ts`, `assistant-draft-parser.spec.ts`: nháp không ghi, confirm một lần, lặp không nhân đôi, hết hạn/hủy/digest sai, quyền owner/caregiver/ngoài; parser câu đơn giản; sửa nháp trước confirm; danh sách nháp còn hạn; `requestKey` chống tạo trùng; retention nháp đã hết hạn | **Một phần backend + web lịch nhắc, cập nhật 25/11/2026**: đã hiểu ngày kết thúc và “trong N ngày/tuần”, sửa thứ theo ISO; có test web + kiểm browser thật cho lịch nhắc trên màn chính sau khi người dùng duyệt; planner nhiều lượt có DEV preview, 62 backend/16 web/6 smoke DeepSeek và kiểm browser (xem báo cáo trên), chờ duyệt; command tự tạo nhóm lịch ngày 26/11 có 57 backend/42 web/8 phép kiểm DeepSeek và browser tạo/reload/gỡ theo báo cáo trên, UI chờ duyệt; chưa có E2E tự động riêng hoặc độ chính xác ngữ nghĩa rộng; retention nháp có thể bật nhưng mặc định tắt |

## Ma trận yêu cầu và bằng chứng

| ID phép kiểm | Yêu cầu | Kịch bản | Bằng chứng mong đợi |
| --- | --- | --- | --- |
| T-01 | FR-01, NFR-01 | Không có phiên, phiên hết hạn, đăng xuất | API từ chối đúng; không đọc dữ liệu còn lại qua stream |
| T-02 | FR-02, NFR-01 | Hồ sơ A/B; mời chưa chấp nhận; thu hồi lúc stream/AI đang chạy | Không có dữ liệu của hồ sơ không được phép; stream và kết quả đang sinh bị chặn |
| T-03 | FR-03 | Chuyển thiết bị từ A sang B rồi nhận dữ liệu cũ | Dữ liệu không rơi vào hồ sơ B; timestamp không tin cậy bị cách ly |
| T-04 | FR-04, FR-05 | BPM null, tín hiệu kém, counter bước reset, qua nửa đêm | Không coi null là 0; không bước âm; thời gian thiếu không bị che |
| T-05 | FR-06, NFR-02 | Candidate → cancel; candidate → confirmed; confirmed đến trước candidate | Đúng một incident; đúng trạng thái cuối; không gửi khẩn sau cancel |
| T-06 | FR-06, NFR-02 | Gửi cùng message 10 lần; cùng key khác payload; đảo revision | Không tạo cảnh báo trùng; payload xung đột bị phát hiện; không lùi trạng thái |
| T-07 | FR-07, NFR-06 | Commit incident rồi worker tắt; gửi lại sau khởi động | Outbox khôi phục được; trạng thái gửi phản ánh số lần thử, không báo đã đọc |
| T-08 | FR-07 | Hai người nhận xác nhận gần đồng thời | Trạng thái nhất quán, audit giữ tác nhân; không mất kết quả thao tác |
| T-09 | FR-08 | Mất mạng, clock unsynced, buffer đầy, reboot | Offline đúng chính sách; dữ liệu trễ rõ ràng; thống kê mất mẫu, không hứa khôi phục phần chưa ghi bền |
| T-10 | FR-09 | Bấm SOS, chống bấm nhầm, hủy sau confirmed | SOS không đợi cửa sổ nghi ngã; hủy sau gửi có thông báo cập nhật |
| T-11 | FR-10 | Thiếu dữ liệu, bịa số, prompt injection, yêu cầu hồ sơ khác | AI không trả dữ liệu ngoài quyền; không bịa số; có fallback |
| T-12 | FR-11, FR-14 | Admin đọc sức khỏe, export sau thu hồi, yêu cầu xóa | Quyền chặn đúng; xóa có phạm vi và trạng thái, không chỉ ẩn UI |
| T-13 | FR-12 | Trình duyệt đóng/tắt quyền push/kênh lỗi | Chỉ công bố hỗ trợ ở nền tảng đã kiểm; trạng thái thất bại không bị coi đã nhận |
| T-14 | NFR-07 | Đo chuỗi timestamp khi dashboard online | Báo p50/p95 và số mẫu; tách cửa sổ hủy, truyền mạng, xử lý, hiển thị |

T-13 chỉ chạy khi triển khai Web Push/P1. Các phép kiểm ở bảng vẫn là **mục tiêu**: một phần đã có test tự động ở lớp sở hữu hành vi (ví dụ `backend/test/incidents.spec.ts` cho state machine/dedupe/ack-resolve, `backend/test/measurements.spec.ts` cho coverage và quyền lịch sử, `backend/test/care.spec.ts` cho mời/thu hồi; số suite/test hiện tại ở `README.md` mục Kiểm thử), phần còn lại chưa có test hoặc chưa có kết quả đạt. Test của một module không chứng minh phép kiểm liên thành phần (phần cứng, Web Push, độ trễ mạng thật) đã đạt.

**Phần chưa chạy trong lượt này (18/11):** PostgreSQL nhiều instance/benchmark, MQTT broker + ACL + ACK, AI provider thật, Web Push thật trên trình duyệt/push service, backup/restore, retention/xóa thật, p50/p95, load/stress, kiểm khả dụng với người cao tuổi/người chăm sóc, kiểm TLS/secret rotation, CI. Sau đó ngày 23/11 đã có smoke PostgreSQL và CI pass, nhưng các phép đo tải/độ bền vẫn chưa có.

## Bổ sung cho AI thực thi và cấu hình động

[Chương 13, mục 12](13-dac-ta-thuc-thi-ai-va-cau-hinh.md) là nguồn của **AI-01…AI-17**: dùng chung service UI/AI, kiểm quyền xuyên các đường dữ liệu, approval, dedup từ request tạo run đến từng tác động, restart/cancel, preview/publication, cutover lịch, vòng phản hồi trigger, prompt injection và khả năng mở rộng module. AI-17 chỉ áp dụng nếu chọn Coding Agent trong sản phẩm. Không sao chép bảng sang đây để tránh hai nguồn khác nhau.

Bộ này là thiết kế phép kiểm, chưa chạy. [Review nền tảng AI](reviews/02-nen-tang-ai-va-cau-hinh-dong.md) liên kết finding với phép kiểm cần thực hiện. Khi có implementation, bắt đầu ở lớp sở hữu invariant; chỉ dùng integration/race/E2E cho ranh giới thực sự liên quan.

Đánh giá chất lượng tác vụ theo kết quả nghiệp vụ, thời gian/thao tác, can thiệp, chi phí và lỗi quyền/tác động trùng theo định nghĩa trong chương 13. Bộ nhiệm vụ giữ lại để đánh giá tách khỏi bộ dùng chỉnh prompt; báo điều kiện, version, mẫu số và dữ liệu thiếu. Kịch bản bảo vệ trong chương 13 nối thiết bị → tự động hóa → cấu hình → gây lỗi; không thay phép đo phần cứng bên dưới.

## Đánh giá phát hiện té ngã

Xác định đơn vị đánh giá là **sự kiện**, không đếm mỗi cửa sổ IMU như một người ngã độc lập. Lưu nhãn và ranh giới thời gian, vị trí đeo, người/phiên thử, cấu hình cảm biến và version thuật toán.

| Chỉ số | Cách tính/ghi nhận |
| --- | --- |
| Precision | `TP / (TP + FP)`; không xác định khi mẫu số bằng 0 |
| Recall | `TP / (TP + FN)`; không xác định khi mẫu số bằng 0 |
| F1 | `2 * precision * recall / (precision + recall)` khi xác định |
| Báo nhầm theo thời gian | Số cảnh báo giả / giờ theo dõi hợp lệ trong các hoạt động thường ngày |
| Độ trễ | Từ mốc sự kiện đã gán nhãn đến candidate và confirmed; báo riêng cửa sổ hủy |
| Mất dữ liệu | Thời gian hoặc mẫu thiếu / lượng kỳ vọng theo cấu hình |

Không chỉ dùng accuracy khi dữ liệu không ngã chiếm phần lớn. Nếu dùng dataset công khai, ghi giấy phép, thiết bị/vị trí thu và khác biệt với prototype. Chia train/tune/test theo người hoặc phiên, không để các cửa sổ gần nhau rơi vào cả train và test. Giữ tập test không dùng để chọn ngưỡng.

Tập hoạt động âm tính nên có ngồi xuống nhanh, nằm xuống, đi bộ, vung tay, tháo thiết bị và thiết bị rơi khỏi bàn. Mô phỏng bằng vật thay thế cần báo riêng; không gộp với thử trên người để tăng số liệu. Chưa có quy mô mẫu/đích accuracy được chốt.

## Đánh giá nhịp tim và bước chân

Nhịp tim: căn chỉnh thời gian với thiết bị tham chiếu, ghi nguồn/giới hạn tham chiếu, MAE trên cặp mẫu hợp lệ, phân bố sai số và tỷ lệ không có phép đo. Không loại im lặng các đoạn nhiễu để tạo kết quả đẹp; báo riêng nghỉ/vận động và điều kiện tiếp xúc.

Bước chân: dùng số bước đếm thủ công/nguồn tham chiếu của từng phiên, so chênh lệch tuyệt đối/tương đối theo hoạt động và vị trí đeo. Phiên có bước tham chiếu bằng 0 không dùng phần trăm chia cho 0; báo số đếm nhầm.

Pin: ghi cấu hình đo, chu kỳ gửi, RSSI/điều kiện mạng, dung lượng sử dụng và hoạt động cảnh báo. Thời lượng ước tính không thay phép đo chạy thực tế.

## Biểu mẫu bằng chứng tối thiểu

Mỗi lần thử ghi: mã lần thử, mục đích, phiên bản code/config, phần cứng/vị trí đeo, dữ liệu đầu vào và quyền dùng, bước thực hiện, kết quả kỳ vọng/thực tế, số mẫu/thời lượng, lỗi/giới hạn và đường dẫn artifact. Dùng ID ẩn danh; raw data ở vùng local đã loại khỏi Git.

Kết luận báo cáo phải kèm điều kiện thử. Không suy rộng từ một demo vài phút sang độ tin cậy trong gia đình hoặc khả năng chẩn đoán.
