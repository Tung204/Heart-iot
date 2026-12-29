# Backend API — Heart-iot

NestJS 11 (CJS) + Drizzle ORM, chạy mặc định trên **PGlite** và có thể dùng **PostgreSQL** qua
`DATABASE_URL`. Đây là backend modular monolith cho Heart-iot, không phải dịch vụ production
đã benchmark.

## Chạy

```bash
# Ở root: cài dependency + build contracts
pnpm install && pnpm build:contracts

# Tạo DB demo + dữ liệu tổng hợp (API phải tắt vì PGlite độc quyền file)
cd backend && pnpm seed

# Dev (cổng 3000)
cd backend && pnpm dev

# Hoặc build rồi chạy
pnpm build && node dist/src/main.js
```

API base: `http://localhost:3000/api/v1`; health: `GET /api/v1/health`.
Biến môi trường xem `.env.example` ở root. Không commit `.env` hoặc khóa thiết bị thật.
`MAX_CLOCK_SKEW_SECONDS` (mặc định 120) và `SUSPECTED_TIMEOUT_MINUTES` (mặc định 2) là chính sách
demo cho cách ly/lifecycle cảnh báo, chưa phải ngưỡng y khoa đã chốt.

## Kiểm

```bash
cd backend
pnpm typecheck
pnpm test        # Jest + PGlite in-memory; không cần API đang chạy
pnpm test:random --seed=1288443891  # kiểm phụ thuộc thứ tự test
pnpm db:generate # sinh migration Drizzle khi đổi schema
pnpm db:migrate  # áp migration (dừng API trước)
pnpm seed
```

Lần chạy ngày **15/11/2026**: `pnpm test` **20 suite / 214 test pass** (109,2 s). Chạy randomized
cùng ngày với seed `1288443891`: **214/214**; các test audit đã scope theo đối tượng, không phụ thuộc thứ tự.
Con số có thể thay đổi; luôn chạy lại thay vì tin README.

## Module và ranh giới

`auth`, `access`, `subjects`, `care`, `emergency-contacts`, `devices` (kèm `device-auth`), `ingest`,
`measurements`, `incidents`, `notifications`, `realtime`, `studio`, `assistant`, `maintenance`,
`admin`, `policy`, `health`.

- Kiểm quyền theo **hồ sơ** tập trung ở `AccessService`; không dựa vào role admin để đọc dữ liệu sức khỏe.
- Quyền xem số đo (`canViewMeasurements`) tách khỏi quyền nhận cảnh báo. Người thân có thể nhận cảnh báo
  mà không xem nhịp tim/bước chân/lịch sử/CSV; trợ lý AI cần cả quyền số đo và `canViewAi`.
- Ingest thiết bị xác thực bằng header thiết bị; không dùng cookie người dùng. HTTP là đường ingest chính thức;
  adapter MQTT subscribe telemetry/events, publish ACK sự kiện và chỉ bật khi có `MQTT_URL` — profile thử nghiệm,
  không thay đường ingest chính thức.
- Telemetry/sự kiện được gán theo **assignment tại `measured_at`**; mẫu lệch giờ/ngoài assignment bị cách ly.
  Telemetry cách ly trả 202 `accepted` + `code=QUARANTINED`; sự kiện cách ly trả 202 `rejected` +
  `code=QUARANTINED` và không tạo incident/outbox/SSE.
- Cảnh báo dùng revision đơn điệu, ACK/đóng compare-and-set, outbox + SSE. Vòng đời có `suspected`,
  `unconfirmed`, `open`, `acknowledged`, `resolved`, `cancelled`; khóa tài khoản/phiên hết hạn hoặc thu hồi
  care link làm SSE gửi `revoked` và đóng stream.
