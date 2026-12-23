# Heart-iot — Giám sát sức khỏe IoT

**Hệ thống giám sát sức khỏe và cảnh báo té ngã cho người cao tuổi, có trợ lý AI hỗ trợ đọc dữ liệu.**

Repo này là bản triển khai phần mềm của đồ án: API nghiệp vụ, web responsive cho người dùng/người thân/quản trị, simulator thiết bị và bộ dữ liệu demo tổng hợp. Thiết kế gốc nằm trong `docs/`; kế hoạch và trạng thái triển khai ở [docs/14](docs/14-ke-hoach-trien-khai-phan-mem.md).

> **Trạng thái 30/11/2026 — backend + web V9.2/V10a/V10b/V11a trên nền giao diện v7:** đã có mã chạy được trong phạm vi kỹ thuật, bộ test tự động, ảnh preview 1280/390 và luồng demo end-to-end trên máy cục bộ. Giao diện ứng dụng giữ nguyên hệ thiết kế v7 (**`/app` là Hôm nay**, **`/app/overview` là Sức khỏe**, nav chính **4 mục Hôm nay/Cảnh báo/Sức khỏe/Người thân**), bổ sung đầy đủ UI + backend cho: **V9.2** (xem trước cấu hình nháp chưa lưu trên `/app/care`), **V10a** (tab **Nhắc lại cảnh báo** `/app/alerts?view=policy`, `deliveries` chi tiết trong `/app/alerts/:id`, phân loại thông báo leo thang/chăm sóc), **V10b** (Service Worker `frontend/public/sw.js`, UI `/app/settings#notifications` tách công tắc khẩn/chăm sóc với payload màn hình khóa trung tính và `target` chuẩn hóa sẵn cho Mobile App, tự dọn subscription khi đăng xuất), và **V11a / FR-21** (tạo/sửa/xác nhận/hủy nháp lịch nhắc và nháp việc bảo trì + bảng ranh giới `can/cannot` trên `/app`). **Chưa** có firmware ESP32, chưa đo độ chính xác phát hiện ngã, chưa benchmark PostgreSQL thật, chưa kiểm đẩy Web Push thật qua FCM/APNs khi đóng trình duyệt trên thiết bị thật, chưa có Mobile App native, chưa xóa vĩnh viễn dữ liệu và chưa được giảng viên nghiệm thu. MQTT vẫn là thử nghiệm (đã có ingest sự kiện + ACK trong mã, chưa kiểm broker/ACL thật); HTTP là đường ingest chính thức. Không dùng repo này để khẳng định sản phẩm đã hoàn chỉnh.

**Preview tái thiết kế toàn bộ giao diện Obsidian Vitality × Ivory Silk (02/12/2026, đang chờ duyệt):** tái thiết kế kiến trúc bố cục, màu sắc và chuyển động trên toàn bộ `/app/*` và 3 trang công khai (`/`, `/login`, `/register`): chế độ Sáng/Tối/Tự động (`heart-iot:theme`), ánh sáng nền chiều sâu, bề mặt **Double-Bezel**, **Emerald-Jade** tách bạch khỏi **Crimson** khẩn cấp, **Bento 2 cột** + radar beacon trên `/app`, **Biometric Hero Bento** + sóng ECG SVG + thanh pin trên `/app/overview`, **Cinema Feature Explorer** ngang + **Gapless Bento** + đường tín hiệu SVG + GSAP 3D `quickTo` tilt trên `/`, đồng thời cập nhật 7 ảnh WebP sản phẩm mới (dữ liệu tổng hợp). Phạm vi, impact map và 24 ảnh preview Light/Dark/Mobile/Chữ lớn ở [tài liệu trải nghiệm](docs/06-trai-nghiem-va-man-hinh.md).

## Tính năng hiện có

