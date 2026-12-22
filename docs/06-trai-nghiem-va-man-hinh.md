# Trải nghiệm và màn hình

> **Baseline v0.1:** danh sách màn hình gốc chưa bao gồm đầy đủ AI Workspace, theo dõi tác vụ và preview cấu hình. Yêu cầu mới về [AI và preview frontend](11-nen-tang-ai-va-cau-hinh-dong.md) vẫn là định hướng; phần đã triển khai được ghi ở mục “Hiện trạng giao diện v7” bên dưới.

**Trạng thái 23/12/2026 (hướng B “Thiết bị” + V9.2–V11a):** toàn bộ phần nhìn của web — ba trang công khai `/`, `/login`, `/register` và ứng dụng sau đăng nhập — dùng hệ thiết kế **hướng B “Thiết bị”** (mục “Hệ thiết kế hiện hành” bên dưới). Người dùng chọn hướng này sau bản xem trước trên app thật và ngày 23/12/2026 yêu cầu đưa lên, hợp nhất vào nhánh chính. Route, shell 4 mục (**Hôm nay / Cảnh báo / Sức khỏe / Người thân**), nội dung nghiệp vụ, quyền và các bất biến an toàn giữ nguyên; bố cục ba trang công khai vẫn theo phương án Connect (27/11/2026), chỉ đổi màu, chữ và chuyển động. Ứng dụng giữ bản triển khai hoàn chỉnh cho **V9.2** (xem trước cấu hình nháp chưa lưu trên `/app/care`, deep link `?subjectId=`), **V10a** (tab **Nhắc lại cảnh báo** `/app/alerts?view=policy`, chi tiết `deliveries` trong `/app/alerts/:id`, phân loại thông báo leo thang/chăm sóc trong hộp thông báo), **V10b** (Service Worker `frontend/public/sw.js` và khối **Thông báo trình duyệt** trong `/app/settings#notifications` với hai công tắc tách biệt khẩn/chăm sóc, tự dọn subscription khi đăng xuất) và **V11a / FR-21** (tạo/sửa/xác nhận/hủy nháp lịch nhắc và nháp việc bảo trì kèm bảng ranh giới `can/cannot` trên `/app`). Thiết kế kỹ thuật v0.1 vẫn là đề xuất chưa được giảng viên duyệt; Web Push là kênh phụ (mới kiểm đăng ký `/sw.js` + `showNotification` trên Chromium local, chưa kiểm nhận push thật qua FCM/APNs khi đóng trình duyệt) và chưa kiểm khả dụng với người cao tuổi/người chăm sóc thật.

## Nguyên tắc trình bày

1. **Một màn một mục đích.** Mỗi trang trả lời một câu hỏi và có một hành động chính; chi tiết số liệu nằm ở trang chuyên biệt (Sức khỏe, Lịch sử đo), không lặp trên màn đầu.
2. **Tín hiệu trước số liệu.** Việc cần làm (cảnh báo đang mở, thiết bị mất kết nối, thiếu quyền) đứng trước biểu đồ và tổng hợp.
3. **Quyền là trạng thái, không phải lỗi.** Thiếu `canViewMeasurements`/`canReceiveAlerts` hiển thị câu nghiệp vụ và không gọi API bị cấm; không hiện số 0 giả và không mời thử lại vô ích.
4. **Ngôn ngữ sản phẩm.** Không dùng “bản demo/đồ án/giảng viên/nghiệm thu” trong text, metadata hay `aria-label` của web; chỉ giữ nhãn nguồn dữ liệu mô phỏng ở nơi có số liệu.

## Khung ứng dụng (`AppShell`)

| Thành phần | Desktop (≥1024px) | Hẹp (<1024px) |
| --- | --- | --- |
| Điều hướng | Thanh header ngang sáng dính đầu trang (hướng B): wordmark, 4 mục đánh số 01–04, đồng hồ máy trang trí | Topbar gọn + thanh dưới 4 mục đánh số 01–04 |
| Tài khoản | Avatar ở cuối header | Avatar ở topbar |
| Nội dung | Cột nội dung trong `main` có `tabIndex=-1`, tự focus sau khi đổi trang | Cùng khung, chừa chỗ cho thanh dưới |

- **Bốn mục điều hướng:** Hôm nay (`/app`), Cảnh báo (`/app/alerts`), Sức khỏe (`/app/overview`), Người thân (`/app/subjects`). Trạng thái active do một nguồn duy nhất quyết định (`routeScope`): `/app/history` sáng mục **Sức khỏe**, `/app/devices` và `/app/subjects/:id/share` sáng mục **Người thân**. Không có mục thứ năm hoặc menu phụ.
- **Badge trên mục Cảnh báo** là **số cảnh báo đang mở của hồ sơ đang xem** (không phải số thông báo chưa đọc). Danh sách tải tối đa 20, còn trang sau thì hiện `20+`; trình đọc màn hình đọc câu “N cảnh báo đang mở”, con số chỉ là phần nhìn.
- **Admin không có hồ sơ:** nav chỉ còn một mục **Quản trị** để không dẫn vào các trang sức khỏe sẽ 404.
- **Dòng ngữ cảnh hồ sơ** đặt **trên H1**, một dòng compact, chỉ ở **5 loại trang**: Hôm nay (kể cả alias `/app/assistant`), danh sách Cảnh báo, Sức khỏe, Lịch sử đo, Thiết bị. Một hồ sơ → “Theo dõi: {tên}” kèm chip “Người thân” nếu là caregiver; nhiều hồ sơ → `select` cao ≥44px có nhãn “Người được theo dõi”. Chi tiết cảnh báo và Chia sẻ và liên hệ tự render dòng đó theo id trong URL/API (`pinned`); Người thân và Công việc dùng câu mô tả phạm vi danh sách (`collection`); hộp thông báo, Tài khoản, Quản trị, Studio và 404 trong khung không có dòng này (Studio chỉ có breadcrumb “Về Hôm nay › Studio › {tên view}”).
- **Menu tài khoản ở avatar:** tên + vai trò (không hiện email), mục **Tài khoản** → `/app/settings`, mục **Quản trị** chỉ với admin, công tắc chữ lớn `Aa`, và **Đăng xuất** có hỏi lại. **Không có link Studio trong menu.** Menu đóng bằng `Escape`, click ngoài hoặc mất focus; điều hướng bằng mũi tên/Home/End.
- **Banner trong khung:** “Có thông báo mới cho hồ sơ …” (`role=status`, có “Xem thông báo” mở đúng incident và “Đóng”), “Mất cập nhật trực tiếp — đang thử lại” khi SSE rớt, và banner thu hồi quyền (`role=alert`) kèm việc dọn dữ liệu hồ sơ khỏi màn hình.
- Có liên kết bỏ qua nội dung, focus-visible rõ, trạng thái không chỉ dựa vào màu, và tôn trọng `prefers-reduced-motion`.

## Sơ đồ route

| Route | Màn hình | Mục đích | Ngữ cảnh hồ sơ |
| --- | --- | --- | --- |
| `/` | Trang chủ công khai | Sản phẩm làm gì, đường vào đăng nhập/đăng ký | — |
| `/login`, `/register` | Đăng nhập / Đăng ký | Vào hệ thống, hiện lỗi theo trường | — |
| `/invite/:token` | Lời mời chia sẻ | Xem lời mời, đăng nhập/đăng ký nếu cần, chấp nhận quyền | Ghim theo token |
| `*` (ngoài `/app`) | 404 công khai | Báo đường dẫn sai và đường về | — |
| `/app`, `/app/assistant` | Hôm nay | Một câu trạng thái, hành động chính, ô hỏi trợ lý | Chọn từ danh sách |
| `/app/alerts` | Cảnh báo | Danh sách cảnh báo đang mở/đã đóng | Chọn từ danh sách |
| `/app/alerts?view=notifications` | Hộp thông báo | Thông báo trong ứng dụng của toàn tài khoản (cảnh báo, nhắc lại, nhắc chăm sóc, bản tin) | Không có |
| `/app/alerts?view=policy` | Nhắc lại cảnh báo | Chính sách leo thang cảnh báo `open` (chỉ chủ hồ sơ, xem trước trước khi lưu) | Chọn từ danh sách |
| `/app/alerts/:id` | Chi tiết cảnh báo | Xác nhận/đóng, gọi liên hệ khẩn cấp, chi tiết `deliveries` theo người nhận | Ghim theo id |
| `/app/care` | Nhắc chăm sóc | Nhắc hôm nay, tổng hợp tuân thủ 7/30 ngày, quy tắc nhắc chủ động (chủ hồ sơ); nhận `?subjectId=` | Chọn từ danh sách |
| `/app/overview` | Sức khỏe | Tổng hợp hôm nay, xu hướng 7/14/30 ngày | Chọn từ danh sách |
| `/app/history` | Lịch sử đo | Chuỗi đo theo khoảng, khoảng thiếu, CSV | Chọn từ danh sách |
| `/app/subjects` | Người thân | Danh sách hồ sơ có quyền, tạo/sửa, lưu trữ | Danh sách nhiều hồ sơ |
| `/app/subjects/:id/share` | Chia sẻ và liên hệ | Mời/thu hồi quyền, liên hệ khẩn cấp | Ghim theo id |
| `/app/devices` | Thiết bị | Kết nối, pin, gắn/gỡ thiết bị | Chọn từ danh sách |
| `/app/tasks` | Công việc bảo trì | Việc đang mở/đã đóng, tạo và đóng việc | Danh sách nhiều hồ sơ |
| `/app/settings` | Tài khoản | Tên hiển thị, mật khẩu, phiên đăng nhập và Thông báo trình duyệt (`#notifications`) | Không có |
| `/app/admin` | Quản trị | 5 mục: Tổng quan/Người dùng/Thiết bị/Chính sách/Nhật ký | Không có |
| `/app/studio`, `/app/studio/:id`, `/app/studio/:id/data` | Studio | Danh sách view, soạn → xem trước → công bố, dữ liệu đã công bố | Không có (chỉ breadcrumb) |
| `/app/*` | 404 trong khung | Báo route sai, giữ nav và menu tài khoản | Không có |

`/app/notifications` (đường dẫn cũ) chuyển tiếp sang `/app/alerts?view=notifications` để không mất khả năng đọc thông báo.

## Từng màn hình

### Công khai và vào hệ thống

