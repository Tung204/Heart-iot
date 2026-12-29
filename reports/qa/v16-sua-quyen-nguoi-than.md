# v16 — Sửa quyền người thân tại chỗ

Ngày 27/12/2026, tiếp theo [v15](v15-push-quyen-ban-tin.md). Chưa commit, chưa deploy, chưa có người khác review. Dữ liệu tổng hợp.

## Đã làm

- Trang Chia sẻ có nút **Sửa quyền** cho từng người thân. Trước đó phải thu hồi rồi mời lại, và người thân mất lịch sử đang xem.
- `PATCH /subjects/:id/care-links/:linkId`: chỉ chủ hồ sơ; gửi đủ bộ quyền; giữ nguyên mốc chia sẻ; ghi audit quyền cũ và mới; lưu lại y như cũ thì không sinh sự kiện. Liên kết đã thu hồi không sửa để mở lại được.
- Người thân đang mở ứng dụng thấy thông báo quyền mới; dữ liệu xem theo quyền cũ bị xóa khỏi màn hình và tải lại.

### Bổ sung: lời mời đang chờ

- Mục “Lời mời đã gửi” có nút **Sửa quyền** khi lời mời còn chờ. `PATCH /subjects/:id/invitations/:invitationId`: chỉ chủ hồ sơ, đường dẫn và hạn giữ nguyên, có audit.
- Người được mời gửi kèm bộ quyền họ đã đọc (`expectedPermissions`). Chủ hồ sơ đổi sau lúc đó thì trả 409, trang tải quyền mới để họ xem lại. Trường này không bắt buộc nên client cũ vẫn chấp nhận được, nhưng không có bước xem lại.
- Lời mời đã chấp nhận hoặc hết hạn thì từ chối sửa, nói rõ phải làm gì tiếp.
- **Hủy lời mời** (`DELETE` cùng đường dẫn), có bước xác nhận: đường dẫn mất hiệu lực ngay, ẩn khỏi trang nếu vừa tạo, mời lại được cùng email. Bấm lại vẫn trả 204; đã chấp nhận thì 409 và chỉ sang mục thu hồi quyền. Lời mời đã hủy vẫn nằm trong danh sách với nhãn “Đã hủy”.

### Bổ sung: người thân xin thêm quyền

- Trang **Quyền xem hồ sơ** (link “Quyền của tôi” ở danh sách hồ sơ, và nút “Xin chủ hồ sơ cấp quyền” ở các màn báo chưa được chia sẻ): xem quyền đang có, chọn quyền còn thiếu, viết lời nhắn, rút lại.
- Chủ hồ sơ nhận thông báo trong ứng dụng, mở form đã điền sẵn quyền được xin; cấp hết, cấp một phần hoặc từ chối. **Không quyền nào đổi nếu chủ hồ sơ chưa lưu.** Tự sửa quyền đủ điều được xin thì yêu cầu tự đóng.
- Mỗi người một yêu cầu chờ, tối đa 3 yêu cầu trong 24 giờ (chính sách demo). Người thân khác không thấy yêu cầu. Lời nhắn không ghi vào nhật ký.
- Kết quả tới được cả người không có quyền nhận cảnh báo, kèm phần được cấp và chưa được cấp.
- API `GET/POST /subjects/:id/permission-requests`, `DELETE …/:requestId`, `POST …/:requestId/decision`; bảng `permission_requests` và loại thông báo `sharing` (migration `0016`).

## Lỗi liên quan đã sửa

| Lỗi | Trước đây | Bây giờ |
| --- | --- | --- |
| Tắt nhận cảnh báo khi người thân đang xem | Bị coi là mất cả hồ sơ, đẩy khỏi trang | Vẫn ở lại hồ sơ, chỉ mất phần cảnh báo |
| Bật “Xác nhận”/“Đóng cảnh báo” mà không nhận cảnh báo | Giao diện nói làm được, máy chủ từ chối | Hai quyền này tắt theo; áp dụng cả khi mời |
| Quyền bị rút trong lúc trợ lý đang trả lời | Vẫn trả kết quả | Kiểm lại quyền sau khi chờ AI; trả 403, kể cả khi AI lỗi |
| Nút “Xem thông báo” khi thông báo mới là bản tin hoặc nhắc giờ | Dẫn tới `/app/alerts/null` | Mở hộp thông báo |
| Trợ lý (AI thật) được hỏi về ngã khi chưa được chia sẻ cảnh báo | Trả lời “không có thông tin về các lần ngã” | Trả lời cố định “chưa được chia sẻ”, không gọi AI |
| API tóm tắt bằng AI | Bắt AI chép lại cả bảng số, mất 31–38 giây nên luôn quá giờ | AI chỉ viết chữ, bảng số lấy từ số liệu gốc |
| `postgres-smoke` gọi AI thật qua `.env` | Kết quả tùy nhà cung cấp nhanh hay chậm | Không gọi AI |
| Thiếu trường quyền số đo khi sửa | Sẽ bị hiểu là “cho xem” | Bắt buộc gửi, thiếu thì từ chối |