- **Tài khoản và phiên:** đăng ký/đăng nhập/đăng xuất bằng cookie HttpOnly + bảng `sessions`; đổi tên hiển thị, đổi mật khẩu (giữ phiên hiện tại, thu hồi phiên khác), xem và thu hồi từng phiên; admin khóa tài khoản sẽ thu hồi phiên. Đăng nhập sai bị giới hạn theo **cặp IP+email (10 lần/15 phút)** và theo IP (30 lần/15 phút), không khóa toàn tài khoản từ IP khác.
- **Hồ sơ và chia sẻ:** tạo/sửa hồ sơ, mời người thân, chấp nhận/thu hồi quyền, giới hạn số ngày lịch sử. `/app` là Hôm nay; `/app/overview` là Sức khỏe chi tiết; nav chính chỉ 4 mục, mọi trang khác đi vào từ đúng ngữ cảnh hồ sơ (Thiết bị, Chia sẻ và liên hệ, Công việc) hoặc từ menu tài khoản. Quyền `canViewMeasurements` tách khỏi quyền nhận cảnh báo: người thân có thể nhận cảnh báo mà không xem nhịp tim/bước chân/lịch sử/CSV.
- **Dữ liệu đo:** ingest telemetry HTTP, chống trùng, gán theo assignment tại `measured_at`, cách ly mẫu lệch giờ/ngoài assignment; tổng hợp ngày, lịch sử có khoảng thiếu/độ phủ, CSV, xu hướng 7/14/30 ngày.
- **Nhắc chăm sóc (FR-15 phần web + V9.1/V9.2):** `/app/care` cho chủ hồ sơ tạo/sửa/lưu trữ mềm lịch nhắc uống thuốc/sinh hoạt theo múi giờ hồ sơ (1–6 giờ, thứ, khoảng ngày, bật/tắt), xem tổng hợp tuân thủ 7/30 ngày và cấu hình quy tắc **Nhắc vận động nhẹ / Bản tin cuối ngày** có **Xem trước 7 ngày** trực tiếp trên cấu hình nháp chưa lưu; hỗ trợ deep link `?subjectId=`; người thân có `canViewMeasurements` xem và đánh dấu Đã thực hiện/Bỏ qua/Hoàn tác; thẻ “Nhắc hôm nay” trên Hôm nay. Không gợi ý liều/kê thuốc.
- **Phiếu đi khám (FR-16/22):** `/app/history/report` in 1 trang A4/lưu PDF, gồm độ phủ, khoảng thiếu, nhịp tim, bước chân, cảnh báo ngã/SOS và 3–5 điểm chú ý từ dữ liệu; tôn trọng quyền đo/cửa sổ chia sẻ và nhãn dữ liệu mô phỏng, không kết luận chẩn đoán.
- **Cảnh báo & Thông báo (V10a + V10b):** vòng đời `suspected → unconfirmed/open → acknowledged → resolved/cancelled`, ack/resolve compare-and-set, outbox trong ứng dụng + SSE. Tab **Nhắc lại cảnh báo** (`/app/alerts?view=policy`, chủ hồ sơ) cấu hình leo thang cho cảnh báo `open` (mặc định tắt, bắt buộc xem trước cấu hình nháp trước khi lưu); chi tiết cảnh báo `/app/alerts/:id` hiển thị tóm tắt + `<details>` lịch sử `deliveries` theo từng người nhận; hộp thông báo `/app/alerts?view=notifications` phân biệt nhãn leo thang/nhắc chăm sóc/bản tin và dẫn đúng đích. **Web Push (V10b)** sau cờ `WEB_PUSH_ENABLED`: Service Worker `frontend/public/sw.js`, UI `/app/settings#notifications`, tách công tắc **Cảnh báo khẩn (`webPush`)** và **Chăm sóc (`webPushCare`, mặc định tắt, payload màn hình khóa trung tính không lộ số đo)**, mang `target` chuẩn hóa sẵn cho Mobile App, tự dọn subscription khi đăng xuất. Nav Cảnh báo mang badge **số cảnh báo đang mở** của hồ sơ đang xem (tối đa 20, `20+` khi còn trang sau); stream bị thu hồi khi mất quyền, khóa tài khoản hoặc phiên hết hạn.
- **Liên hệ khẩn cấp:** tối đa 5 liên hệ/hồ sơ, một liên hệ chính, số điện thoại có `tel:` trong chi tiết cảnh báo; chỉ chủ hồ sơ ghi, người thân có quyền nhận cảnh báo được đọc.
- **Việc bảo trì:** xem/đóng việc theo quyền hồ sơ; chủ hồ sơ tạo việc cho thiết bị đang gắn (kiểm thiết bị, hạn xử lý, lý do đóng).
- **Lưu trữ và yêu cầu xóa:** chủ hồ sơ lưu trữ hồ sơ (thu hồi liên kết chia sẻ, **không xóa** dữ liệu) hoặc ghi nhận yêu cầu xóa dữ liệu để xử lý thủ công. Retention job **mặc định tắt** có thể xóa telemetry/outbox đã kết thúc/realtime/AI summary/nháp trợ lý đã hết hạn theo tuổi khi cấu hình `RETENTION_*`; chưa có xóa cứng toàn bộ hồ sơ hay xóa xuyên backup/AI cache.
- **Quản trị:** người dùng, thiết bị, policy thiết bị có preview/publish CAS, audit, tổng quan, trạng thái job nền (`GET /admin/jobs` chỉ đọc `job_runs`) và tổng hợp outbox (`GET /admin/outbox/summary`, chỉ counter theo trạng thái/kênh/kind, không trả nội dung/người nhận). Tab thiết bị có danh sách, cấp mã gắn thiết bị và xoay khóa; tạo thiết bị mới hiện vẫn qua API admin.
- **Studio:** draft → preview chỉ đọc → publish CAS `baseRevision + digest` → rollback tạo bản mới; dữ liệu preview/data tôn trọng mốc chia sẻ và quyền cảnh báo.
- **Hôm nay + trợ lý (V11a / FR-21):** `/app` giữ bố cục gọn gồm câu trạng thái, hành động Gọi/Xem cảnh báo, thẻ Nhắc hôm nay, ô hỏi + 3 gợi ý; hội thoại chỉ hiện sau khi hỏi. Câu trả lời dựa trên aggregate đã kiểm quyền, có `dataQuality` (độ phủ, khoảng thiếu, nguồn mô phỏng, giới hạn), fallback template xác định khi chưa cấu hình provider. Thiếu quyền số đo hiển thị 403 là trạng thái quyền, không retry vô ích; đổi hồ sơ xóa hội thoại cũ. AI không nằm trên đường cảnh báo và không tự xác nhận/đóng cảnh báo. **FR-21 backend + UI trên `/app` (30/11/2026):** chủ hồ sơ có thể tạo **nháp lịch nhắc** (`care_reminder.create` qua parser rule-based câu tiếng Việt đơn giản hoặc biểu mẫu) và **nháp việc bảo trì** (`maintenance_task.create` qua biểu mẫu chọn thiết bị đang gắn), kèm gợi ý 1 chạm khi gõ câu nhắc trong ô hỏi; xem preview, sửa tại chỗ (`PATCH`), tự khôi phục nháp còn hạn sau reload, xác nhận mới ghi vào DB hoặc hủy nháp; khối `<details>` hiển thị danh sách việc trợ lý **có thể / không được phép** làm cho mọi vai trò. Chưa hiểu câu phức tạp, khoảng tương đối (“trong 7 ngày”) hay dùng LLM sinh nháp.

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