- **Trang chủ `/`:** câu giá trị + đường vào chính (Tạo tài khoản/Đăng nhập, hoặc “Mở ứng dụng” khi đã có phiên) và dòng giới hạn bốn ý. Preview Connect đặt headline “Hiểu sức khỏe. Gần người thân.” cạnh ảnh chụp ứng dụng desktop và mobile; ba tab thủ công Theo dõi/Cảnh báo/Trợ lý AI, sơ đồ quyền chia sẻ và câu hỏi thường gặp có bố cục riêng. Không ghim cuộn; nội dung/tabs luôn sử dụng được nếu engine motion không tải. Giới hạn an toàn luôn hiện sau CTA, không phụ thuộc animation. Từ 23/12/2026 màu và chữ theo hướng B: Space Grotesk tự host cho tiêu đề và phần đọc, JetBrains Mono cho nhãn ngắn; sơ đồ luồng có “gói tin” cam chạy dọc dây tín hiệu 3 lượt rồi dừng. Tiêu đề không dùng mask cắt chữ.
- **Đăng nhập `/login`, đăng ký `/register`:** preview Connect dùng form một cột bên phải và sân khấu ảnh chụp sản phẩm/copy quyền chia sẻ bên trái trên desktop; màn nhỏ ưu tiên form. Hệ chữ và màu đồng bộ trang chủ; form có chuyển động vào trang ngắn. Giữ lỗi theo trường, focus thông báo lỗi và đường dẫn quay lại an toàn. Không có khối tự điền tài khoản demo.
- **Lời mời `/invite/:token`:** hiển thị người mời, hồ sơ và quyền sẽ nhận; token sai/thiếu/hết hạn có câu riêng (không gộp thành “lỗi kết nối”); khách được mời đăng nhập/đăng ký rồi quay lại chấp nhận.
- **404 công khai:** một H1 “Không tìm thấy trang”, gợi ý kiểm tra link lời mời và một đường về trang chủ.

### Hôm nay — `/app`

- H1 “Hôm nay”. Dải trạng thái (`aria-label="Trạng thái hôm nay"`) nêu **một** việc cần làm trước: cảnh báo đang mở (kèm “Xem cảnh báo”/Gọi liên hệ), thiết bị ngoại tuyến (kèm “Kiểm tra thiết bị”), hoặc tín hiệu an toàn khi mọi thứ bình thường. Có thể có một dòng phụ cho tín hiệu thứ hai (ví dụ thiết bị mất kết nối trong khi dải chính là cảnh báo).
- Khối **“Hỏi trợ lý AI”** với nhãn “Câu hỏi về {tên hồ sơ}”, composer + nút Gửi và 3 gợi ý (Nhịp tim tuần này / Cảnh báo đang mở / Pin thiết bị). Bấm gợi ý chỉ điền câu hỏi, không tự gửi. Hội thoại chỉ xuất hiện sau lượt hỏi đầu tiên.
- **Nháp hành động có kiểm soát (V11a / FR-21):** giữ bố cục v7 gọn nhẹ; chủ hồ sơ có hai nút mở form tạo **Nháp lịch nhắc** (hỗ trợ parser câu tiếng Việt đơn giản hoặc nhập biểu mẫu thủ công) và **Nháp việc bảo trì** (biểu mẫu có cấu trúc chọn thiết bị đang gắn), kèm nút gợi ý 1 chạm *“Tạo nháp lịch nhắc từ câu này”* khi gõ câu nhắc trong ô hỏi. Các nháp còn hạn tự khôi phục sau reload qua `GET /subjects/:id/assistant/drafts`; mỗi nháp hiển thị nhãn **Nháp chưa lưu**, giờ hết hạn và ba thao tác **Xác nhận lưu / Sửa nháp (`PATCH`) / Hủy nháp** — tuyệt đối không ghi dữ liệu nghiệp vụ trước khi người dùng xác nhận. Khối `<details>` **“Trợ lý có thể và không thể làm gì”** tải lười từ `GET /subjects/:id/assistant/capabilities` cho cả chủ hồ sơ lẫn người thân (không gọi endpoint ghi khi không phải chủ hồ sơ).
- Mỗi câu trả lời mang badge nguồn (**AI** hoặc **Tóm tắt theo mẫu** khi chưa cấu hình provider), nhãn “Dữ liệu mô phỏng” khi số liệu là tổng hợp, disclaimer, và danh sách nguồn số liệu kèm thời điểm.
- Thiếu quyền xem số đo → 403 hiển thị trạng thái quyền và khóa gửi; `RATE_LIMITED` có câu riêng; lỗi khác hiện thông điệp kèm nút thử lại của form. Đổi hồ sơ xóa hội thoại cũ và bỏ phản hồi về muộn.
- Cuối trang: link “Sức khỏe 7 ngày →” và dòng giới hạn “Dữ liệu mô phỏng · không thay thế cấp cứu.”

### Cảnh báo — `/app/alerts`, hộp thông báo và nhắc lại cảnh báo

- H1 “Cảnh báo” + câu giới hạn kênh chính trong ứng dụng (kèm đường sang cài đặt Web Push ở `/app/settings#notifications`). Hai tab dạng liên kết cho mọi vai trò (**Cảnh báo**, **Thông báo đã nhận** kèm số chưa đọc) và tab thứ ba **Nhắc lại cảnh báo** (`?view=policy`) chỉ hiện cho chủ hồ sơ (giữ bộ chọn hồ sơ trên H1).
- Tab cảnh báo lọc **Đang mở / Đã đóng**; mỗi hàng mở chi tiết. Ứng viên quá hạn hiện “Chưa xác định”, không tự chuyển thành an toàn.
- **Hộp thông báo `?view=notifications`:** phạm vi **toàn tài khoản**, gộp mọi hồ sơ người xem có quyền tương ứng. Phân biệt rõ nhãn **Nhắc lại cảnh báo** (`escalation`), **Nhắc vận động** (`care_rule`), **Bản tin cuối ngày** (`care_digest`) và cảnh báo ban đầu; mục chăm sóc/bản tin dẫn tới `/app/care?subjectId=...`, mục cảnh báo mở đúng `incidentId`. Thao tác duy nhất ở đây là **đánh dấu đã đọc** (tối ưu trước, hoàn lại nếu lỗi); **không** xác nhận/đóng cảnh báo.
- **Nhắc lại cảnh báo `?view=policy` (V10a):** cấu hình các mốc nhắc lại (tối đa 3 bậc tăng dần, chỉ áp dụng cho cảnh báo `open`, không áp dụng giờ yên tĩnh cho cảnh báo khẩn). Bắt buộc bấm **Xem trước chính sách** (`POST .../alert-policy/previews` với cấu hình nháp chưa lưu, không ghi DB) trước khi lưu khi bật chính sách; hiển thị danh sách người nhận hiện tại và cảnh báo khi không có người nhận.
- Thiếu `canReceiveAlerts` → câu nghiệp vụ thay cho danh sách, không gọi API cảnh báo.

### Chi tiết cảnh báo — `/app/alerts/:id`

- Trạng thái, loại sự kiện, mốc thời gian (giờ xảy ra và giờ nhận nếu khác nhau), người đã xác nhận và lịch sử thao tác.
- **Liên hệ khẩn cấp đứng trước thao tác đổi trạng thái** trong cây DOM để nút Gọi thấy được trong viewport đầu trên mobile; số có `tel:`.
- “Tôi đang hỗ trợ” (xác nhận) và “Đóng cảnh báo” (nhập lý do) gửi kèm `expectedVersion`; 409 hiện thông báo “Cảnh báo đã thay đổi ở nơi khác” và tải lại, không tự ghi đè.
- **Người nhận cảnh báo (`deliveries`, V10a):** mỗi người nhận hiển thị một dòng tóm tắt kênh/thời điểm gửi hoặc đọc gần nhất và khối `<details>` mở ra chi tiết từng lần gửi (ban đầu/nhắc lại bậc N, kênh `Trong ứng dụng` / `Web Push`, trạng thái gửi/thử lại/lỗi, thời điểm gửi/đọc).
- Ghi chú khi cảnh báo bắt đầu trước mốc chia sẻ quyền: không lộ lịch sử trước mốc.

### Sức khỏe — `/app/overview`

- H1 “Sức khỏe” kèm đường sang **Lịch sử đo**; thứ tự nội dung: cảnh báo đang mở (vùng độc lập, không chờ số liệu) → tổng hợp hôm nay (nhịp tim, bước chân, độ phủ) → xu hướng 7/14/30 ngày → kết nối thiết bị.
- Nhãn “Nguồn: dữ liệu mô phỏng” đặt cạnh khối số liệu; ngày thiếu hiển thị “—” thay vì cột 0. Phân biệt `offline` (theo `lastSeenAt`) và “chưa cập nhật gần đây” (theo `lastMeasuredAt`), không gọi trạng thái thứ hai là ngoại tuyến.
- Thiếu quyền số đo: “Chủ hồ sơ không chia sẻ số đo” và vẫn hiện cảnh báo nếu có `canReceiveAlerts`.

### Lịch sử đo — `/app/history`

- H1 “Lịch sử đo”, khoảng 24 giờ/7 ngày/30 ngày (bị cắt theo cửa sổ chia sẻ). Biểu đồ cuộn ngang có nhãn ngày khi khoảng xem dài hơn 12 giờ và chú giải khoảng thiếu bằng chữ.
- Bảng trên máy tính, thẻ trên điện thoại; “Hiện thêm” 50 dòng mỗi bước, dừng ở trần 400 dòng và chỉ dẫn CSV cho phần còn lại; không có nút “hiện tất cả” gây treo main thread.
- Dòng “Dữ liệu hiển thị là dữ liệu mô phỏng.” Nút CSV chỉ có khi có `canViewMeasurements`; thiếu quyền thì trang không gọi API số đo.

### Phiếu đi khám — `/app/history/report`

- Vào từ nút **Phiếu đi khám** ở header Lịch sử, giữ nguyên khoảng `from`/`to` đang xem. Phiếu 1 trang A4: hồ sơ, kỳ báo cáo, số mẫu, độ phủ, nhịp tim TB/thấp/cao, tổng bước, khoảng thiếu, số lần ngã/SOS và 3–5 **điểm chú ý** kèm ngày.
- Chỉ nêu số liệu, có câu “không phải kết luận y khoa”; dữ liệu tổng hợp mang nhãn **Dữ liệu mô phỏng**. Nút **In / Lưu PDF** dùng hộp thoại in của trình duyệt; khi in ẩn rail/topbar/nút, nền trắng, không cắt nội dung.
- Quyền và cửa sổ chia sẻ do server chốt (`canViewMeasurements`, `sharedFrom`/`historyDays`); thiếu quyền hiện thông báo nghiệp vụ và không gọi dữ liệu.

### Người thân — `/app/subjects`