- Cài đặt tài khoản: `PATCH /me`, đổi mật khẩu (thu hồi phiên khác), xem/thu hồi phiên.
- Hồ sơ có lưu trữ (`POST /subjects/:id/archive`, 204, không xóa dữ liệu) và ghi nhận yêu cầu xóa
  (`POST /subjects/:id/deletion-requests`, 202 `recorded`, chỉ audit). Retention job **mặc định tắt** cho telemetry/outbox/realtime/AI summary/nháp trợ lý đã hết hạn khi cấu hình `RETENTION_*`; **chưa có xóa cứng toàn bộ/backup.**
- Liên hệ khẩn cấp tối đa 5/hồ sơ; chủ hồ sơ ghi, caregiver có `canReceiveAlerts` đọc.
- Công việc bảo trì: xem/đóng theo quyền; chủ hồ sơ tạo cho thiết bị đang gắn.
- Studio publish dùng CAS `baseRevision + digest`; rollback tạo bản công bố mới; dữ liệu tôn trọng mốc chia sẻ.
- AI không nằm trên đường cảnh báo; không cấu hình provider vẫn có tóm tắt theo mẫu; response có `dataQuality`.
- Planner lịch nhắc: `POST /subjects/:id/assistant/plan` owner-only, schema v1, tối đa 6 lượt history/6 lịch đề xuất; chỉ diễn giải, không ghi nháp/lịch. JSON + hậu kiểm ngày/giờ/quyền; timeout/rate limit qua `AI_PLANNER_TIMEOUT_MS`, `AI_PLANNER_JSON_MODE`, `AI_PLANNER_MAX_REQUESTS_PER_MINUTE` trong `.env.example`; `AI_PLANNER_SHARE_REMINDERS` (tắt mặc định) cho gợi ý theo lịch đang có. Bộ đánh giá 76 ca ở [eval/assistant-schedule](eval/assistant-schedule/README.md). Riêng endpoint planner dùng adapter hiện có, không thêm dependency/migration. DeepSeek cục bộ đã qua 6/6 smoke; xem [contract và ranh giới](../docs/07-tro-ly-ai.md), [báo cáo](../reports/qa/v11b-assistant-planner.md).
- Command lịch nhắc (26/11/2026): `POST /subjects/:id/assistant/commands`, `GET /subjects/:id/assistant/commands/:requestKey`, `POST .../:requestKey/undo`; owner-only, schema v1. Yêu cầu rõ và đủ dữ kiện tạo nguyên nhóm trong transaction; đề xuất/hỏi lại chưa ghi lịch. Receipt/lease chống ghi trùng và phục hồi retry; kiểm lại quyền/phiên trước commit; undo cả nhóm trong 15 phút nếu chưa sửa/đánh dấu/lưu trữ. Migration `0012` thêm `assistant_commands` và `care_reminders.revision`, dùng chung row lock/revision với các đường sửa lịch. Không thêm dependency. Xem [contract](../docs/15-tu-dong-tao-lich.md), [QA 57 backend / 42 web / 8 provider](../reports/qa/v11c-assistant-automation.md); PostgreSQL race chưa kiểm.
- FR-21 backend: nháp `care_reminder.create` và `maintenance_task.create` → preview → confirm, owner-only, hết hạn/hủy/digest sai bị chặn; tạo nháp không ghi `care_reminders`/`maintenance_tasks`; `POST /subjects/:id/assistant/drafts/from-text` có parser rule-based cho câu đơn giản, gồm ngày kết thúc dạng ngày/tháng(/năm) hoặc thời hạn “trong N ngày/tuần” (parser v3, ISO weekday); `PATCH /assistant/drafts/:id` sửa nháp còn hạn trước confirm; `GET /subjects/:id/assistant/drafts` liệt kê nháp đang chờ; `requestKey` tùy chọn chống tạo trùng khi retry. Từ 25/11/2026, `POST /assistant/drafts/:id/confirm` bắt buộc body `{ "previewDigest": "<64 ký tự hex thường>" }` cho cả lịch nhắc và việc bảo trì: thiếu/sai body → 422, digest người dùng đã xem khác nháp hiện tại → 409. Caller cũ phải cập nhật; kiểm digest trong transaction trước nhánh retry đã confirmed.
- Outbox giao **trong ứng dụng**; thêm Web Push khi đặt `WEB_PUSH_ENABLED=true`; chưa có email/SMS.
  - Tạo khóa VAPID một lần: `pnpm --filter @heart-iot/api exec web-push generate-vapid-keys`, rồi điền `WEB_PUSH_VAPID_PUBLIC_KEY`, `WEB_PUSH_VAPID_PRIVATE_KEY`, `WEB_PUSH_VAPID_SUBJECT` vào `.env`. Khóa riêng là bí mật, không commit. Đổi khóa thì mọi máy phải bật lại.
  - Trình duyệt chỉ cho đăng ký trên HTTPS hoặc `localhost`; máy chủ phải ra được Internet để gọi dịch vụ đẩy.

