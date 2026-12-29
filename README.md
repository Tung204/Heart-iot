# Heart-iot — Giám sát sức khỏe IoT

**Hệ thống giám sát sức khỏe và cảnh báo té ngã cho người cao tuổi, có trợ lý AI hỗ trợ đọc dữ liệu.**

Repo này là bản triển khai phần mềm của đồ án: API nghiệp vụ, web responsive cho người dùng/người thân/quản trị, simulator thiết bị và bộ dữ liệu demo tổng hợp. Thiết kế gốc nằm trong `docs/`; kế hoạch và trạng thái triển khai ở [docs/14](docs/14-ke-hoach-trien-khai-phan-mem.md).

> **Trạng thái 30/12/2026 — giao diện v26:** gộp giao diện hướng B “Thiết bị” của `master` với tính năng v20 đến v25 (trợ lý có lịch sử, ghép vòng QR/Bluetooth, mã khôi phục, hướng dẫn chăm sóc). Xem [báo cáo v26](reports/qa/v26-hop-nhat-giao-dien.md).
>
> **Trạng thái 27/12/2026 — giao diện v13:** bố cục và hình thức web làm lại, giữ nguyên API. `/app` là **Hôm nay** có nhịp tim, trục 24 giờ, việc nhắc và thiết bị; **Lịch nhắc** và **Trợ lý** là mục riêng; điều hướng 6 mục (5 mục ở thanh dưới trên điện thoại). Đã có sơ đồ nối dây Fritzing ở [hardware/schematics](hardware/schematics/README.md), chưa lắp thật. Chi tiết màn hình ở [docs/06](docs/06-trai-nghiem-va-man-hinh.md).
>
> **Trạng thái 26/11/2026 — backend V10/V12, giao diện v7 (đã được v13 thay):** đã có mã chạy được trong phạm vi kỹ thuật, có test và luồng demo end-to-end trên máy cục bộ. **v7 xây lại toàn bộ lớp trình bày** (token/primitive dùng chung, shell mới, CSS tách theo feature) mà không đổi nghiệp vụ hay API: **`/app` là Hôm nay** (một câu trạng thái, hành động chính, ô hỏi), **`/app/overview` là Sức khỏe**; nav chính **4 mục Hôm nay/Cảnh báo/Sức khỏe/Người thân**, không còn menu “Thêm”. Trợ lý vẫn độc lập với cảnh báo; giao diện dùng ngôn ngữ sản phẩm, không còn nhãn “bản demo/đồ án”. **Chưa** có firmware ESP32, chưa đo độ chính xác phát hiện ngã, chưa benchmark PostgreSQL thật, Web Push mới có backend sau cờ (chưa service worker/kiểm trình duyệt), chưa xóa vĩnh viễn dữ liệu (chỉ ghi nhận yêu cầu) và chưa được giảng viên nghiệm thu. MQTT vẫn là thử nghiệm (đã có ingest sự kiện + ACK trong mã, chưa kiểm broker/ACL thật); HTTP là đường ingest chính thức. Retention dữ liệu theo tuổi mới có **bản backend tùy chọn, mặc định tắt** cho một số lớp; chưa xóa cứng toàn bộ hồ sơ/backup. Trợ lý AI mới có **backend FR-21** cho nháp lịch nhắc và nháp việc bảo trì có preview/confirm; parser rule-based chỉ áp dụng cho lịch nhắc, gồm ngày kết thúc dạng ngày/tháng(/năm) và thời hạn “trong N ngày/tuần” (parser v3 ngày 25/11/2026); giao diện lịch nhắc đã được người dùng duyệt và đưa vào `/app` cùng `/app/assistant` ngày 25/11/2026. Planner nhiều lượt dùng DeepSeek và command tự tạo nhóm lịch đã có DEV preview. Command thực hiện yêu cầu rõ, đủ dữ kiện; có receipt chống trùng và gỡ nhóm trong 15 phút. Đã kiểm 8/8 phép kiểm command với provider thật; frontend mới chờ duyệt đưa vào màn chính. Không dùng repo này để khẳng định sản phẩm đã hoàn chỉnh.