- H1 “Người thân”. Danh sách hồ sơ người xem có quyền, ghi rõ vai trò (Chủ hồ sơ/Người thân xem hộ) và quyền bằng chữ (“xem số đo N ngày”, “nhận cảnh báo”, …).
- Mỗi hàng có đường sang **Xem sức khỏe**, **Thiết bị**, và **Chia sẻ và liên hệ** (chỉ chủ hồ sơ). Trang cũng là nơi tạo/sửa hồ sơ và có link sang **Công việc**.
- **Vùng nguy hiểm:** “Lưu trữ hồ sơ” và “Yêu cầu xóa dữ liệu”, cả hai yêu cầu nhập lại tên hồ sơ. Lưu trữ nói rõ thu hồi chia sẻ nhưng **không xóa** số đo/cảnh báo; yêu cầu xóa trả trạng thái “đã ghi nhận”, không hứa xóa ngay.

### Nhắc chăm sóc — `/app/care`

- Vào từ link **Nhắc chăm sóc** ở header Người thân, từ thẻ **Nhắc hôm nay** trên Hôm nay (tối đa 3 việc chưa đánh dấu, có nút Đã thực hiện tại chỗ), hoặc deep link `/app/care?subjectId=...` từ hộp thông báo chăm sóc/bản tin. Không thêm mục vào nav chính.
- Chủ hồ sơ tạo/sửa/lưu trữ lịch: loại (Thuốc/Sinh hoạt/Đo chỉ số/Khác), tiêu đề, ghi chú, 1–6 giờ, thứ trong tuần, khoảng ngày, bật/tắt; xác nhận lưu trữ nêu rõ vẫn giữ lịch sử đã ghi nhận (lưu trữ mềm). Người thân có `canViewMeasurements` xem tổng hợp tuân thủ 7/30 ngày và đánh dấu **Đã thực hiện/Bỏ qua/Hoàn tác**, không sửa lịch.
- **Nhắc chủ động (V9.2, chỉ chủ hồ sơ):** hai thẻ **Nhắc vận động nhẹ** và **Bản tin cuối ngày** hỗ trợ bấm **Xem trước 7 ngày** trực tiếp trên cấu hình nháp đang chỉnh mà chưa cần lưu vào hệ thống (`POST .../care-rules/:kind/previews`), gắn nhãn *“Bản xem trước chưa lưu”* và luôn giữ nhắc nhẹ tách biệt với cảnh báo khẩn.
- Thẻ nhắc trên Hôm nay và trang Nhắc chăm sóc đều ghi “Chỉ là nhắc việc bạn tự đặt, không thay tư vấn y tế.”; không có gợi ý liều hay nội dung chẩn đoán. Đây là phần web của FR-15; thiết bị chưa rung/kêu và chưa gửi xác nhận ngược.

### Chia sẻ và liên hệ — `/app/subjects/:id/share`

- Chỉ chủ hồ sơ mở được; trang xác minh quyền **trước** khi gọi API lời mời/liên kết chia sẻ.
- Mời người thân bằng email với các quyền độc lập (xem số đo + số ngày lịch sử, nhận cảnh báo, xác nhận, đóng, xem AI) và hạn lời mời. `acceptUrl`/token chỉ hiện **một lần** ngay sau khi tạo, có nút ẩn và cảnh báo không xem lại được.
- Danh sách người nhận ghi rõ quyền bằng chữ; thu hồi có xác nhận đúng người và cảnh báo bản CSV đã tải không thu hồi được.
- **Liên hệ khẩn cấp:** tối đa 5, chọn một liên hệ chính; chủ hồ sơ thêm/sửa/xóa, caregiver có quyền nhận cảnh báo chỉ đọc.

### Thiết bị — `/app/devices`

- H1 “Thiết bị”. Trạng thái kết nối, lần nhận dữ liệu cuối, pin (khi có) và hồ sơ đang gắn; nhịp tim chỉ hiện khi có quyền xem số đo.
- Chủ hồ sơ gắn thiết bị bằng mã dùng một lần và gỡ thiết bị (có xác nhận). Gắn thành công chỉ báo “Đã gắn thiết bị”, **không** hứa thiết bị đã trực tuyến.
- Link sang **Công việc** để tạo/đóng việc bảo trì cho thiết bị đang gắn.

### Công việc bảo trì — `/app/tasks`

- H1 “Công việc bảo trì”, phạm vi **toàn tài khoản** theo quyền hồ sơ (không phải chỉ hồ sơ đang chọn). Lọc Đang mở/Đã đóng.
- Chủ hồ sơ tạo việc cho thiết bị **đang gắn** (loại, ưu tiên, hạn xử lý, ghi chú); caregiver không thấy nút tạo, chỉ xem và đóng nếu có quyền. Đóng việc bắt buộc nhập lý do.

### Tài khoản — `/app/settings`

- H1 “Tài khoản”, bốn khối: **Tên của bạn**, **Mật khẩu**, **Phiên đăng nhập**, và **Thông báo trình duyệt** (`#notifications`, V10b). Tài khoản đăng nhập và người được theo dõi là hai thực thể khác nhau nên trang này không có dòng ngữ cảnh hồ sơ và không hiện dữ liệu sức khỏe.
- Phiên hiện tại có nhãn “Thiết bị này”; phiên khác thu hồi được (có xác nhận). Đổi mật khẩu giữ phiên hiện tại và thu hồi phiên khác.
- **Thông báo trình duyệt (`#notifications`, V10b):** luôn nhấn mạnh kênh trong ứng dụng (In-app) luôn bật và là kênh chính. Hiển thị trung thực các trạng thái máy chủ chưa bật cờ `WEB_PUSH_ENABLED`, trình duyệt không hỗ trợ, quyền thông báo bị từ chối, hoặc sẵn sàng đăng ký. Tách hai công tắc độc lập: **Cảnh báo khẩn và nhắc lại** (`webPush`) và **Nhắc vận động và bản tin cuối ngày** (`webPushCare`, mặc định tắt, nội dung thông báo trên trình duyệt chỉ là câu ngắn trung tính để không lộ số đo trên màn hình khóa). Cho phép đăng ký/hủy đăng ký trình duyệt hiện tại qua `frontend/public/sw.js` và xem/xóa danh sách thiết bị đã đăng ký (`endpointHost`). Khi người dùng đăng xuất, ứng dụng tự dọn best-effort subscription của trình duyệt hiện tại trước `POST /auth/logout` để tránh rò cảnh báo hoặc xung đột 409 trên máy dùng chung.

### Quản trị — `/app/admin`

- H1 “Quản trị”, **5 mục**: Tổng quan, Người dùng, Thiết bị, Chính sách, Nhật ký. Chỉ tài khoản admin mở được; không có ngữ cảnh hồ sơ và không mặc định hiện dữ liệu sức khỏe.
- **Tổng quan:** KPI số tài khoản, hồ sơ, thiết bị, cảnh báo đang mở, công việc đang mở, thông báo, cùng đường sang Công việc.
- **Người dùng:** tìm theo email hoặc tên hiển thị, tạm khóa hoặc kích hoạt lại tài khoản (khóa sẽ thu hồi phiên và đóng stream).
- **Thiết bị:** danh sách metadata, trạng thái kết nối, hồ sơ đang gắn; “Tạo mã gắn thiết bị” bị khóa khi thiết bị đang gắn hồ sơ; “Đổi khóa thiết bị” có xác nhận và nói rõ không hoàn tác. Mã/khóa chỉ hiện **một lần**, có cảnh báo không chia sẻ qua email/ảnh chụp và nút “Tôi đã lưu, ẩn đi”. **Chưa có form tạo thiết bị mới** — việc tạo vẫn qua API admin.
- **Chính sách:** xem policy `device_runtime`, soạn giá trị, **kiểm tra** rồi **phát hành** theo `baseRevision + digest`; lỗi/khác bản trên máy chủ hiện trong viewport.
- **Nhật ký:** bảng audit có lọc, panel chi tiết ngoài vùng cuộn và dạng thẻ trên mobile.

### Studio — `/app/studio`

- **Đi vào bằng đường dẫn trực tiếp** (không có mục trong menu người dùng); breadcrumb “Về Hôm nay” và “Studio”.
- `/app/studio`: danh sách view theo phạm vi cá nhân/hồ sơ/toàn hệ thống, tạo view mới (key, tên, phạm vi).
- `/app/studio/:id`: ba bước **1. Cấu hình → 2. Xem trước → 3. Công bố**, kèm lịch sử công bố và rollback. Nút công bố chỉ bật sau khi xem trước thành công và draft không đổi so với bản đã xem; rollback tạo bản công bố **mới** chứa config cũ, không sửa lịch sử.
- `/app/studio/:id/data`: dữ liệu của bản đã công bố, tôn trọng mốc chia sẻ/quyền cảnh báo; nhãn “Dữ liệu mô phỏng” khi nguồn là tổng hợp.

### 404 trong khung — `/app/*`

- `EmptyState` “Không tìm thấy trang” với đường về tổng quan; nav, menu tài khoản và banner vẫn hoạt động vì nằm trong shell.

## Dữ liệu mô phỏng hiển thị ở đâu

Dữ liệu telemetry trong demo là tổng hợp (`source=simulator`, `is_synthetic=true`), không phải đo từ người thật. Nhãn xuất hiện ở: dòng giới hạn trên trang chủ, Hôm nay, đăng nhập/đăng ký/lời mời và 404 công khai; chip “Nguồn: dữ liệu mô phỏng” ở Sức khỏe; dòng “Dữ liệu hiển thị là dữ liệu mô phỏng.” ở Lịch sử đo; nhãn trong câu trả lời trợ lý và trong Studio. Không dùng tên hoặc ảnh bệnh nhân thật trong demo.

## Luồng chính

**Thiết lập:** tạo tài khoản → tạo hồ sơ → gắn thiết bị bằng mã dùng một lần → nhận dữ liệu thử → mời người thân → người thân chấp nhận quyền. Người thân không mặc định truy cập dữ liệu trước ngày chia sẻ.

**Cảnh báo:** thiết bị báo nghi ngã và cho hủy → confirmed → cảnh báo hiện trên Hôm nay/Sức khỏe và trong hộp thông báo → người có quyền chọn “Tôi đang hỗ trợ” → gọi liên hệ khẩn cấp → đóng cảnh báo kèm lý do. Nếu người khác đã xác nhận, UI vẫn cho phối hợp nhưng hiển thị rõ người nhận đầu và lịch sử; API xử lý cạnh tranh trạng thái (409).

**Thu hồi chia sẻ:** chủ hồ sơ thu hồi → người thân mất quyền đọc API/AI/export và stream đang mở → thông báo chưa gửi bị hủy → giao diện xóa dữ liệu nhạy cảm khỏi bộ nhớ hiển thị và điều hướng an toàn. Không chỉ ẩn một nút menu.