Kết quả kiểm chứng gần nhất chạy ngày **30/11/2026** (hoàn thiện V9.2/V10a/V10b/V11a trên nhánh `v10-backend`); các hạng mục đánh dấu ngày khác giữ đúng mốc chạy thật gần nhất:

| Hạng mục | Kết quả |
| --- | --- |
| API (`pnpm --filter @heart-iot/api test`) | **36 suite / 335 test pass** (30/11/2026 tại commit `ae0aae7`; không đổi mã backend trong đợt redesign UI) |
| Web unit (`pnpm --filter @heart-iot/web test`) | **48 file / 405 test pass** (02/12/2026, chạy tuần tự sau tái thiết kế Obsidian Vitality × Ivory Silk) |
| E2E (`pnpm --filter @heart-iot/web exec playwright test --workers=1`) | **90/90 pass** (02/12/2026 sau tái thiết kế Obsidian Vitality × Ivory Silk; 30 kịch bản × Chromium/Firefox/WebKit) |
| Typecheck & Production build | **pass** toàn monorepo (`pnpm -r typecheck`) và `frontend build` (`vite build`) sau tái thiết kế UI (02/12/2026); `backend build` pass tại mốc `ae0aae7` |
| Migration DB trống & Seed (`pnpm --filter @heart-iot/api seed`) | **pass** trên PGlite mới (30/11/2026, gồm migration `0012_wonderful_sabra.sql` thêm `web_push_care_enabled`) |
| Preview UI & Service Worker thật trên Chromium | **24/24 ảnh Light/Dark/Mobile/Chữ lớn** tại `reports/qa/evidence/clarity-redesign/` (02/12/2026, `h1Count=1`, `overflowX=0`, `0 console error`) + 10/10 ảnh chức năng V9.2–V11a tại `reports/qa/evidence/v9-v11a-ui/`; `/sw.js` đăng ký hoạt động và `showNotification` thành công trên Chromium (`channel: 'chromium'`), `pushManager.subscribe` trả `AbortError` do headless Chromium không có FCM push service (30/11/2026) |
| OpenAPI (`pnpm openapi:check`) & Validator nội bộ (`@heart-iot/contracts test`) | **pass**; 79 path/99 operation; **10/10 test pass** (30/11/2026); chưa kiểm schema/response runtime |
| Docs HTML (`tools/docs/.venv/Scripts/python.exe tools/docs/build.py --check`) | **pass** sau khi sinh lại (30/11/2026) |
| Payload mẫu (`node tools/docs/check-examples.mjs`) | parse đủ 5/5 payload bằng schema tương ứng (30/11/2026) |
| Simulator (`cd tools/simulator && npm test`) | **23 test pass** (18/11/2026; không thay đổi simulator trong đợt 30/11) |
| CI (`.github/workflows/ci.yml`) | **pass** run [45438392309](https://github.com/Tung204/Heart-iot/actions/runs/45438392309) (24/11/2026; chưa chạy CI sau commit 30/11) |
| PostgreSQL thật & tải ngắn | pass 23/11/2026 trên PostgreSQL 17.11 local + CI `PostgreSQL smoke`; tải ngắn 2 lượt × 5 giây (~40k req/lượt, 0 lỗi); chi tiết `reports/qa/v12-postgres-smoke.md`, `v12-postgres-load.md` |
| Auth hardening & MQTT exposure | pass 24/11/2026 (`v12-auth-hardening.md`) và 16/16 MQTT exposure (22/11/2026) |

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

- **Phần cứng/firmware:** chưa có firmware ESP32, BOM, sơ đồ chân, thời lượng pin hoặc số liệu đo thật.
- **Độ chính xác té ngã:** chưa có phép đo precision/recall/F1; cửa sổ hủy 20 giây chỉ là tham số demo đề xuất.
- **MQTT:** chỉ là profile thử nghiệm; adapter subscribe telemetry/events, ingest fall/SOS dùng chung state machine và publish ACK, nhưng chưa có ingest `status`, chưa xác thực khóa thiết bị ở tầng ứng dụng, chưa kiểm ACL/TLS với broker thật. HTTP là đường chính thức.
- **Thông báo:** in-app là kênh chính; Web Push (V10b) đã có backend, Service Worker `frontend/public/sw.js` và UI `/app/settings#notifications` sau cờ `WEB_PUSH_ENABLED` (tách `webPush` khẩn và `webPushCare` chăm sóc nội dung trung tính), đã kiểm đăng ký `/sw.js` + `showNotification` trên Chromium cục bộ (headless Chromium không có FCM push service nên `pushManager.subscribe` trả `AbortError`); **chưa** kiểm đẩy thật qua FCM/APNs trên HTTPS production/thiết bị thật hay khi đóng trình duyệt trên mọi nền tảng; email/SMS và ứng dụng di động native chưa triển khai.
- **Nhắc chăm sóc trên thiết bị:** FR-15 mới có phần web; chưa có hàng đợi lệnh xuống thiết bị, rung/nút xác nhận trên firmware hay sự kiện gửi ngược.
- **Xóa/retention:** lưu trữ hồ sơ chỉ ẩn khỏi danh sách và thu hồi chia sẻ; yêu cầu xóa chỉ được ghi audit; retention **mặc định tắt** mới xóa một số lớp theo tuổi (gồm nháp trợ lý đã hết hạn), có `GET /admin/retention/preview` chỉ đọc; chưa xóa cứng toàn bộ hồ sơ/export/backup/AI cache và chưa có API/UI cấu hình; admin đã xem tổng hợp outbox chỉ đọc nhưng chưa có UI/cảnh báo khi outbox kẹt.
- **AI:** tóm tắt/hỏi đáp giới hạn + backend & UI nháp lịch nhắc/việc bảo trì trên `/app` (FR-21); **chưa** hiểu câu lệnh phức tạp/khoảng tương đối, chưa dùng LLM sinh nháp, chưa có RAG (`FR-23`), planner/tool registry, scheduler hay runtime `agent_runs`/`run_steps`; retention nháp đã hết hạn có thể bật qua `RETENTION_ASSISTANT_DRAFT_DAYS` nhưng chưa có UI. Chưa kiểm provider thật/chi phí/độ trễ.
- **Hạ tầng:** chưa benchmark PostgreSQL thật, nhiều instance, backup/restore, TLS, xoay secret production; PGlite mở file DB độc quyền theo process nên phải dừng API trước khi `pnpm seed`/migration.
- **Kiểm thử:** ngày 02/12/2026 đã qua web **48 file / 405 test**, E2E **90/90** (30 kịch bản × Chromium/Firefox/WebKit), monorepo typecheck, `frontend build` và 24 ảnh preview tái thiết kế Light/Dark/Mobile/Chữ lớn (cùng API **36 suite / 335 test**, contracts **10/10**, OpenAPI `79 path / 99 operation`, migration DB trống + seed và 10 ảnh preview V9.2–V11a ngày 30/11/2026); chưa chạy lại CI/PostgreSQL smoke sau commit `ae0aae7`, chưa có vòng review độc lập cuối cho bản V9.2–V11a và bản tái thiết kế Obsidian Vitality × Ivory Silk, chưa đo p95/NFR-07 trên mạng thật và chưa kiểm khả dụng với người cao tuổi/người chăm sóc thật.
- **Giao diện:** code-split theo route đã có; chưa chạy lại Lighthouse, chưa đo kích thước bundle hay Core Web Vitals/60fps trên thiết bị thật sau đợt tái thiết kế 02/12; bản preview toàn bộ giao diện mới đang chờ người dùng xem và duyệt trước khi commit/áp dụng chính thức.

## Đọc tiếp

- [Mục lục tài liệu](docs/README.md)
- [Yêu cầu và phạm vi](docs/02-yeu-cau-va-pham-vi.md)
- [Kiến trúc](docs/03-kien-truc-he-thong.md)
- [Dữ liệu và giao tiếp](docs/04-du-lieu-va-giao-tiep.md)
- [Trải nghiệm và màn hình](docs/06-trai-nghiem-va-man-hinh.md)
- [Kế hoạch triển khai + trạng thái](docs/14-ke-hoach-trien-khai-phan-mem.md)
- [Bản HTML ngoại tuyến](docs/html/index.html) — sinh lại bằng `python tools/docs/build.py`