## Tính năng hiện có

- **Tài khoản và phiên:** đăng ký/đăng nhập/đăng xuất bằng cookie HttpOnly + bảng `sessions`; đổi tên hiển thị, đổi mật khẩu (giữ phiên hiện tại, thu hồi phiên khác, cấp mã khôi phục mới), xem và thu hồi từng phiên; admin khóa tài khoản sẽ thu hồi phiên. Đăng nhập sai bị giới hạn theo **cặp IP+email (10 lần/15 phút)** và theo IP (30 lần/15 phút), không khóa toàn tài khoản từ IP khác.
- **Hồ sơ và chia sẻ:** tạo/sửa hồ sơ, mời người thân, chấp nhận/thu hồi quyền, giới hạn số ngày lịch sử. `/app` là Hôm nay; `/app/overview` là Sức khỏe chi tiết; Thiết bị và Bảo trì là tab trong mục Người thân, Chia sẻ và liên hệ mở từ từng hồ sơ. Quyền `canViewMeasurements` tách khỏi quyền nhận cảnh báo: người thân có thể nhận cảnh báo mà không xem nhịp tim/bước chân/lịch sử/CSV.
- **Dữ liệu đo:** ingest telemetry HTTP, chống trùng, gán theo assignment tại `measured_at`, cách ly mẫu lệch giờ/ngoài assignment; tổng hợp ngày, lịch sử có khoảng thiếu/độ phủ, CSV, xu hướng 7/14/30 ngày.
- **Nhắc chăm sóc (FR-15 phần web):** `/app/care` cho chủ hồ sơ tạo lịch nhắc uống thuốc/sinh hoạt theo múi giờ hồ sơ (1–6 giờ, thứ, khoảng ngày, bật/tắt); người thân có `canViewMeasurements` xem và đánh dấu Đã thực hiện/Bỏ qua/Hoàn tác; thẻ “Nhắc hôm nay” trên Hôm nay. Không gợi ý liều/kê thuốc.
- **Phiếu đi khám (FR-16/22):** `/app/history/report` in 1 trang A4/lưu PDF, gồm độ phủ, khoảng thiếu, nhịp tim, bước chân, cảnh báo ngã/SOS và 3–5 điểm chú ý từ dữ liệu; tôn trọng quyền đo/cửa sổ chia sẻ và nhãn dữ liệu mô phỏng, không kết luận chẩn đoán.
- **Cảnh báo:** vòng đời `suspected → unconfirmed/open → acknowledged → resolved/cancelled`, ack/resolve compare-and-set, outbox trong ứng dụng + SSE. **V10a backend** thêm chính sách leo thang trong ứng dụng (`subject_rules` kind `alert_escalation`, scheduler 60 giây, outbox `escalation`); mặc định tắt; thông báo đẩy khi rời ứng dụng (v15) bật ở Tài khoản, máy chủ cần `WEB_PUSH_ENABLED` và khóa VAPID. Nav Cảnh báo mang badge **số cảnh báo đang mở** của hồ sơ đang xem (tối đa 20, `20+` khi còn trang sau); hộp thông báo toàn tài khoản ở `/app/alerts?view=notifications` và banner “Có thông báo mới” dẫn đúng incident; stream bị thu hồi khi mất quyền, khóa tài khoản hoặc phiên hết hạn. **Từ 27/12/2026:** nghi ngã rồi thiết bị im lặng 2 phút thì báo gia đình ngay; SOS khi máy chưa có giờ vẫn được nhận nếu chắc ai đang đeo.
- **Liên hệ khẩn cấp:** tối đa 5 liên hệ/hồ sơ, một liên hệ chính, số điện thoại có `tel:` trong chi tiết cảnh báo; chỉ chủ hồ sơ ghi, người thân có quyền nhận cảnh báo được đọc.
- **Việc bảo trì:** xem/đóng việc theo quyền hồ sơ; chủ hồ sơ tạo việc cho thiết bị đang gắn (kiểm thiết bị, hạn xử lý, lý do đóng).
- **Lưu trữ và yêu cầu xóa:** chủ hồ sơ lưu trữ hồ sơ (thu hồi liên kết chia sẻ, **không xóa** dữ liệu) hoặc ghi nhận yêu cầu xóa dữ liệu để xử lý thủ công. Retention job **mặc định tắt** có thể xóa telemetry/outbox đã kết thúc/realtime/AI summary/nháp trợ lý đã hết hạn theo tuổi khi cấu hình `RETENTION_*`; chưa có xóa cứng toàn bộ hồ sơ hay xóa xuyên backup/AI cache.
- **Quản trị:** người dùng, thiết bị, policy thiết bị có preview/publish CAS, audit, tổng quan, trạng thái job nền (`GET /admin/jobs` chỉ đọc `job_runs`) và tổng hợp outbox (`GET /admin/outbox/summary`, chỉ counter theo trạng thái/kênh/kind, không trả nội dung/người nhận). Tab thiết bị có danh sách, cấp mã gắn thiết bị và xoay khóa; tạo thiết bị mới hiện vẫn qua API admin.
- **Studio:** draft → preview chỉ đọc → publish CAS `baseRevision + digest` → rollback tạo bản mới; dữ liệu preview/data tôn trọng mốc chia sẻ và quyền cảnh báo.
- **Trợ lý:** `/app/assistant` là một khung trò chuyện: hỏi về số liệu, cách chăm sóc hoặc nhờ đặt lịch nhắc; gõ, nói hay chụp đơn thuốc. Các cuộc trò chuyện được lưu riêng cho từng tài khoản (50 cuộc gần nhất mỗi hồ sơ), mở lại và xóa được. Câu trả lời dựa trên aggregate đã kiểm quyền, có `dataQuality` (độ phủ, khoảng thiếu, nguồn mô phỏng, giới hạn), fallback template xác định khi chưa cấu hình provider. Thiếu quyền số đo hiển thị 403 là trạng thái quyền, không retry vô ích; đổi hồ sơ xóa hội thoại cũ. AI không nằm trên đường cảnh báo và không tự xác nhận/đóng cảnh báo. **FR-21 backend (21–22/11/2026):** trợ lý tạo **nháp** lịch nhắc (`care_reminder.create`) và **nháp việc bảo trì** (`maintenance_task.create`), người dùng xem preview rồi xác nhận mới ghi; nháp hết hạn 15 phút, owner-only, audit; API trả cả danh sách việc trợ lý **không được** làm (ack/đóng cảnh báo, chẩn đoán/kê đơn, đổi quyền/thiết bị, xóa dữ liệu). Có parser rule-based cho câu đơn giản (“nhắc tôi … lúc 8h”, “hằng ngày”, “thứ 2–6”, “mai”) và `PATCH` sửa nháp trước confirm; `GET /subjects/:id/assistant/drafts` trả nháp còn hạn để UI khôi phục; `requestKey` tùy chọn chống tạo trùng khi retry. Đã hiểu ngày kết thúc dạng ngày/tháng(/năm), “đến hết ngày …” và “trong N ngày/tuần” tính cả ngày bắt đầu; parser v3 sửa ánh xạ thứ theo ISO (1 = thứ Hai). Sau khi người dùng duyệt ngày 25/11/2026, `/app` và `/app/assistant` có thẻ xem/sửa/xác nhận/hủy lịch nhắc và khôi phục nháp còn hạn. Route preview cũ chỉ redirect trong DEV. Confirm bắt buộc gửi `previewDigest` đã xem, nháp bị sửa ở tab khác trả 409 để tải lại. Luồng chính vẫn dùng rule-based; planner nhiều lượt ở preview riêng. Không tự sửa lịch/nháp cũ. Kiểm ngày 25/11/2026: typecheck/build API và web đạt, parser + actions 56/56, web preview 61/61; sau khi áp dụng vào màn chính, typecheck/build web và 47/47 test liên quan trong 4 file đạt. Đã kiểm màn chính trên trình duyệt với API thật và PGlite tổng hợp; xem [báo cáo FR-21](reports/qa/v11a-assistant-actions.md).