**Gỡ thiết bị:** chủ hồ sơ gỡ → assignment đóng tại thời điểm gỡ, dữ liệu cũ vẫn thuộc hồ sơ cũ; mẫu sau đó không gán sang chủ mới.

## Trạng thái phải thiết kế

| Trạng thái | Cách thể hiện |
| --- | --- |
| Chưa từng có dữ liệu | “Chưa nhận dữ liệu từ thiết bị”, gợi ý kiểm kết nối |
| Tín hiệu kém/không đeo | Không hiển thị BPM không hợp lệ; nêu chất lượng và thời điểm đo cuối hợp lệ |
| Mất mạng/offline | Nhãn offline và “lần nhận cuối”; không hiển thị màu bình thường dựa trên số cũ |
| Pin chưa biết | “Chưa có thông tin pin”, không mặc định đầy |
| Nhận cảnh báo trễ | Hiển thị giờ xảy ra nếu biết và giờ nhận; nêu chưa rõ tình trạng hiện tại |
| Candidate thiếu kết quả | “Chưa xác định” trong tab Đã đóng; giữ trong lịch sử kỹ thuật, không tự chuyển thành an toàn |
| Cảnh báo bắt đầu trước mốc chia sẻ | Hiển thị trạng thái an toàn hiện tại kèm ghi chú “Bắt đầu trước khi bạn được chia sẻ quyền”; không lộ lịch sử trước mốc |
| Kênh thông báo lỗi | Hộp cảnh báo vẫn lưu; badge cảnh báo đang mở và banner thông báo mới là tín hiệu trong ứng dụng; chi tiết cảnh báo `/app/alerts/:id` hiển thị trạng thái gửi/đang thử/lỗi theo từng kênh (`Trong ứng dụng`, `Web Push`) trong danh sách `deliveries` |
| Không được chia sẻ số đo | Sức khỏe/Lịch sử hiện “Chủ hồ sơ không chia sẻ số đo”; cảnh báo vẫn hiển thị nếu có `canReceiveAlerts`; không hiện số 0 giả |
| AI lỗi hoặc bị tắt | Chỉ số và cảnh báo vẫn dùng được; cung cấp tóm tắt theo mẫu nếu đủ dữ liệu |

## Dễ sử dụng và quyền riêng tư

Nút hủy/SOS trên thiết bị cần thao tác dễ phân biệt. Giao diện dùng chữ rõ, nhãn có nghĩa, không dùng màu là tín hiệu duy nhất, điều hướng bàn phím và bố cục thích ứng. Cần thử nhiệm vụ thực tế để kết luận phù hợp với người cao tuổi; không coi thiết kế đẹp là bằng chứng sử dụng tốt.

Thông báo ở màn hình khóa chỉ chứa nội dung tối thiểu theo lựa chọn chia sẻ, không đưa toàn bộ chỉ số sức khỏe. Với Web Push (V10b), quyền chỉ được xin khi người dùng chủ động bật/đăng ký tại `/app/settings#notifications`, tách công tắc khẩn (`webPush`) và chăm sóc (`webPushCare`, mặc định tắt, nội dung trung tính). Đã kiểm đăng ký Service Worker `/sw.js` và `showNotification` trên Chromium cục bộ; chưa kiểm đẩy thật qua FCM/APNs trên HTTPS production hay khi đóng trình duyệt trên mọi nền tảng.

## Hệ thiết kế hiện hành: hướng B “Thiết bị”, ngày 23/12/2026

**Nguồn và trạng thái:** ngày 22/12/2026 người dùng yêu cầu thiết kế lại toàn bộ web app cho chuyên nghiệp và đẹp hơn, có chuyển động, và chọn phạm vi “mới toàn bộ phần nhìn”: làm mới màu, chữ, bố cục từng trang và chuyển động; giữ route, 4 mục điều hướng, luồng nghiệp vụ và quy tắc an toàn để test hành vi dùng lại được. Trong ba hướng phác thảo — A “Mạch sáng”, B “Thiết bị”, C “Ánh ngày” — người dùng chọn B. Bản xem trước được áp lên app thật trong một worktree riêng với seed tổng hợp để xem trên trình duyệt. Ngày 23/12/2026 người dùng yêu cầu đưa giao diện này lên và hợp nhất vào nhánh chính; đây là quyết định chấp nhận hướng giao diện. Chưa thử khả dụng với người cao tuổi/người chăm sóc thật; thiết kế đẹp không phải bằng chứng dùng tốt.

**Ngôn ngữ thị giác:** web được trình bày như một thiết bị đo. Nền là panel nhôm ấm `#e6e4de` có lưới chấm 14px; nội dung nằm trong mô-đun sáng `#f3f1ec` bo 16px; chữ và phím chính màu mực `#151513`; đồng hồ và dao động ký dùng màn tối `#121311`. Cam tín hiệu `#ff4f12` là màu nhận diện nhưng chỉ dùng cho đồ họa (kim, sóng, LED, mục đang chọn); chữ cam trên nền sáng dùng `#a93509`. Mỗi trạng thái có cặp màu chữ và LED: khẩn màu đỏ (`#b0142b`/`#d11f35`), chú ý màu hổ phách (`#7a5100`/`#d99100`), xanh lá (`#126a39`/`#1f9d55`) chỉ cho kết nối/thao tác đã xác nhận, và **“Đã xác nhận” của cảnh báo màu xanh mòng két** (`#0b625b`/`#0f9488`, tone `info` của `StatusPill`). Trước đây nhãn này dùng tone `teal` ở danh sách/chi tiết cảnh báo nhưng `warning` ở Sức khỏe; nay cả ba nơi cùng một tone. Nhãn trạng thái luôn có chữ, màu chỉ hỗ trợ. LED của nhãn khẩn nhấp nháy 4 lần rồi dừng; khi bật giảm chuyển động, quy tắc chung trong `tokens.css` tắt mọi animation.

**Chữ:** Space Grotesk Variable (300–700) cho nội dung, tiêu đề và nút; JetBrains Mono Variable cho số đo, giờ và nhãn ngắn viết hoa (từ 12px). Font tự host dạng woff2 với ba subset vietnamese, latin-ext, latin từ `@fontsource-variable/space-grotesk` 5.3.1 và `@fontsource-variable/jetbrains-mono` 5.3.1 (OFL-1.1), không dùng CDN. Manifest web bỏ `@fontsource/be-vietnam-pro` và `@fontsource/newsreader`. Cỡ chữ theo rem nên chế độ chữ lớn vẫn hoạt động như trước.

**Thay đổi theo màn:**

- **Khung ứng dụng:** trên desktop, rail dọc màu mực của v7 thành thanh header ngang sáng dính đầu trang, chứa wordmark, 4 mục điều hướng, đồng hồ máy và menu tài khoản. Đồng hồ (giờ và múi GMT của trình duyệt) là phần trang trí `aria-hidden`; giờ của dữ liệu vẫn nằm trong nội dung từng trang. Số 01–04 trước mỗi mục do CSS counter tạo, có alt rỗng nên trình đọc màn hình không đọc; icon cũ vẫn trong DOM nhưng bị ẩn. Vòng focus đổi sang màu mực vì nền header đã sáng.
- **Hôm nay `/app`:** thêm panel đo `TodayInstrument` gồm mặt số nhịp tim mới nhất (thang 40–160), chất lượng mẫu, pin chia đoạn và trạng thái kết nối. Panel chỉ hiện khi người xem có quyền xem số đo và dữ liệu không bị ẩn; trường hợp thiếu quyền hoặc lỗi vẫn do dải trạng thái nói, không lặp lại. Dải trạng thái khẩn có sọc cảnh báo.
- **Sức khỏe `/app/overview`:** thêm màn dao động ký 24 giờ `HeartScope`. Màn này chỉ vẽ mẫu nhịp tim hợp lệ có mốc đo và không nội suy qua khoảng thiếu: hai mẫu cách nhau quá 3 chu kỳ gửi thì ngắt đường; khoảng thiếu do server báo được gạch chéo, có chú giải bằng chữ. Dữ liệu lấy từ API số đo hiện có, đọc theo cursor tối đa 3 trang × 1000 mẫu (đủ cho chu kỳ gửi từ 30 giây). Màn chỉ hiện khi được xem số đo và độc lập với vùng cảnh báo; bản thay thế đầy đủ vẫn là bảng ở Lịch sử đo. Tóm tắt ngày thêm thanh pin chia đoạn.
- **Lịch sử đo:** khoảng thiếu dữ liệu trên biểu đồ đổi từ nền vàng nhạt sang gạch chéo, chú giải đổi thành “ô gạch chéo”; mỗi biểu đồ có id pattern riêng.
- **Trang chủ, đăng nhập, đăng ký:** giữ bố cục, nội dung và motion của Connect; đổi màu, chữ và khung ảnh. Sơ đồ luồng trên trang chủ có “gói tin” cam chạy dọc dây tín hiệu 3 lượt rồi dừng, dưới 5 giây (WCAG 2.2.2), chỉ khi sơ đồ vào khung nhìn; mobile không tải GSAP, giảm chuyển động thì tắt như trước. Ảnh chụp ứng dụng trong `frontend/public/images/home/` được chụp lại từ giao diện B với seed tổng hợp. Ba trang công khai vẫn có sáng/tối theo `heart-iot:public-theme`; ứng dụng sau đăng nhập chỉ có giao diện sáng như v7.
- **Bộ “đồng hồ máy” dùng chung** `components/Instrument.tsx`: mặt số có kim, chữ số kiểu bộ đếm, thanh pin chia đoạn. Phần nhìn `aria-hidden`, trang gọi đưa câu đầy đủ cho trình đọc màn hình; chuyển động đếm số chỉ chạy khi trình duyệt báo `prefers-reduced-motion: no-preference`, còn lại hiện giá trị cuối ngay.

**Tương phản, tính lại ngày 23/12/2026 bằng công thức relative luminance của WCAG 2.x:**

| Cặp màu | Tỉ lệ |
| --- | --- |
| Chữ chính `#151513` trên panel / mô-đun | 14,38:1 / 16,20:1 |
| Chữ phụ `#4f4d47` / nhãn mono `#615d55` / chữ disabled `#67635b` trên panel | 6,65:1 / 5,15:1 / 4,70:1 |
| Chữ đỏ / hổ phách / xanh lá / xanh mòng két trên panel | 5,54:1 / 5,50:1 / 5,25:1 / 5,67:1 |
| Chữ trắng trên nút khẩn `#d11f35` | 5,31:1 |
| Chữ sáng `#edebe5` / `#b5b0a6` trên màn tối | 15,63:1 / 8,63:1 |
| Viền control `#7d776c` trên trắng / mô-đun / panel | 4,44:1 / 3,94:1 / 3,49:1 |
| Cam `#ff4f12` trên panel / trắng / màn tối / nền mực | 2,59:1 / 3,29:1 / 5,66:1 / 5,55:1 |

