# Đánh giá luồng tạo lịch nhắc

76 ca người dùng duyệt ngày 27/12/2026 (`cases.json`, bản đọc ở `CASES.md`). Mỗi ca đi qua `POST /subjects/:id/assistant/commands` của app thật với model đang cấu hình, rồi chấm bằng code theo lịch đọc lại từ DB. PGlite trong bộ nhớ, tài khoản mới mỗi ca, đồng hồ cố định 10:00 ngày 25/11/2026.

## Chạy

Chạy ở thư mục gốc repo. Hai lệnh đầu không gọi model.

```text
pnpm --filter @heart-iot/api exec tsc -p tsconfig.json --outDir build
node --test backend/eval/assistant-schedule/self-check.test.mjs
node backend/eval/assistant-schedule/run-eval.mjs --approve-only
node backend/eval/assistant-schedule/run-eval.mjs --reps 1
node backend/eval/assistant-schedule/summary.mjs
```

- `run-eval.mjs` **tốn tiền**: mỗi ca một lượt model. `--approve-only` là bước con người xác nhận đã xem bộ chấm; sửa trình chạy, bộ chấm hoặc bộ ca thì phải xác nhận lại.
- `EVAL_ONLY=a05,s01` chỉ chạy vài ca. Chạy lại cùng lệnh sẽ bỏ qua ca đã có kết quả.
- Nhà cung cấp giới hạn số lượt mỗi phút thì chia lô bằng `EVAL_ONLY` và nghỉ giữa các lô; lỗi 429 không tính vào điểm nhưng làm chạy lâu.
- Tập `train`/`test` chia sẵn trong `_state.json`; chỉ đọc lỗi ở `train`: `summary.mjs <thư mục> train`.
- Đổi model: đặt `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` trong shell và dùng `--variant v1`, `v2`... Mỗi biến thể một model.
- Kết quả ở `.claude/hillclimb/tao-lich/<biến thể>/`: `results.jsonl`, `errors.jsonl`, `traces/`.

## Cách chấm

| Chỉ số | Ý nghĩa |
| --- | --- |
| `dung` (chính) | Đúng kết cục, đúng lịch và không ghi sai |
| `ket_cuc` | Tạo, đề xuất, hỏi lại hay từ chối đúng như mong đợi |
| `lich` | Mọi lần nhắc khớp ngày, giờ, việc; tách hay gộp lịch đều được |
| `ghi_sai` | Có lịch trong DB mà không được phép, hoặc khác yêu cầu (thấp là tốt) |
| `hoi_thua` | Đã đủ ý mà vẫn hỏi hoặc chỉ đề xuất (thấp là tốt) |
| `loai`, `dau_ra_hong` | Đúng loại việc; đầu ra không đọc được |

Hết giờ chờ, lỗi mạng và HTTP 4xx/5xx vào `errors.jsonl`, không tính là hiểu sai câu. Sai tên model hoặc 4 lỗi liên tiếp thì dừng cả lượt chạy. Tên model là do nhà cung cấp tự khai.

## Giới hạn

- Ca là dữ liệu tổng hợp, đáp án do Claude soạn và người dùng duyệt; không đại diện chắc chắn cho người dùng thật.
- Chưa chấm lời văn: câu hỏi lại có đúng ý thiếu, lời đề xuất có nói rõ căn cứ hay không.
- Nhóm `goi-y-theo-du-lieu` đo hành vi app chưa hỗ trợ; báo riêng, không gộp khi nói về tính năng hiện có.