- **Tự động tạo lịch (trong trang Trợ lý từ 27/12/2026):** yêu cầu rõ được thực hiện cả nhóm; xin gợi ý chỉ nhận đề xuất; thiếu dữ kiện thì hỏi và giữ ngữ cảnh. Receipt khôi phục kết quả khi tải lại/retry, không tạo trùng; có thể gỡ nhóm vừa tạo trong 15 phút nếu các lịch chưa bị thay đổi. API liên quan **57/57**, web **42/42**, provider thật **8/8 phép kiểm với 6 lượt model**; browser tạo → reload → gỡ trở về baseline. Click/touch mobile và PostgreSQL row-lock race chưa được chứng minh. Xem [contract](docs/15-tu-dong-tao-lich.md) và [báo cáo](reports/qa/v11c-assistant-automation.md).

## Chạy nhanh

Yêu cầu: Node.js ≥ 24, pnpm 12. Docker/PostgreSQL không bắt buộc (mặc định dùng PGlite).

```bash
# 1) Cài dependency và build hợp đồng dùng chung
pnpm install
pnpm build:contracts

# 2) Tạo DB demo + dữ liệu tổng hợp (chạy khi API đang tắt)
cd backend && pnpm seed && cd ../..

# 3) API (cổng 3000)
cd backend && pnpm dev

# 4) Web (cổng 5173) — mở terminal khác
cd frontend && pnpm dev
```