Cam tín hiệu không đạt 3:1 trên panel nên không mang thông tin một mình. Trên nền sáng, cam chỉ làm gạch chân link (chữ vẫn màu mực), viền nhấn hoặc con trỏ trang trí; chữ và biểu tượng cam chỉ đặt trên nền mực hoặc màn tối.

| Đường ảnh hưởng | Thay đổi và bất biến | Bằng chứng tương ứng |
| --- | --- | --- |
| `tokens.css`, `fonts.css`, `base.css`, `primitives.css`, `index.html`, manifest web | Bảng màu, chữ, bán kính, nút/field/pill, boot screen và `theme-color` mới; giữ tên biến v7 để CSS nghiệp vụ nhận bảng màu mới | Typecheck, unit, build, `dist` chỉ còn font mới |
| `AppShell.tsx`, `shell.css`, `layout.css`, `app-simple.css` | Header sáng và đồng hồ máy; bỏ rule cũ không còn dùng của màn Hôm nay trong `app-simple.css`; giữ nav 4 mục, badge cảnh báo đang mở, menu tài khoản, liên kết bỏ qua | `AppShell.test.tsx` (focus ring mực, mọi `:hover` của primitive nằm trong `@media (hover: hover)`) |
| `AssistantPage.tsx`, `TodayInstrument.tsx`, `assistant.css` | Panel đo trên Hôm nay theo quyền xem số đo; không phụ thuộc lời trả lời AI | `AssistantPage.test.tsx`, ảnh `today-*` |
| `DashboardPage.tsx`, `HeartScope.tsx`, `health.css` | Màn 24 giờ và thanh pin; chỉ đọc API số đo có sẵn | `DashboardPage.test.tsx`, ảnh `overview-*` |
| `MeasurementChart.tsx` | Gạch chéo cho khoảng thiếu | `MeasurementChart.test.tsx`, `HistoryPage.test.tsx`, ảnh `history-1280` |
| `AlertsPage.tsx`, `AlertDetailPage.tsx`, `alerts.css` | Tone “Đã xác nhận” thống nhất; chữ trạng thái giữ nguyên | `AlertsPage.test.tsx`, `AlertDetailPage.test.tsx`, ảnh `alerts-*`, `alert-detail-1280` |
| CSS các feature còn lại, `HomeMotion.tsx`, `home.css`, `public-identity.css`, `auth-editorial.css`, ảnh `images/home/` | Chỉ đổi phần nhìn và thêm motion gói tin; DOM, text, quyền không đổi | Unit trang chủ/auth, ảnh `home-*`, `login-light-1440` |
| API, DB, contract, cảnh báo, AI, export | Không đổi | Diff không chạm `backend/`, `packages/` |

**Kiểm chứng ngày 23/12/2026** (worktree của bản xem trước, chạy tuần tự): `pnpm install --frozen-lockfile --offline` xác nhận lockfile khớp manifest; `pnpm build:contracts` đạt; web typecheck đạt; web unit (`vitest run --no-file-parallelism --maxWorkers=1`) **47 file / 403 test** đạt; web build (`tsc` + `vite build`) đạt và `dist/assets` chỉ chứa woff2 của Space Grotesk và JetBrains Mono. `node e2e/instrument-b-visual.mjs` trên Chromium (Vite dev 5173, API 3000, seed tổng hợp) chụp **12 màn**: trang chủ sáng/tối 1440, trang chủ 390, đăng nhập 1440; Hôm nay, Sức khỏe, Cảnh báo ở 1280 và 390; chi tiết cảnh báo, Lịch sử đo ở 1280. Kết quả: mỗi màn đúng một H1, 0 tràn ngang, đủ hai font, 0 request tới font cũ; 4 lỗi console đều là `/me` trả 401 ở phiên khách trên trang công khai, đúng trạng thái. Đã xem ảnh thực tế. Kết quả và ảnh ở [checks.json](../reports/qa/evidence/instrument-b/checks.json), [Hôm nay](../reports/qa/evidence/instrument-b/today-1280.png), [Sức khỏe](../reports/qa/evidence/instrument-b/overview-1280.png), [chi tiết cảnh báo](../reports/qa/evidence/instrument-b/alert-detail-1280.png), [trang chủ](../reports/qa/evidence/instrument-b/home-light-1440.png), [Hôm nay mobile](../reports/qa/evidence/instrument-b/today-390.png). E2E ba trình duyệt chạy trên CI của PR #3: **90/90** đạt (run 51196493812). Lượt CI đó cũng lộ hai test backend phụ thuộc ngày chạy, không liên quan giao diện; đã sửa và ghi ở [chương 8](08-kiem-thu-va-danh-gia.md). Sau sửa, run 51200490173 pass cả ba job, E2E **90/90**.

**Giới hạn:** chưa đo Lighthouse cho hướng B; các số Lighthouse ở mục Connect thuộc bản trước. Chưa kiểm với người cao tuổi/người chăm sóc thật, chưa kiểm trên thiết bị thật ngoài trình duyệt desktop. Ảnh chụp chỉ chứng minh bố cục local tại thời điểm chụp với dữ liệu tổng hợp; thiết bị trong ảnh ngoại tuyến vì simulator không chạy.

## Bản xem trước trước đó: Connect, ngày 27/11/2026

Bố cục, nội dung và motion của ba trang công khai vẫn theo phương án này; nền `#fafbfc`, coral, Be Vietnam Pro và radius mô tả trong mục này đã được thay bằng hướng B từ 23/12/2026.

**Nguồn và trạng thái:** người dùng yêu cầu thiết kế lại hoàn toàn sau khi không chấp nhận hướng ảnh gia đình/serif. Phạm vi đã chốt là `/`, `/login`, `/register`. Connect là tên phương án thiết kế nội bộ, không đổi wordmark “Theo dõi sức khỏe”. Người dùng đã phản hồi “ổn rồi đó” và yêu cầu ẩn thanh cuộn dọc ở mép trang. Hướng giao diện được chấp nhận; chưa phát hành chính thức.

**Khảo sát và quyết định:** phương án trước dùng headline Newsreader, ảnh gia đình và nhiều đoạn giới thiệu. Phương án mới bỏ ảnh gia đình/serif khỏi ba trang, đưa giao diện sản phẩm thật làm hình ảnh chính. Nền `#fafbfc`, chữ `#20252c`, coral `#c74436`; chế độ tối dùng graphite với coral sáng. Hệ chữ thống nhất Be Vietnam Pro; radius theo vai trò: surface 24px, screen 16px, control 10px. Áp dụng `design-taste-frontend` và `redesign-existing-projects` với **DESIGN_VARIANCE 7 / MOTION_INTENSITY 6 / VISUAL_DENSITY 3**: khác biệt ở phối cảnh ảnh và cách tổ chức tính năng, vẫn giữ nội dung sức khỏe dễ đọc. Dùng CSS native cùng Button/Field hiện có, không thêm dependency.

**Bố cục và tương tác:** hero chia copy/hình ảnh, hai CTA tài khoản cho khách hoặc một “Mở ứng dụng” khi có phiên. Khối khám phá dùng tab ở trái và ảnh chụp/thông tin ở phải; mobile chuyển tab thành hàng ngang. Mục kết nối có sơ đồ ba nút và giải thích hai quyền độc lập. FAQ mở/đóng trực tiếp. Auth desktop đặt hình ảnh bên trái, form một cột bên phải; màn dưới 900px bỏ phần phụ. Ảnh lấy từ seed tổng hợp, caption ghi rõ mô phỏng, không phải số liệu trực tiếp hoặc kết quả đo kiểm thiết bị.

**Ẩn thanh cuộn theo phản hồi:** `public-identity.css` dùng `html:has(> body > #root > .public-identity)` với [scrollbar-width](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scrollbar-width) và fallback `::-webkit-scrollbar` để ẩn thanh cuộn viewport chỉ trên ba trang công khai. Giữ cuộn gốc, không dùng `overflow: hidden` hoặc đổi thanh cuộn của vùng con. Kiểm bổ sung sau sửa: type-check, production build và **12 điều kiện trình duyệt** đạt trên Chromium/Firefox/WebKit chạy tuần tự: ba trang vẫn cuộn bằng PageDown và wheel, không có gutter hoặc tràn ngang; trang 404 không khớp selector và giữ giá trị mặc định của trình duyệt. Firefox headless mặc định có `scrollbar-width: none` ngay cả ở trang trắng; report ghi baseline này, không coi đó là bằng chứng ẩn thanh cuộn trực quan. Xem [kết quả](../reports/qa/evidence/public-connect/scrollbar-checks.json) và [ảnh trang chủ](../reports/qa/evidence/public-connect/home-scrollbar-hidden.png). Không chạy lại unit/E2E toàn bộ hoặc Lighthouse cho chỉnh sửa CSS này.