## Giới hạn đã biết

- PGlite chỉ an toàn với một tiến trình trên một data dir; dừng API trước khi seed/migrate.
- Chưa benchmark PostgreSQL thật, nhiều instance, MQTT broker/ACL/ACK hay tải đồng thời.
- MQTT đã có ingest `events` + ACK trong mã/test (P0-2), nhưng chưa có ingest `status`, chưa xác thực khóa thiết bị
  ở tầng ứng dụng (P0-1) và chưa kiểm broker/ACL/TLS thật. Không dùng MQTT cho demo cảnh báo.
- Chưa có firmware/đo thật; dữ liệu demo là tổng hợp và có nhãn.
- Retention mới ở mức tùy chọn, mặc định tắt, chưa có API/UI/backup; chưa có xóa cứng toàn bộ hồ sơ, backup/restore, TLS/secret rotation production.
- AI runtime dài hạn (`agent_runs`/`run_steps`), general planner/tool registry, AI scheduler, RAG chưa triển khai; planner lịch nhắc giới hạn và command tự tạo nhóm lịch đã có endpoint riêng. FR-21 có nháp lịch nhắc và nháp việc bảo trì qua API có cấu trúc, parser rule-based giới hạn cho lịch nhắc, sửa nháp và danh sách nháp; giao diện lịch nhắc trên web đã được người dùng duyệt và đưa vào màn chính ngày 25/11/2026; hội thoại nhiều lượt dùng provider đang ở DEV preview chờ duyệt; retention nháp đã hết hạn có thể bật qua `RETENTION_ASSISTANT_DRAFT_DAYS`; admin có `GET /admin/retention/preview` chỉ đọc, chưa có API/UI đổi cấu hình; `GET /admin/jobs` chỉ đọc `job_runs` (3 job cố định, counter vận hành), không chạy lại job và không audit; `GET /admin/outbox/summary` chỉ đọc counter outbox theo trạng thái/kênh/kind, không trả nội dung/người nhận.
- OpenAPI **một phần** cho quản trị, trợ lý, hồ sơ/số đo/phiếu đi khám, cảnh báo, thiết bị, chia sẻ chăm sóc, lịch nhắc, liên hệ khẩn cấp, bảo trì, cấu hình chính sách, thông báo, xác thực, studio, ingest telemetry, health và realtime đã sinh từ Zod tại `docs/api/openapi.v1.json`; test `test/openapi.spec.ts` so route metadata hai mươi mốt controller (toàn bộ controller backend) với artifact. Artifact phủ đủ route nhưng chưa kiểm schema/response runtime. Hợp đồng nguồn vẫn nằm ở `packages/contracts`.

Nguồn thiết kế: [kiến trúc](../docs/03-kien-truc-he-thong.md), [dữ liệu/API](../docs/04-du-lieu-va-giao-tiep.md),
[kế hoạch + trạng thái](../docs/14-ke-hoach-trien-khai-phan-mem.md).