Mở http://localhost:5173. Tài khoản demo **chỉ dùng khi chạy seed local, không hiện trong UI**: gõ tay email/mật khẩu ở trang đăng nhập. Giao diện công khai không còn khối tự điền tài khoản, và các chuỗi này không có trong bundle web gửi tới trình duyệt.

| Vai trò | Email | Mật khẩu |
| --- | --- | --- |
| Chủ hồ sơ | `ba-an@demo.heart-iot.local` | `demo-heart-iot-2026` |
| Người thân | `minh@demo.heart-iot.local` | `demo-heart-iot-2026` |
| Quản trị | `admin@demo.heart-iot.local` | `demo-admin-2026` |

Thiết bị demo cho simulator:

```bash
export HEART_IOT_DEVICE_ID=dddddddd-dddd-4ddd-8ddd-dddddddddddd
export HEART_IOT_DEVICE_KEY=demo-device-key-HEARTIOT-2026-001
cd tools/simulator && npx tsx src/cli.ts demo --fast
```

Simulator gửi telemetry/sự kiện ngã qua đúng đường thiết bị (`POST /api/v1/ingest/*`), không dùng cookie hay đường tắt quyền.

### PostgreSQL và MQTT qua Docker (tùy chọn)

Docker không bắt buộc cho demo. Chạy mặc định chỉ dựng PostgreSQL:

```bash
docker compose -f infra/compose.yaml up -d
```

`docker compose` mặc định **không** dựng MQTT: service `mosquitto` nằm sau profile `mqtt-experimental`, chỉ bind `127.0.0.1` và bắt buộc `password_file` + ACL theo `device_id`. Adapter MQTT đã subscribe telemetry/events và publish ACK sự kiện, nhưng vẫn chưa xác thực khóa thiết bị ở tầng ứng dụng, chưa có ingest `status`, chưa kiểm broker/ACL/TLS thật — nên **không** dùng MQTT cho demo cảnh báo. `POST /api/v1/ingest/*` là đường ingest chính thức; MQTT vẫn là thử nghiệm. Cách tạo credential cục bộ, cách bật profile và giới hạn của broker: [`infra/README.md`](infra/README.md).

## Kiểm thử

```bash
pnpm -r typecheck

cd backend && pnpm test                  # Jest, PGlite in-memory
cd frontend && pnpm test                  # Vitest + Testing Library
cd frontend && pnpm build                 # typecheck + Vite production build
cd tools/simulator && npm test            # node:test (cần pnpm build:contracts trước)
cd frontend && pnpm test:e2e              # Playwright 26 test; cần API + web server
python tools/docs/build.py --check        # HTML khớp nguồn Markdown/JSON
node tools/docs/check-examples.mjs        # mọi payload mẫu parse bằng schema (cần pnpm build:contracts)
node infra/check-mqtt-exposure.mjs        # broker không anonymous, 1883 không mở ra ngoài loopback
```