**Motion và căn cứ kỹ thuật:** React 19.3.1, Vite 8.3.8, TypeScript 5.9.3, GSAP 3.15.1, `@gsap/react` 2.1.2, Playwright 1.65.1, `@fontsource/be-vietnam-pro` 5.3.0 theo manifest. Đối chiếu [GSAP React/useGSAP](https://gsap.com/resources/React/), [ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/) và [MDN transform](https://developer.mozilla.org/en-US/docs/Web/CSS/transform). Ảnh desktop/mobile dịch chuyển khác nhau theo cuộn để làm rõ hai kích thước giao diện; heading và sơ đồ xuất hiện theo thứ tự đọc. Chỉ dùng transform/opacity, cleanup qua `useGSAP`/`matchMedia`. Mobile không tải engine GSAP; reduced motion tắt hiệu ứng. Không ẩn cả section hoặc CTA để chờ engine tải. Tabs thủ công, không tự chạy, hỗ trợ trái/phải/Home/End.

| Đường ảnh hưởng | Thay đổi và bất biến | Bằng chứng tương ứng |
| --- | --- | --- |
| `LandingPage.tsx`, `home.css` | Hero, điều hướng trong trang, khối tính năng/quyền/FAQ mới; giữ URL, trạng thái phiên, một CTA mỗi ý định, đủ bốn ý giới hạn an toàn | Unit trang chủ, smoke E2E và ảnh sáu điều kiện |
| `PublicProductVisual.tsx`, `public-identity.css`, `index.html` | Cùng sân khấu ảnh chụp, token sáng/tối, responsive srcSet và preload ảnh hero | Ảnh desktop/mobile, build và Lighthouse |
| `AuthLayout.tsx`, `auth-editorial.css` | Khung đăng nhập/đăng ký mới; giữ Field/Button, thứ tự field, validation/focus và `next` nội bộ | Unit auth, smoke E2E và 12 điều kiện visual |
| `HomeExperience.tsx`, `HomeMotion.tsx` | Tabs và chuyển động desktop; giữ nội dung khi motion không chạy, cleanup khi unmount/đổi media | E2E motion, bàn phím và reduced motion |
| API, DB, cảnh báo, AI, export, `/invite`, `/app` | Không đổi contract hoặc quy tắc nghiệp vụ; CSS mới opt-in tại root ba trang công khai | Rà phạm vi import/selector; không ghi nhận đã chạy lại test backend |

**Kiểm chứng ngày 27/11/2026:** type-check và Vite production build đạt; **22/22 unit** của LandingPage/LoginPage/RegisterPage và **60/60 E2E** (`smoke.spec.ts` + `home-motion.spec.ts`, Chromium/Firefox/WebKit, một worker) đạt. Chạy unit và E2E tuần tự. Visual trang chủ đạt **6 điều kiện**, auth đạt **12 điều kiện**, gồm desktop 1440×900, mobile 390×844, trang chủ 320×640 chữ lớn, auth 360×740 chữ lớn, sáng/tối và reduced motion. Kiểm một H1, không tràn ngang, CTA/lưu ý an toàn hoặc nút gửi trong màn đầu, ảnh giải mã được, tab bàn phím, FAQ, validation/focus, theme và giữ `next`. Đã xem ảnh thực tế sau entrance; sửa khoảng trắng giữa các dòng tiêu đề để tên đọc bằng công nghệ hỗ trợ không dính từ. Khối minh họa auth giữ tĩnh, form có entrance riêng. Dev server từng giữ CSS cũ sau cập nhật, đã khởi động lại rồi chụp lại cả hai bộ visual từ nguồn cuối. API được khởi động bằng lệnh dev hiện có; health trả 200 và `/me` qua web trả 401 đúng trạng thái khách. Không seed lại DB hoặc thay code backend.

Lệnh kiểm đã chạy tại `frontend`: `node_modules/.bin/tsc.cmd --noEmit`, `node_modules/.bin/vite.cmd build`, `node_modules/.bin/vitest.cmd run src/pages/LandingPage.test.tsx src/features/auth/LoginPage.test.tsx src/features/auth/RegisterPage.test.tsx --no-file-parallelism --maxWorkers=1`, `node_modules/.bin/playwright.cmd test e2e/smoke.spec.ts e2e/home-motion.spec.ts --workers=1`, `node e2e/home-taste-visual.mjs`, `node e2e/public-auth-visual.mjs`. Artifact: [checks trang chủ](../reports/qa/evidence/home-connect/checks.json), [desktop](../reports/qa/evidence/home-connect/desktop-full.png), [mobile](../reports/qa/evidence/home-connect/mobile-full.png), [checks tài khoản](../reports/qa/evidence/public-connect/auth-checks.json), [đăng nhập](../reports/qa/evidence/public-connect/login-desktop.png), [đăng ký](../reports/qa/evidence/public-connect/register-desktop.png).

**Lighthouse của Connect:** Lighthouse CLI 13.6.0 trên production build, mobile mô phỏng, Vite preview `http://127.0.0.1:4173/`; các lượt đo chạy tuần tự, không chạy song song test. Kết quả cuối ở trạng thái khách:

| Trang và report | Performance | Accessibility | Best Practices | SEO | LCP |
| --- | --- | --- | --- | --- | --- |
| [Trang chủ](../reports/qa/evidence/home-connect/lighthouse-home-final.json) | 90 | 100 | 96 | 92 | 3.1 giây |
| [Đăng nhập](../reports/qa/evidence/public-connect/lighthouse-login-final.json) | 93 | 100 | 96 | 91 | 3.1 giây |
| [Đăng ký](../reports/qa/evidence/public-connect/lighthouse-register-final.json) | 92 | 100 | 96 | 91 | 3.2 giây |

Trang chủ có FCP **0.9 giây**, TBT **220ms**, CLS **0.001**; đăng nhập/đăng ký có FCP **1.0 giây**, TBT **70/100ms**, CLS **0**. Best Practices còn log request `/me` 401 của phiên khách; SEO còn `robots.txt` được SPA trả HTML. LCP chưa đạt đích 2.5 giây; chưa có số đo INP hoặc Core Web Vitals ngoài thiết bị thật. Các report không có hậu tố `final` trong thư mục Connect ghi lượt trước khi API sẵn sàng, `/me` trả 502; không dùng chúng thay cho lượt cuối. Ảnh chụp/mock API chỉ chứng minh trạng thái local và không chứng minh độ chính xác cảm biến, mức an toàn y khoa hoặc 60fps.

**Chấp nhận và giới hạn:** bản preview đã có code, build, test và ảnh để xem tại `http://localhost:5173/`, `/login`, `/register`. Người dùng đã chấp nhận hướng giao diện và yêu cầu bổ sung ẩn thanh cuộn; chưa thử khả dụng với người cao tuổi/người chăm sóc thật, không coi đây là phát hành chính thức. Các số Lighthouse ở phần lịch sử dưới đây thuộc phương án cũ.

## Bản preview trước, đã bị thay thế: editorial sức khỏe gia đình, ngày 27/11/2026

Phương án serif/ảnh gia đình dưới đây đã bị Connect thay thế sau phản hồi của người dùng. Mô tả và artifact trong mục này ghi nhận phiên bản cũ, không đại diện nguồn hiện hành.

**Nguồn:** người dùng yêu cầu hướng “wow” hơn và chọn trắng/đen + đỏ san hô, chữ lớn, chuyển cảnh mạnh theo cuộn. **Phạm vi:** chỉ `/`, `/login`, `/register`; giao diện sau đăng nhập giữ nguyên. **Trạng thái:** đã triển khai, kiểm local để preview; chưa được người dùng chấp nhận hoặc áp dụng chính thức.

Hướng của preview cũ dùng bố cục bất đối xứng, nền xám lạnh, chữ mực đậm và coral tiết chế. Headline dùng Newsreader 400/500 tự host; phần thân và biểu mẫu dùng Be Vietnam Pro tự host. Headline có line-height thoáng, tracking rất nhẹ để dấu tiếng Việt không va vào dòng kế; không dùng clip-path che chữ. Trang chủ mở bằng hai dòng ngắn cạnh một ảnh gia đình lớn, một CTA đăng ký và lối đăng nhập; các chương sau giới thiệu sản phẩm, chia sẻ quyền, khám phá ba màn hình qua tabs và FAQ. Ảnh khám phá lấy từ giao diện với seed tổng hợp. Hai trang auth dùng form riêng, kèm ảnh/copy quyền chia sẻ ở desktop và ưu tiên form ở màn nhỏ.

Motion của preview cũ gồm entrance ngắn cho title/ảnh, reveal theo chương và parallax nhỏ của ảnh hero trên desktop; không ghim cuộn. Tabs luôn thao tác trực tiếp, không tự chạy. Dưới 900px không tải engine GSAP; CSS chỉ thêm entrance nhẹ và flow cuộn thường. Reduced motion tắt CSS/GSAP; `useGSAP`, `matchMedia`, cleanup và refresh ảnh/font được giữ. Đã áp dụng `design-taste-frontend`, `redesign-existing-projects`, `gsap` và `gsap-react`, đối chiếu tài liệu chính thức React/GSAP. Không dùng scroll listener thủ công hay layout animation.

**Kiểm chứng tại thời điểm preview cũ:** type-check và production build đạt; 22 unit test công khai đạt; Playwright motion đạt 6/6 trên Chromium/Firefox/WebKit. Script visual đạt 6 điều kiện trang chủ và 12 điều kiện auth, gồm màn 320×640 chữ lớn; kiểm không tràn ngang, một H1, ghi chú an toàn và CTA/nút gửi trong màn đầu, ảnh tải được, validation/focus, theme, `next`, tabs, FAQ và reduced motion. Lỗi phát hiện ở vòng rà soát — line-box tiêu đề Newsreader bị chật ở vài dòng dấu tiếng Việt, ghi chú an toàn rơi khỏi màn đầu 320×640 chữ lớn và caption ảnh auth có thể chồng — đã được chỉnh bằng tăng line-height/giảm tracking, co CTA/kiểu chữ riêng ở viewport nhỏ và caption dạng grid. Artifact mới tại [home-campaign/checks.json](../reports/qa/evidence/home-campaign/checks.json), [home desktop](../reports/qa/evidence/home-campaign/desktop-full.png), [home mobile](../reports/qa/evidence/home-campaign/mobile-full.png), [login](../reports/qa/evidence/public-campaign/login-desktop.png), [register](../reports/qa/evidence/public-campaign/register-desktop.png).

**Lighthouse cũ của phương án coral, không đại diện Connect:** Performance 92, Accessibility 100, Best Practices 96, SEO 92; FCP 0.9s, LCP 3.4s, TBT 80ms, CLS 0, ghi ở [kết quả cuối](../reports/qa/evidence/public-coral/lighthouse-home-final.json). Đo mobile mô phỏng local; API `/me` trả 401 vì chưa đăng nhập, nên audit console báo unauthorized và Best Practices còn 96. SEO còn 92 do robots.txt của preview SPA. LCP vẫn quá 2.5 giây. Hai trang [login](../reports/qa/evidence/public-coral/lighthouse-login.json) và [register](../reports/qa/evidence/public-coral/lighthouse-register.json) có Accessibility 100/100. Đây không phải INP hoặc số đo ngoài thiết bị thật; chưa khẳng định 60fps.

**Giới hạn:** chưa kiểm thiết bị thật hoặc khả dụng với người chăm sóc/người cao tuổi. Đây vẫn là preview cần người dùng xem và chấp nhận trước khi coi là thiết kế chính thức.

## Bản preview trước (đã bị thay thế) — xanh rừng, ngày 26/11/2026

Đây là preview xanh rừng trước đó; đã bị thay thế bởi bản trắng/đen ở mục trên, và không được chấp nhận. Các artifact ở phần này chỉ ghi dấu phiên bản cũ.

Khảo sát trước khi sửa: trang chủ cũ dùng sân khấu ảnh ứng dụng trên nền navy/cobalt, form tài khoản còn bố cục cũ và dải minh họa nhỏ. Bản mới chuyển trọng tâm sang mối quan hệ gia đình: hero ảnh người thân phủ xanh rừng, tiêu đề lớn, phần giới thiệu có chân dung, tab khám phá tính năng, câu chuyện chia sẻ có ảnh vòm, FAQ và footer chữ lớn. Hai trang tài khoản dùng ảnh dọc lớn riêng cho từng trang, form gọn ở bên phải; màn dưới 900px bỏ khối ảnh để tập trung thao tác. Đây là quyết định thiết kế cho preview, không phải kết quả thử khả dụng.

Áp dụng `design-taste-frontend` với **DESIGN_VARIANCE 8 / MOTION_INTENSITY 6 / VISUAL_DENSITY 3**. Giữ Be Vietnam Pro, wordmark, tiêu đề và nội dung an toàn. Bảng màu riêng: nền `#f7faf7`, chữ `#153d30`, hành động `#236348`, điểm nhấn `#ddf3bb`; có token tối và theo hệ thống. Ảnh chính bo 24px, panel 20–24px, input/nút 12px. CSS native kết hợp Button/Field có sẵn; không thêm dependency trong lần đổi hướng này. Lựa chọn giao diện lưu trong `heart-iot:public-theme`, dùng chung ba trang; storage bị chặn vẫn thao tác được trong trang đang mở.

| Đường ảnh hưởng | Thay đổi và bất biến | Bằng chứng |
| --- | --- | --- |
| Các trang thuộc preview hiện hành | Xem source, invariants và artifact ở mục Connect phía trên | Impact map, mô tả và kết quả bên dưới thuộc preview xanh cũ |

**Chuyển động:** desktop từ 900px chỉ tải module GSAP khi không bật giảm chuyển động. Hai dòng tiêu đề hero tách hướng, ảnh/ảnh inset/đĩa màu chạy parallax theo cuộn; manifesto dịch vào hai hướng; photo chia sẻ scrub nhẹ. Desktop viewport ≥780px với explorer không cao hơn màn hình ghim explorer đủ ba chương theo cuộn. Tab/keyboard vẫn điều khiển; click tab scroll tới vị trí tương ứng. Mobile không tải GSAP, nội dung cuộn thường, dùng CSS entrance và chuyển tab. Poster auth vào theo timeline CSS; form không bị ẩn. Reduced motion tắt mọi animation, handler và pin. `useGSAP`/`matchMedia` cùng image/font listener được cleanup; CTA/an toàn luôn dùng được nếu chunk lỗi.

**Căn cứ kỹ thuật bản xanh:** React 19.3.1, Vite 8.3.8, TypeScript 5.9.3, GSAP 3.15.1, `@gsap/react` 2.1.2. Căn cứ của Connect hiện hành nằm ở mục riêng phía trên.

**Nguồn hình:** ảnh lưu WebP và bản 680px tại `frontend/public/images/care/`: `family-care` từ [Pexels 3768131](https://images.pexels.com/photos/3768131/pexels-photo-3768131.jpeg), `conversation` từ [Pexels 3768114](https://images.pexels.com/photos/3768114/pexels-photo-3768114.jpeg), `shared-care` từ [Pexels 7551617](https://images.pexels.com/photos/7551617/pexels-photo-7551617.jpeg). Đây là ảnh minh họa, không phải bệnh nhân/người dùng sản phẩm hay lời chứng thực. Ba ảnh ứng dụng `overview`, `alerts`, `today` giữ từ seed tổng hợp local; có nhãn dữ liệu mô phỏng. Trình duyệt tải ảnh từ dự án, không gọi CDN ảnh bên ngoài.

Preload responsive ảnh hero là chi tiết triển khai của bản xanh cũ.

**Kiểm chứng ngày 26/11/2026:** type-check và build web đạt; **22/22 unit** cho landing/login/register đạt. **66/66 E2E** (`smoke.spec.ts` + `home-motion.spec.ts`, một worker, Chromium/Firefox/WebKit) đạt. Script trang chủ đạt **6 điều kiện** (desktop 1440×900, mobile 390×844, chữ lớn 320×640, desktop/mobile tối, reduced motion 1280×720); script tài khoản đạt **12 điều kiện** (hai route × desktop/mobile/chữ lớn 360×740/desktop tối/mobile tối/reduced motion). Kiểm không tràn ngang, một H1, CTA/giới hạn hoặc nút submit trong màn đầu, ảnh giải mã được, tab bàn phím, FAQ, validation/focus, đổi theme và giữ tham số `next`. Ảnh full-page chụp sau khi cuộn qua nội dung; không ép opacity/transform để làm giả trạng thái đã hiện.

Artifact xanh rừng thuộc preview đã bị thay thế. Không dùng ảnh hoặc Lighthouse xanh ở mục lịch sử làm bằng chứng Connect.

Lighthouse bản xanh đã cũ; không đại diện hiệu năng Connect.

Điểm Accessibility tự động không thay thế kiểm bàn phím, ảnh chụp hay thử khả dụng.

Giới hạn: mới kiểm local và dữ liệu tổng hợp; chưa kiểm thiết bị thật/người cao tuổi/người chăm sóc thật, chưa đo Core Web Vitals thực tế và chưa có căn cứ tuyên bố 60fps. Việc chấp nhận thiết kế còn chờ người dùng xem ba trang preview theo quy định AGENTS và chương 12.

## Lịch sử preview Taste — phương án sân khấu sản phẩm đã bị thay thế

**Bản lịch sử ngày 26/11/2026:** phương án trang chủ dưới đây chưa được chấp nhận và đã bị bản xanh rừng ở mục trên thay thế. Các mô tả code, ảnh và kết quả trong mục này chỉ ghi nhận thời điểm thử phương án sân khấu sản phẩm, không mô tả nguồn đang chạy. Quy trình preview/chấp nhận theo [chương 11](11-nen-tang-ai-va-cau-hinh-dong.md) vẫn giữ nguyên.

Khảo sát trước khi sửa: landing v7 nền trắng lạnh, chữ Be Vietnam Pro, CTA cobalt `#174bc5`, header chỉ wordmark, hero chữ + sơ đồ, ba hàng thông tin. CTA, quyền phiên, đường dẫn và giới hạn an toàn là phần cần giữ; cấu trúc trình bày được thay theo yêu cầu mới. Title/description của trang và wordmark không đổi.

Sau phản hồi “chưa đủ wow”, bản thứ hai chuyển từ hero ảnh stock + ảnh ứng dụng nhỏ sang **sân khấu sản phẩm**. Định hướng Taste: **DESIGN_VARIANCE 8 / MOTION_INTENSITY 7 / VISUAL_DENSITY 3**. Tiêu đề lớn nằm ngang với cụm hành động; ảnh chụp desktop và điện thoại thật có phối cảnh trên nền navy; các tính năng dùng tab dạng dòng; phần kết nối dùng ảnh rộng với khối chữ chồng mép; footer kết bằng typography lớn. Giữ Be Vietnam Pro đủ dấu tiếng Việt, nền lạnh và màu hành động cobalt. Khung lớn bo 24px (16px trên mobile), panel tính năng 20px, các lớp lồng bo nhỏ hơn; nút/select dạng pill. Màn hẹp chuyển thành một cột. Có sáng/tối theo hệ thống và bộ chọn riêng trang chủ; lựa chọn thủ công chưa lưu qua lần tải lại. Đây là quyết định cho bản preview, chưa phải thiết kế đã được chấp nhận.

| Đường ảnh hưởng | Thay đổi và bất biến | Cách đối chiếu |
| --- | --- | --- |
| `frontend/src/pages/LandingPage.tsx` | Hero rộng + sân khấu sản phẩm, giới hạn an toàn ngay sau CTA, phần kết nối, FAQ native `details`; giữ xử lý pending/401/5xx và retry | `LandingPage.test.tsx`, `e2e/smoke.spec.ts` |
| `frontend/src/pages/landing/HomeExperience.tsx` | Ba tab Theo dõi/Cảnh báo/Trợ lý AI chuyển bằng chuột hoặc trái/phải/Home/End; không tự chạy; ảnh chụp có nhãn mô phỏng | Unit tương tác và `e2e/home-taste-visual.mjs` |
| `frontend/src/pages/landing/HomeMotion.tsx`, dependency web/lockfile | Module motion tải riêng; GSAP phối cảnh theo cuộn, phản hồi con trỏ, reveal; giảm chuyển động và cleanup theo lifecycle; lỗi tải module có boundary cục bộ giữ nội dung tĩnh | `e2e/home-motion.spec.ts`: cuộn, pointer, đổi giảm chuyển động khi đang mở, rời/quay lại trang, mobile, lỗi tải chunk |
| `frontend/src/styles/home.css` | Token và selector giới hạn dưới `.home`; không thay token toàn ứng dụng; CTA/giới hạn nằm trong màn đầu kể cả chữ lớn | Smoke các viewport nhỏ; ảnh và `checks.json` |
| `SiteHeader` dùng chung | Thêm `children` tùy chọn cho bộ chọn giao diện; caller cũ vẫn chỉ có wordmark; footer mới thuộc riêng landing | Smoke đăng nhập/đăng ký/404; kiểm type |
| `frontend/index.html`, ảnh WebP | Khung tải dùng font hệ thống đúng mô tả sẵn có; favicon rỗng tránh request 404; landing chỉ dùng weight 400/500 và ảnh 650px qua `srcSet` cho màn nhỏ | Build và Lighthouse trên Vite preview; không đổi title/description hay cơ chế bootstrap |
| Backend, query, quyền, job, SSE, export, AI tool, contract và DB | Không đổi: trang chủ tiếp tục chỉ dùng `useMe`; tab và FAQ là nội dung giới thiệu, không đọc hồ sơ sức khỏe hoặc thực hiện thao tác nghiệp vụ | Đối chiếu import/call site và diff nguồn, không suy rộng thành kiểm backend |

Chuyển động desktop: khung desktop mở từ góc nghiêng về mặt phẳng theo cuộn; khung điện thoại dịch chuyển với tốc độ khác để tạo chiều sâu; con trỏ điều chỉnh góc nghiêng nhẹ qua `quickTo`. Tiêu đề, đề mục và luồng giải thích luôn đọc được, không ẩn bằng opacity; chỉ dịch chuyển khi đi vào. Ảnh gia đình có parallax nhỏ. Không pin trang, chặn cuộn hay chạy carousel tự động. `HomeMotionGate` chỉ tải engine ở màn rộng từ 900px và khi cho phép chuyển động; mobile giữ sân khấu tĩnh, dùng CSS cho tab và phản hồi nút. Chế độ giảm chuyển động tắt animation/transition trong `.home` và gỡ GSAP kể cả khi tùy chọn đổi trong lúc đang mở. Chỉ animate transform/opacity, không lưu vị trí cuộn vào React state. `useGSAP` + `matchMedia.revert()` dọn tween/ScrollTrigger/listener khi đổi route hoặc breakpoint; refresh sau font/ảnh và khi mở FAQ. Nội dung tĩnh vẫn dùng được nếu module motion tải lỗi. Đã xử lý việc ref cha chưa gắn ở lần quay lại route khi chunk được cache và dọn transform của `quickTo` trên Firefox.

**Căn cứ kỹ thuật:** React **19.3.1**, Vite **8.3.8**, Playwright **1.65.1**, font self-host **Be Vietnam Pro 5.3.0** từ manifest hiện có; bổ sung chính xác **gsap 3.15.1** và **@gsap/react 2.1.2** vào frontend. Đã đối chiếu tài liệu chính thức [GSAP React/useGSAP](https://gsap.com/resources/React/), [matchMedia](https://gsap.com/docs/v3/GSAP/gsap.matchMedia()/), [ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/), [quickTo](https://gsap.com/docs/v3/GSAP/gsap.quickTo()/), [MDN prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion). Áp dụng `design-taste-frontend`, `redesign-existing-projects`, `gsap` và `gsap-react`; ngôn ngữ thị giác thuộc Heart-IoT, không phải implementation của một design system thương mại.

Trên mobile, các phần sau hero dùng [content-visibility: auto](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/content-visibility) cùng [contain-intrinsic-size](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/contain-intrinsic-size) để giảm dựng bố cục ngoài viewport; đây là gợi ý kích thước dự phòng, trình duyệt ghi nhớ kích thước thật sau khi dựng. Không dùng `hidden`; các phần vẫn tham gia tìm kiếm và điều hướng bàn phím.

**Nguồn ảnh:** `frontend/public/images/home/family.webp` từ [ảnh Unsplash khoác vai ngoài trời](https://images.unsplash.com/photo-1511632765486-a01980e01a18); `together.webp` từ [ảnh Unsplash nhóm người bên biển](https://images.unsplash.com/photo-1511895426328-dc8714191300). Đây là ảnh minh họa, không phải bệnh nhân, người tham gia thử nghiệm hay lời chứng thực khách hàng. Các ảnh `overview.webp`, `alerts.webp`, `today.webp`, `mobile-app.webp` chụp từ giao diện đang chạy ngày 26/11/2026 bằng **seed tổng hợp local**, không phải số đo thật và không phải dữ liệu trực tiếp trên landing. Ảnh được lưu tại dự án để không gọi dịch vụ ảnh ngoài khi xem web. Khung điện thoại chỉ minh họa giao diện web responsive, không hứa đã có ứng dụng native.

**Kiểm chứng local:** type-check và build web đạt; 5 test trang chủ, **54/54 smoke E2E** và **9/9 E2E chuyển động** (Chromium/Firefox/WebKit, một worker) đạt. Nhóm motion kiểm cuộn/pointer, đổi reduced motion, cleanup, quay lại route khi chunk đã cache, mobile không tải module GSAP và fallback khi chunk tải lỗi. Script visual đạt 6 điều kiện: desktop 1440×900, mobile 390×844, chữ lớn 320×640, desktop/mobile tối, reduced motion 1280×720; kiểm không tràn ngang, CTA/giới hạn trong màn đầu, một H1, ảnh tải được, chuyển tab bằng bàn phím, FAQ và đổi theme. Artifact tại [`reports/qa/evidence/home-taste`](../reports/qa/evidence/home-taste/checks.json), gồm [desktop](../reports/qa/evidence/home-taste/desktop-full.png) và [mobile tối](../reports/qa/evidence/home-taste/mobile-dark-full.png).

Ảnh full-page được chụp sau khi đã cuộn thật qua nội dung và kiểm footer trong viewport. Riêng lúc chụp toàn trang, script đặt `content-visibility: visible` để trình duyệt dựng cả phần ngoài viewport; không đổi opacity, transform hay trạng thái tương tác để ép reveal.

**Lighthouse 13.6.0, bản sân khấu sản phẩm:** chạy trên build qua Vite preview tại `http://127.0.0.1:4173/`, mobile, throttling `simulate`, phiên khách. [Lần cuối sau tối ưu mobile](../reports/qa/evidence/home-taste/lighthouse-stage-contained.json): Performance **62/100**, Accessibility **100/100**, Best Practices **96/100**, SEO **92/100**; FCP **0,9 giây**, LCP **3,4 giây**, TBT **2810ms**, CLS **0**, Speed Index **2,6 giây**. Bản trước cùng ngày có [kết quả 90/100](../reports/qa/evidence/home-taste/lighthouse-mobile-final.json); **không được coi kết quả cũ là số đo của bản mới**. Đã bỏ tải GSAP trên mobile và trì hoãn dựng phần dưới; các lần đo hiện tại vẫn có tác vụ dài và layout tốn thời gian, được ghi trong [trace chẩn đoán](../reports/qa/evidence/home-taste/lighthouse-stage-trace-0.trace.json). Chưa đủ bằng chứng quy toàn bộ chênh lệch cho một nguyên nhân. Hiệu năng mobile **chưa đạt**, LCP còn vượt mục tiêu 2,5 giây; không suy TBT thành INP, không khẳng định 60fps và chưa có số đo Core Web Vitals thực tế. Best Practices còn request `/me` trả 401 của phiên khách; SEO còn `robots.txt` bị SPA preview trả HTML. Đây là kết quả kiểm local, không phải cam kết production hoặc bằng chứng khả dụng với người thật.

Giới hạn: chưa có thử khả dụng với người cao tuổi/người chăm sóc thật; ảnh chụp chỉ chứng minh trạng thái local tại thời điểm chụp. Muốn thay các màn sau đăng nhập cần một phạm vi preview riêng; bản này chỉ thay trang chủ.

## Bằng chứng giao diện sau đăng nhập theo hệ thiết kế v7 (trước hướng B)

Ảnh dưới đây ghi các màn trong ứng dụng đăng nhập theo hệ thiết kế v7, trước khi chuyển sang hướng B ngày 23/12/2026. Bố cục, hành vi và số đo trong các file JSON vẫn là bằng chứng của thời điểm chụp; màu, chữ và một số khối hiển thị đã đổi. Ảnh hướng B ở `reports/qa/evidence/instrument-b/`.

Ảnh và số đo hành vi do từng lane chụp trên web đang chạy với API cục bộ + seed demo, lưu **trong repo** để người khác kiểm lại:

| Nhóm màn | Thư mục | Nội dung |
| --- | --- | --- |
| Khung, công khai, tài khoản, Người thân, Thiết bị | `reports/qa/evidence/v7-foundation/` | ảnh 1280×900, 390×844, 360×740, chữ lớn; `shell-behavior.json` (nav active, context trên H1, menu tài khoản không có Studio); `css-ledger.md` |
| Công khai, đăng nhập/đăng ký, lời mời, 404 | `reports/qa/evidence/v7-p/` | ảnh guest/đã đăng nhập/lỗi trường/token lời mời sai; `states.json` |
| Hôm nay, Cảnh báo, hộp thông báo, chi tiết cảnh báo, trợ lý | `reports/qa/evidence/v7-c/` | ảnh 4 cỡ; `behaviour.json` (tab inbox, mark-read, URL sau reload) |
| Sức khỏe, Lịch sử đo | `reports/qa/evidence/v7-h/` | ảnh 24 giờ/30 ngày, 4 cỡ chữ |
| Người thân, Chia sẻ và liên hệ, Thiết bị, Công việc, Tài khoản | `reports/qa/evidence/v7-r/` | ảnh 4 cỡ + ảnh trạng thái xác nhận/thu hồi/tạo form |
| Quản trị, Studio | `reports/qa/evidence/v7-a/` | ảnh 5 tab quản trị và 3 trang Studio, 4 cỡ chữ |
| V9.2–V11a (Nhắc chủ động, Nhắc lại cảnh báo, Deliveries, Web Push, Nháp trợ lý) | `reports/qa/evidence/v9-v11a-ui/` | 10 ảnh 1280×800 và 390×844 (ngày 30/11/2026); [checks.json](../reports/qa/evidence/v9-v11a-ui/checks.json) (0 tràn ngang, 1 H1, 0 lỗi console, kết quả kiểm `/sw.js` trên Chromium) |

Ảnh chứng minh bố cục tại thời điểm chụp, **không** thay cho kiểm khả dụng với người cao tuổi/người chăm sóc thật, kiểm đẩy Web Push thật qua FCM/APNs trên thiết bị thật hay AI provider thật.

## Lịch sử giao diện trước v7

Các vòng v2 (thêm cài đặt tài khoản, xu hướng, liên hệ khẩn cấp), v3 (trợ lý là trung tâm) và v4 (IA đơn giản, nav 4 mục có menu “Thêm”) đã bị **v7 thay thế**: v7 giữ nguyên nghiệp vụ nhưng thay nền tảng trình bày, bỏ menu “Thêm”, đưa **Sức khỏe** vào nav chính và trả hộp thông báo về đúng chỗ. Nhật ký thay đổi và bằng chứng của từng vòng nằm ở [chương 14](14-ke-hoach-trien-khai-phan-mem.md), không lặp lại ở đây.

## Phần chỉ là mô phỏng hoặc chưa có

- Toàn bộ telemetry/nhịp tim/bước chân trong demo là dữ liệu tổng hợp, không phải đo từ người thật.
- Không có firmware ESP32, cảm biến, BOM hay số liệu độ chính xác té ngã; các màn hình cảnh báo chỉ phản ánh sự kiện do simulator gửi.
- Chưa có ứng dụng di động native (FCM/APNs) hay bằng chứng Web Push hoạt động khi đóng trình duyệt qua push service thật trên mọi nền tảng; kênh chính vẫn là trong ứng dụng, Web Push mới kiểm đăng ký `/sw.js` + `showNotification` trên Chromium cục bộ và kiểm luồng API/UI bằng PushManager giả lập.
- Không có dịch vụ AI mặc định; khi chưa cấu hình provider, trợ lý trả tóm tắt theo mẫu và ghi rõ là fallback; tạo nháp lịch nhắc từ văn bản dùng parser rule-based giới hạn, không gọi LLM.
- Không có xóa cứng; retention mới ở backend (có API preview chỉ đọc) và chưa có màn hình cấu hình, không có màn hình xem vùng cách ly ingest, không có form tạo thiết bị trong quản trị, chưa có file PDF tải trực tiếp (mới có bản in A4 `/app/history/report`) và chưa có kiểm khả dụng với người cao tuổi.