## Kiểm chứng ngày 27/12/2026

- API 497/497 (4 phần song song); web 435/435; E2E 81/81 trên Chromium, Firefox, WebKit (API giả lập); typecheck, build, `openapi:check`, `tools/docs/build.py --check` đạt. Không đổi cấu trúc cơ sở dữ liệu nên không chạy lại smoke PostgreSQL; simulator không đổi nên không chạy lại.
- Chạy thật hai trình duyệt Chromium cùng lúc (API thật, PGlite): chủ hồ sơ tắt nhận cảnh báo, người thân thấy thông báo sau khoảng 0,9 giây (một lượt đo), API cảnh báo trả 403, số cảnh báo ở xu hướng là `null`; bật lại thì xem được; mốc chia sẻ không đổi.
- **Sau phần lời mời:** API 498/498, web 437/437, E2E 81/81 ba trình duyệt; typecheck, build, `openapi:check`, docs đạt.
- Sửa và chấp nhận đúng cùng lúc trên PostgreSQL 17 dùng một lần, 40 lượt: 3 lượt sửa thắng, 37 lượt chấp nhận thắng, không lượt nào người được mời nhận quyền khác với quyền đã đọc.
- Chạy thật hai trình duyệt: người được mời đang mở lời mời, chủ hồ sơ tắt nhận cảnh báo; lần đồng ý đầu bị giữ lại, quyền mới hiện ra, đồng ý lại thì quyền thật khớp. Chủ hồ sơ sửa tiếp trên trang cũ thì được báo người này đã chấp nhận.
- **Sau phần hủy lời mời:** API 499/499, web 440/440, E2E 81/81 ba trình duyệt; typecheck, build, `openapi:check`, docs đạt. Hủy dùng chung khóa dòng với sửa lời mời; riêng hủy và chấp nhận đúng cùng lúc chưa thử song song.
- Chạy thật hai trình duyệt: người bị gửi nhầm đang mở lời mời, chủ hồ sơ hủy; bấm đồng ý thì trang báo không hợp lệ và họ không thấy hồ sơ nào; mời lại cùng email được.
- **Sau phần xin quyền:** API 522/522 (4 phần song song, gồm cả test trình lập lịch của một phiên làm việc khác trong cùng thư mục), web 445/445, E2E 81/81 ba trình duyệt; typecheck, build, `openapi:check`, `postgres-smoke` trên PostgreSQL 17 và docs đạt. Smoke chạy trước lần sửa trợ lý cuối cùng.
- PostgreSQL 17 dùng một lần, 12 vòng: gửi 6 yêu cầu cùng lúc chỉ tạo 1; duyệt và rút cùng lúc chỉ một việc thắng (11 duyệt, 1 rút), quyền luôn khớp; sửa tay và duyệt cùng lúc không lỗi.
- Chạy thật hai trình duyệt: chủ hồ sơ được báo sau khoảng 1,5 giây; người thân không có stream được báo sau khoảng 16 giây (hộp thông báo tải lại mỗi 20 giây). Một lượt đo.
- **Trợ lý với AI thật** (khóa đã dùng được): 4 câu hỏi của chủ hồ sơ trả lời đúng số liệu gốc trong 1,5–7 giây, không kết luận “bình thường”, phân biệt “chưa đánh dấu” với “chưa uống”. API tóm tắt sau khi sửa mất 15–20 giây, 3 trong 5 lượt kịp giới hạn 20 giây; quá giờ thì dùng mẫu. Mẫu thử nhỏ, dữ liệu mô phỏng.
- Ảnh: `evidence/v16-sua-quyen/`.

## Giới hạn

- Người thân không có quyền nhận cảnh báo thì không có kênh báo tức thời. Trả lời yêu cầu tới trong khoảng 20 giây; chủ hồ sơ tự sửa quyền mà không có yêu cầu thì họ chỉ thấy khi quay lại tab hoặc mở lại trang. Máy chủ vẫn áp quyền ngay.
- Hai tab của chủ hồ sơ cùng sửa một người: lần lưu sau thắng, có audit cả hai lần.
- Không gửi thông báo vào hộp thư khi chủ hồ sơ tự đổi quyền. Thông báo xin quyền chưa gửi qua kênh đẩy.
- API tóm tắt bằng AI còn sát giới hạn thời gian; chưa màn hình nào dùng. Cần model nhanh hơn hoặc tăng `AI_TIMEOUT_MS`.
- Trang lời mời đang mở không tự cập nhật; quyền mới hoặc việc hủy chỉ hiện khi bấm đồng ý hoặc tải lại.