Kết quả API chạy ngày **24/11/2026** (V10a + V10b backend + retention + OpenAPI data groups/route contract + security headers/auth hardening); các số web/E2E bên dưới vẫn là lần chạy **18/11/2026**:

| Hạng mục | Kết quả |
| --- | --- |
| Giao diện v13 (27/12/2026) | web **47 file/427 test**, E2E **81/81** trên ba trình duyệt, typecheck và build web pass |
| API (`pnpm --filter @heart-iot/api test`) | **36 suite / 331 test pass** (gồm 14 test V10a + 8 test V10b + 1 test MQTT events/ACK + 2 test retention/preview + 1 test quan sát job nền + 1 test outbox admin + 11 test trợ lý hành động + 11 test parser + 1 test hợp đồng OpenAPI + 1 test security headers + 5 test auth hardening) |
| Web unit (`pnpm test` trong `frontend`) | **44 file / 390 test pass** (22/11/2026, chạy tuần tự) |
| Simulator (`cd tools/simulator && npm test`) | **23 test pass** |
| E2E (`pnpm --filter @heart-iot/web test:e2e`) | **78/78 pass** (26 test × Chromium/Firefox/WebKit); gồm landing/login/404/lời mời, Hôm nay, cảnh báo, lịch sử và test 60 giây không refetch |
| Docs HTML (`tools/docs/.venv/Scripts/python.exe tools/docs/build.py --check`) | pass sau khi sinh lại; **381 liên kết/296 ID** (24/11/2026) |
| Payload mẫu (`node tools/docs/check-examples.mjs`) | parse đủ 5/5 payload bằng schema tương ứng |
| OpenAPI (`pnpm openapi:check`) | pass; 91 path/115 operation, 125 schema; 1 test hợp đồng so route 21 controller (toàn bộ controller backend); **chưa kiểm schema/response runtime** |
| Validator nội bộ (`pnpm --filter @heart-iot/contracts test`) | **10/10 test pass** cho operationId/tag/path param/2xx/security/ref; không thay validator độc lập |
| CI (`.github/workflows/ci.yml`) | **pass** run [45438392309](https://github.com/Tung204/Heart-iot/actions/runs/45438392309): `check` 3m52s + `PostgreSQL smoke` 42s + `Browser E2E` 2m33s (test 78/78 trong 49,9s) (24/11/2026) |
| Live smoke API (process thật, DB PGlite mới, `curl`) | pass 23/11/2026: health, 3 tài khoản, quyền caregiver/admin, nháp → confirm → đúng một lịch nhắc; chi tiết `reports/qa/v12-live-smoke.md` |
| PostgreSQL thật | pass 23/11/2026: PostgreSQL 17.11 local + job CI `PostgreSQL smoke`; migrate/seed/health/quyền/nháp → confirm; chi tiết `reports/qa/v12-postgres-smoke.md` |
| Browser E2E | pass 24/11/2026: **78/78** (26 × Chromium/Firefox/WebKit) local và job CI; API PGlite + seed, Playwright tự bật Vite. Còn cảnh báo React `setState` trong `NavIcon` |
| PostgreSQL tải ngắn | pass 23/11/2026: 2 lượt × 5 giây × 3 endpoint × concurrency 1/10/25/50; khoảng 40k request/lượt, **0 lỗi**; p95 ở concurrency 50: health 47–51 ms, subjects 156–166 ms, alerts 281–285 ms (local, một process). Chi tiết `reports/qa/v12-postgres-load.md` |
| API randomized (`pnpm --filter @heart-iot/api test:random --seed=20261121`) | **36 suite / 331 test pass** ngày 24/11/2026 |
| Auth hardening | pass 24/11/2026: 10 sai theo cặp IP+email → 429; IP khác vẫn đăng nhập đúng; 30 sai/IP → 429; `Cache-Control: no-store`. Chi tiết `reports/qa/v12-auth-hardening.md` |
| Typecheck, backend build, MQTT exposure | **pass** typecheck toàn monorepo + `nest build` + **16/16** MQTT exposure (22/11/2026); web production build/seed **không chạy lại** |

Bằng chứng test/handoff/review nằm ở `reports/handoffs/`, `reports/qa/`, `reports/worklog/`; ảnh và số đo giao diện v7 ở `reports/qa/evidence/v7-*/`. Không dùng kết quả trong tài liệu thay cho việc chạy lại. CI đã chạy thật trên GitHub (run 45438392309), gồm Browser E2E trên Chromium, Firefox và WebKit.

## Thành phần

```text
frontend/               React 19, Vite, TanStack Query, Vitest, Playwright
backend/                NestJS 11, Drizzle, PGlite/PostgreSQL, Jest
packages/contracts/     Schema zod dùng chung cho API/web/simulator
tools/simulator/        CLI giả lập thiết bị (telemetry, fall, queue retry)
infra/                  compose PostgreSQL (mặc định) + Mosquitto sau profile thử nghiệm
docs/                   Thiết kế, yêu cầu, quyết định, HTML sinh từ Markdown
reports/                Handoff, worklog, journal điều phối, báo cáo review
```

`frontend/` và `backend/` là hai package độc lập: frontend chỉ gọi API qua HTTP, không import mã backend; backend không phụ thuộc frontend. `packages/contracts` giữ schema zod dùng chung để hai bên không lệch hợp đồng. Chạy API và web ở hai tiến trình/port riêng.

Backend là modular monolith: `auth`, `access`, `subjects`, `care`, `emergency-contacts`, `devices`, `ingest`, `measurements`, `incidents`, `notifications`, `realtime`, `studio`, `assistant`, `maintenance`, `admin`, `policy`, `health`. UI và trợ lý dùng chung service nghiệp vụ; AI không nằm trên đường cảnh báo.

## Quyết định kỹ thuật chính

- Phiên đăng nhập bằng cookie HttpOnly + bảng `sessions` (thu hồi ngay), không dùng JWT.
- PGlite mặc định cho dev/test; cùng schema Drizzle chạy được PostgreSQL qua `DATABASE_URL`.
- Cảnh báo: revision đơn điệu, ack/resolve compare-and-set, outbox + SSE, thu hồi quyền/khóa tài khoản đóng stream.
- Sự kiện và telemetry được gán theo **assignment tại `measured_at`**, không theo chủ đang mở; mẫu không xác định được thời gian/assignment bị cách ly thay vì gán sang chủ mới.
- Studio: draft → preview chỉ đọc → publish CAS `baseRevision + digest` → rollback tạo bản mới.
- Trợ lý: tổng hợp số liệu thật, adapter OpenAI-compatible tùy chọn, fallback template xác định; không chẩn đoán/kê đơn.
- Dữ liệu demo được đánh dấu `source=simulator` / `is_synthetic=true`; UI hiển thị nhãn mô phỏng.
- Quyền xem số đo (`canViewMeasurements`) tách khỏi quyền nhận cảnh báo; admin không mặc định đọc dữ liệu sức khỏe.

ADR: [docs/decisions/0002-nen-tang-trien-khai.md](docs/decisions/0002-nen-tang-trien-khai.md).

## Giới hạn đã biết

- **Phần cứng/firmware:** có sơ đồ nối dây đề xuất theo BOM bản 2, **chưa mua, chưa lắp, chưa đo**; chưa có firmware ESP32, thời lượng pin hoặc số liệu đo thật.
- **Độ chính xác té ngã:** chưa có phép đo precision/recall/F1; cửa sổ hủy 20 giây chỉ là tham số demo đề xuất.
- **MQTT:** chỉ là profile thử nghiệm; adapter subscribe telemetry/events, ingest fall/SOS dùng chung state machine và publish ACK, nhưng chưa có ingest `status`, chưa xác thực khóa thiết bị ở tầng ứng dụng, chưa kiểm ACL/TLS với broker thật. HTTP là đường chính thức.
- **Thông báo:** in-app là kênh chính. Thông báo đẩy mặc định tắt trên máy chủ, mới kiểm thật trên Chrome/Windows; chưa kiểm Firefox, Safari, điện thoại và khi tắt hẳn trình duyệt. Email/SMS chưa có.
- **Nhắc chăm sóc trên thiết bị:** FR-15 mới có phần web; chưa có hàng đợi lệnh xuống thiết bị, rung/nút xác nhận trên firmware hay sự kiện gửi ngược.
- **Xóa/retention:** lưu trữ hồ sơ chỉ ẩn khỏi danh sách và thu hồi chia sẻ; yêu cầu xóa chỉ được ghi audit; retention **mặc định tắt** mới xóa một số lớp theo tuổi (gồm nháp trợ lý đã hết hạn), có `GET /admin/retention/preview` chỉ đọc; chưa xóa cứng toàn bộ hồ sơ/export/backup/AI cache và chưa có API/UI cấu hình; admin đã xem tổng hợp outbox chỉ đọc nhưng chưa có UI/cảnh báo khi outbox kẹt.
- **AI:** đặt lịch bằng lời (có AI) và nháp theo mẫu câu (không AI) đều ở trang Trợ lý. Chưa có UI nháp bảo trì, RAG hay general agent; chưa đánh giá độ hiểu đúng trên nhiều câu thật.
- **Hạ tầng:** chưa benchmark PostgreSQL thật, nhiều instance, backup/restore, TLS, xoay secret production; PGlite mở file DB độc quyền theo process nên phải dừng API trước khi `pnpm seed`/migration.
- **Kiểm thử:** API **331 test/36 suite** đã qua ngày 24/11/2026 (V10a + nền tảng V10b + MQTT events/ACK + retention + FR-21 backend/parser + quan sát job/outbox admin); web **390 test** (22/11/2026; chạy tuần tự), E2E 78/78 (24/11/2026; 26 × Chromium/Firefox/WebKit) và simulator 23 test; randomized **331/331** (seed 20261121) đã qua, CI GitHub pass cả `check`, `PostgreSQL smoke` và `Browser E2E`, chưa đo p95/NFR-07 trên mạng thật/dashboard (chỉ đo tải ngắn local trên 3 endpoint), chưa kiểm khả dụng với người cao tuổi/người chăm sóc thật; có OpenAPI cho quản trị, trợ lý, hồ sơ/số đo/phiếu đi khám/cảnh báo/thiết bị/chia sẻ chăm sóc/lịch nhắc/liên hệ khẩn cấp/bảo trì/cấu hình chính sách/thông báo/xác thực/studio/ingest telemetry/health/realtime tại `docs/api/openapi.v1.json`; đã phủ đủ route toàn bộ controller backend nhưng chưa kiểm schema/response runtime, đã có validator nội bộ + test, CI pass và smoke PostgreSQL thật, nhưng chưa có validator độc lập/generated client; chưa kiểm tải/multi-instance/backup.
- **Giao diện:** code-split theo route đã có; v7 chưa đo lại kích thước bundle hay hiệu năng trên mạng thật. Mới có một vòng review độc lập cho phần nền tảng giao diện v7 (`reports/qa/v7-foundation-review.md`); chưa kiểm Firefox/WebKit.

## Đọc tiếp

- [Mục lục tài liệu](docs/README.md)
- [Yêu cầu và phạm vi](docs/02-yeu-cau-va-pham-vi.md)
- [Kiến trúc](docs/03-kien-truc-he-thong.md)
- [Dữ liệu và giao tiếp](docs/04-du-lieu-va-giao-tiep.md)
- [Trải nghiệm và màn hình](docs/06-trai-nghiem-va-man-hinh.md)
- [Kế hoạch triển khai + trạng thái](docs/14-ke-hoach-trien-khai-phan-mem.md)
- [Bản HTML ngoại tuyến](docs/html/index.html) — sinh lại bằng `python tools/docs/build.py`
