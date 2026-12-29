# Trải nghiệm và màn hình

> **Baseline v0.1:** danh sách màn hình gốc chưa bao gồm đầy đủ AI Workspace, theo dõi tác vụ và preview cấu hình. Yêu cầu mới về [AI và preview frontend](11-nen-tang-ai-va-cau-hinh-dong.md) vẫn là định hướng; phần đã triển khai được ghi ở mục “Hiện trạng giao diện v7” bên dưới.

**Trạng thái 27/12/2026 (v13):** bố cục và hình thức được làm lại, giữ nguyên API và luật quyền. **Hôm nay** (`/app`) là màn theo dõi có số đo, **Lịch nhắc** (`/app/care`) và **Trợ lý** (`/app/assistant`) là mục điều hướng riêng. Người dùng đã yêu cầu thay trực tiếp bản cũ; **giảng viên chưa duyệt** và chưa thử với người cao tuổi hoặc người chăm sóc thật.

## Hiện trạng giao diện v26 (30/12/2026): hướng B “Thiết bị” trên tính năng v25

Theo yêu cầu của người dùng, giao diện lấy từ nhánh `master` (hướng B “Thiết bị”, 23/12/2026), tính năng và các chỗ đã sửa lấy từ v25. Lý do từng lựa chọn, phương án khác và kết quả kiểm ở [báo cáo v26](../reports/qa/v26-hop-nhat-giao-dien.md). Giảng viên chưa duyệt, chưa thử với gia đình thật.

- **Vật liệu:** nền nhôm có lưới chấm, khung là mô-đun có hai ốc vít, nút là phím có gờ và lún khi nhấn, nhãn trạng thái có đèn LED kèm chữ.
- **Màu:** mực là bấm được; cam `--signal` chỉ cho đồ họa (kim, đường biểu đồ, gạch chân), không dùng làm chữ trên nền sáng; đỏ chỉ cho cảnh báo. Sọc vàng đen chỉ hiện khi có cảnh báo chưa ai nhận.
- **Chữ:** Space Grotesk cho mọi nội dung; JetBrains Mono chỉ cho số đo, giờ trên trục và số thứ tự. Giữ thang cỡ của v25, nhỏ nhất 13 px, không viết hoa cả câu.
- **Số đo:** Hôm nay có đồng hồ kim (40 đến 160 nhịp/phút, không vẽ vùng bình thường vì chưa có ngưỡng được duyệt) cạnh trục 24 giờ trên màn tối. Khoảng không có số đo gạch chéo và có chú giải bằng chữ.
- **Trang công khai:** trang chủ có ảnh ứng dụng, ba tính năng, sơ đồ kết nối và câu hỏi thường gặp; đăng nhập, đăng ký, quên mật khẩu chung một khung. Có chế độ sáng, tối, tự động (chỉ ở ba trang này).

Các quy tắc bố cục của v19 đến v25 bên dưới vẫn đang dùng; riêng mục màu đã được thay bằng mục màu ở trên.

## Hiện trạng giao diện v19 (28/12/2026)

Người dùng đã đồng ý dùng v18 làm giao diện chính và yêu cầu làm gọn lại. Lớp xem trước v17/v18 đã được gộp vào một hệ CSS và bỏ chế độ `dev:design`. Giảng viên chưa duyệt, chưa thử với gia đình thật. Lý do, phương án khác và kết quả kiểm ở [báo cáo v19](../reports/qa/v19-giao-dien.md), ảnh ở [trang so sánh](../reports/qa/evidence/v19-giao-dien/index.html).

- **Đọc theo chữ Z:** tên trang bên trái, việc chính cùng hàng bên phải; nội dung chính ở giữa, việc phụ ở hàng dưới hoặc cột phải.
- **Sáu cỡ chữ** trong `styles/tokens.css`: 13, 15, 17, 20, 28 và 48 px (nhân 1,25 khi bật chữ lớn). Không đặt cỡ chữ bằng số ở từng màn; riêng tiêu đề trang giới thiệu co theo bề rộng.
- **Khung dùng chung:** `.panel`, `.tiles`, `.columns`, `.segments`, `.more`, `.switch`, `.dialog` trong `components/primitives.css`.
- **Đầu trang một kiểu (v25):** `PageHeader` luôn một hàng, cao bằng nhau ở mọi trang: mũi tên quay lại, tên trang, bộ chọn, nút chính ở mép phải.
- **Khung cao bằng nhau (v25):** từ 1024 px, khung cuối mỗi cột giãn tới đáy cửa sổ (`.columns--fill`), khung cùng hàng kết thúc cùng một đường. Trang chưa có gì thì hình và câu nằm giữa khung (`EmptyState` có `art`).
- **Một màn một nút tạo (v25):** khung trống không lặp lại nút đã có ở đầu trang. Tạo và sửa mở trong hộp thoại (`Dialog`), trang phía sau vẫn còn.
- **Lời:** nói "người quản lý", "xem cùng", "vòng đeo", "nhịp/phút". Từ kỹ thuật chỉ còn trong Thông số kỹ thuật và chi tiết Nhật ký.

## Nguyên tắc trình bày

1. **Một màn trả lời một câu hỏi.** Hôm nay: người thân có ổn không và còn việc gì. Sức khỏe: mấy ngày qua thế nào, mở thêm mới thấy từng lần đo.
2. **Tín hiệu trước số liệu.** Việc cần làm (cảnh báo đang mở, thiết bị mất kết nối, thiếu quyền) đứng trước biểu đồ và tổng hợp.
3. **Quyền là trạng thái, không phải lỗi.** Thiếu `canViewMeasurements`/`canReceiveAlerts` hiển thị câu nghiệp vụ và không gọi API bị cấm; không hiện số 0 giả và không mời thử lại vô ích.
4. **Ngôn ngữ sản phẩm.** Không dùng “bản demo/đồ án/giảng viên/nghiệm thu” trong text, metadata hay `aria-label` của web; chỉ giữ nhãn nguồn dữ liệu mô phỏng ở nơi có số liệu.

## Khung ứng dụng (`AppShell`)

| Thành phần | Desktop (≥1024px) | Hẹp (<1024px) |
| --- | --- | --- |
| Điều hướng | Một thanh ngang dính đầu trang: thương hiệu, 6 phím đánh số 01 đến 06, người đang theo dõi, tài khoản. Dưới 1280px bỏ số thứ tự và chữ thương hiệu; đồng hồ chỉ hiện từ 1440px | Topbar (có nút Trợ lý) + thanh dưới 5 mục |
| Tài khoản | Avatar ở cuối thanh | Avatar ở topbar |
| Nội dung | `main` có `tabIndex=-1`, tự focus sau khi đổi trang | Cùng khung, chừa chỗ cho thanh dưới |

- **Sáu mục:** Hôm nay (`/app`), Cảnh báo (`/app/alerts`), Sức khỏe (`/app/overview`), Lịch nhắc (`/app/care`), Trợ lý (`/app/assistant`), Gia đình (`/app/subjects`). Trên màn hẹp, Trợ lý nằm ở topbar để năm mục còn lại đủ rộng cho chữ. `routeScope` là nguồn duy nhất quyết định mục đang mở.
- **Tab trong mục:** chỉ Cảnh báo có tab (Cần xử lý / Đã xong / Thông báo). Lịch nhắc và Gia đình không chia tab. Trang con có mũi tên quay lại trước tên trang.
- **Badge trên mục Cảnh báo** là **số cảnh báo đang mở của hồ sơ đang xem** (không phải số thông báo chưa đọc). Danh sách tải tối đa 20, còn trang sau thì hiện `20+`; trình đọc màn hình đọc câu “N cảnh báo đang mở”, con số chỉ là phần nhìn.
- **Admin không có hồ sơ:** nav chỉ còn một mục **Quản trị** để không dẫn vào các trang sức khỏe sẽ 404.
- **Người đang theo dõi** nằm cố định trong khung: cạnh avatar trên thanh ngang, hoặc cạnh biểu tượng trên màn hẹp. Nhiều người thì là ô chọn. Trang ghim theo URL (chi tiết cảnh báo, người xem cùng) tự nói tên và khung để trống chỗ này, tránh hiện hai tên khác nhau.
- **Vai trò theo từng hồ sơ:** ghi ngay trên tên người được theo dõi, “Đang theo dõi” hoặc “Bạn xem cùng”; một tài khoản có thể quản lý người này và xem cùng người kia.
- **Menu tài khoản ở avatar:** tên, thêm “Quản trị” nếu là admin (không hiện email), mục **Tài khoản** → `/app/settings`, mục **Quản trị** chỉ với admin, công tắc chữ lớn `Aa`, và **Đăng xuất** có hỏi lại. **Không có link Studio trong menu.** Menu đóng bằng `Escape`, click ngoài hoặc mất focus; điều hướng bằng mũi tên/Home/End.
- **Banner trong khung:** “Có thông báo mới cho hồ sơ …” (`role=status`, có “Xem thông báo” mở đúng incident và “Đóng”), “Mất cập nhật trực tiếp — đang thử lại” khi SSE rớt, và banner thu hồi quyền (`role=alert`) kèm việc dọn dữ liệu hồ sơ khỏi màn hình.
- Có liên kết bỏ qua nội dung, focus-visible rõ, trạng thái không chỉ dựa vào màu, và tôn trọng `prefers-reduced-motion`.

## Sơ đồ route

| Route | Màn hình | Mục đích | Ngữ cảnh hồ sơ |
| --- | --- | --- | --- |
| `/` | Trang chủ công khai | Sản phẩm làm gì, đường vào đăng nhập/đăng ký | — |
| `/login`, `/register` | Đăng nhập / Đăng ký | Vào hệ thống, hiện lỗi theo trường | — |
| `/recover` | Quên mật khẩu | Đặt mật khẩu mới bằng mã khôi phục | — |
| `/invite/:token` | Lời mời chia sẻ | Xem lời mời, đăng nhập/đăng ký nếu cần, chấp nhận quyền | Ghim theo token |
| `*` (ngoài `/app`) | 404 công khai | Báo đường dẫn sai và đường về | — |
| `/app` | Hôm nay | Tình trạng, nhịp tim trong ngày, việc cần nhắc, thiết bị | Chọn từ danh sách |
| `/app/assistant` | Trợ lý | Đặt lịch nhắc bằng lời, hỏi về dữ liệu; `?q=` điền sẵn câu hỏi | Chọn từ danh sách |
| `/app/care` | Lịch nhắc | Việc hôm nay, các lịch đã đặt, tổng hợp 7/30 ngày | Chọn từ danh sách |
| `/app/alerts` | Cảnh báo | Danh sách cảnh báo đang mở/đã đóng | Chọn từ danh sách |
| `/app/alerts?view=notifications` | Hộp thông báo | Thông báo trong ứng dụng của toàn tài khoản | Không có |
| `/app/alerts/:id` | Chi tiết cảnh báo | Xác nhận/đóng, gọi liên hệ khẩn cấp | Ghim theo id |
| `/app/overview` | Sức khỏe | Ô số, biểu đồ 24 giờ/7/30 ngày, từng ngày, từng lần đo, nhờ trợ lý giải thích | Chọn từ danh sách |
| `/app/history` | Chuyển sang `/app/overview` | Giữ nguyên khoảng `?days=` của đường dẫn cũ | — |
| `/app/subjects` | Gia đình | Danh sách hồ sơ có quyền, tạo/sửa, lưu trữ | Danh sách nhiều hồ sơ |
| `/app/subjects/:id/share` | Người xem cùng | Mời/thu hồi quyền, liên hệ khẩn cấp | Ghim theo id |
| `/app/devices` | Vòng đeo | Kết nối, pin, gắn/gỡ thiết bị, báo hỏng và việc cần sửa | Chọn từ danh sách |
| `/app/tasks` | Chuyển sang `/app/devices` | Việc sửa chữa nằm ngay dưới vòng đeo | — |
| `/app/settings` | Tài khoản | Tên hiển thị, mật khẩu, phiên đăng nhập | Không có |
| `/app/admin` | Quản trị | 5 mục: Tổng quan/Người dùng/Vòng đeo/Cài đặt/Nhật ký | Không có |
| `/app/studio`, `/app/studio/:id`, `/app/studio/:id/data` | Bảng theo dõi (Studio) | Tự chọn khung số đo, xem trước, công bố, xem bảng | Không có (chỉ breadcrumb) |
| `/app/*` | 404 trong khung | Báo route sai, giữ nav và menu tài khoản | Không có |

`/app/notifications` (đường dẫn cũ) chuyển tiếp sang `/app/alerts?view=notifications` để không mất khả năng đọc thông báo.

## Từng màn hình

### Công khai và vào hệ thống

- **Trang chủ `/`:** một câu giá trị, đường vào chính (Tạo tài khoản/Đăng nhập, hoặc “Mở ứng dụng” khi đã có phiên), dòng an toàn (cần có mạng để nhận cảnh báo, không tự gọi cấp cứu, nguy cấp thì gọi 115) và khung xem trước một ngày trong ứng dụng ghi rõ “Hình minh họa”. Đang kiểm phiên thì chỉ báo tải để CTA không nhấp nháy; không kiểm được phiên thì vẫn giữ đường vào và cho thử lại.
- **Đăng nhập `/login`, đăng ký `/register`:** logo và form trong một khung giữa trang. Lỗi theo trường, thông báo lỗi được focus để trình đọc màn hình đọc ngay. Mọi ô mật khẩu có nút **Hiện/Ẩn**. Đăng ký xong hiện **mã khôi phục** một lần để cất. Không còn khối tự điền tài khoản demo.
- **Quên mật khẩu `/recover`:** nhập email, mã khôi phục 20 chữ số và mật khẩu mới; xong thì hiện mã mới, chỉ đi tiếp khi bấm “Tôi đã cất mã”. Không có mã thì nói rõ chưa lấy lại được. Tạo mã mới ở Tài khoản. Đổi mật khẩu cũng hủy mã cũ và hiện mã mới.
- **Lời mời `/invite/:token`:** hiển thị người mời, hồ sơ và quyền sẽ nhận; token sai/thiếu/hết hạn có câu riêng (không gộp thành “lỗi kết nối”); khách được mời đăng nhập/đăng ký rồi quay lại chấp nhận.
- **404 công khai:** một H1 “Không tìm thấy trang”, gợi ý kiểm tra link lời mời và một đường về trang chủ.

### Hôm nay — `/app`

- **v19:** hàng một là nhịp tim và việc hôm nay, hàng hai là vận động, vòng đeo, hỏi trợ lý. Mốc giờ không thuộc hôm nay ghi rõ “hôm qua” hoặc ngày.

- **Dải tình trạng** (`aria-label="Trạng thái hôm nay"`) đứng đầu và không chờ số đo. Cảnh báo đang mở là khối duy nhất tô đỏ đặc, có nút Gọi và Xem cảnh báo. Thiết bị ngoại tuyến dùng màu hổ phách.
- **Nhịp tim hôm nay:** lần đo hợp lệ mới nhất, thấp nhất/trung bình/cao nhất và **trục 24 giờ** (`DayTimeline`). Trục gộp đường nhịp tim, giờ nhắc và mốc cảnh báo theo giờ của hồ sơ. Đường **ngắt** khi hai lần đo cách nhau hơn 30 phút; khoảng thiếu tô nền, không nội suy.
- **Chưa từng có số đo (v25):** người quản lý thấy bốn bước **Bắt đầu với …** (kết nối vòng đeo, liên hệ khẩn cấp, lịch nhắc, mời người nhà), bước xong được đánh dấu; không vẽ biểu đồ trống. Người thân thấy “Chưa có số đo”.
- **Sáng sớm chưa có số đo:** khung nhịp tim và vận động cho xem **hôm qua**, ghi rõ “Nhịp tim hôm qua”, “bước hôm qua”; có số đo đầu tiên thì về hôm nay.
- **Người khác bị ngã:** mọi trang có dải đỏ khi một người thân **không phải** hồ sơ đang xem có cảnh báo chưa ai nhận; số ở mục Cảnh báo cộng cả những ca này. Hỏi lại mỗi 30 giây và ngay khi có thông báo mới. Không tải được thì nói rõ chưa kiểm tra được ai. Thiếu `canReceiveAlerts` thì không gọi API.
- **Việc hôm nay:** việc vừa đánh dấu đứng yên và đổi nút thành **Hoàn tác**, việc sau không trồi lên chỗ ngón tay. Hoàn tác nhận chạm sau 0,8 giây để chạm đúp không tự gỡ. Việc đã tới giờ có nhãn **Đến giờ**, quá mốc mà chưa đánh dấu thì đổi thành **Quá giờ**. Mốc tự động là 2 giờ (một lần/ngày), 1 giờ (nhiều lần) hoặc 30 phút (dày hơn mỗi 4 giờ); gia đình đặt riêng cho từng lịch được. Tính theo giờ nơi người được theo dõi, Lịch nhắc dùng cùng quy tắc. Việc buổi tối hôm trước chưa đánh dấu hiện ở khung **Tối qua chưa đánh dấu** tới 12:00 trưa. Căn cứ: [chương 16](16-moc-qua-gio.md).
- **Nhắc hôm nay**, **Vận động**, **Thiết bị** (kết nối, pin) và lối sang Trợ lý. Câu hỏi gợi ý mở Trợ lý với ô đã điền, không tự gửi.
- Số đo tự làm mới mỗi phút khi tab đang hiện. Trục tải tối đa 4.000 mẫu; thiết bị gửi dày hơn thì ghi rõ biểu đồ dừng ở mốc nào.
- Thiếu `canViewMeasurements`: không gọi API số đo, không hiện các ô số đo, không hiện số 0 giả.

### Cảnh báo — `/app/alerts` và hộp thông báo

- **v19:** nút **Gọi** nằm ngay trong thẻ cảnh báo chưa ai nhận; không có ca nào thì cột phải hiện khung liên hệ. Cột phải còn có **Nếu chưa ai nhận** (người quản lý bật, tắt, đổi thời gian báo lại; dùng `alert-policy`) và lối bật thông báo cho máy này; máy chủ chưa bật thông báo đẩy thì ẩn khung đó, câu cuối trang nói rõ cảnh báo chỉ hiện khi đang mở ứng dụng.

- Một hàng ba tab dạng liên kết: **Cần xử lý**, **Đã xong** (`?view=closed`), **Thông báo** (`?view=notifications`, kèm số chưa đọc).
- Mỗi hàng mở chi tiết. Nghi ngã rồi thiết bị im lặng nằm trong **Cần xử lý** với nhãn “Mất liên lạc”, câu nói rõ phải gọi kiểm tra và nút nhận hỗ trợ. Màn Hôm nay đưa ca chưa ai nhận lên trước; đã có người nhận thì nói rõ ai đang hỗ trợ.
- **Hộp thông báo `?view=notifications`:** phạm vi **toàn tài khoản**. Bấm một dòng là mở đúng nơi xử lý (cảnh báo, Lịch nhắc, phần chia sẻ) và dòng đó thành đã đọc; **Đánh dấu đã đọc hết** áp dụng cho những thông báo đang hiện, thông báo tới sau vẫn chưa đọc. Đọc **không** xác nhận hay đóng cảnh báo: tình trạng (“Chưa ai nhận”) ghi ngay trong dòng. Chưa đọc phân biệt bằng chữ đậm, chấm và nhãn cho trình đọc màn hình.
- Có ca nghi ngã chưa ai nhận thì việc nên làm (**Nếu đúng là bị ngã**) hiện ngay dưới danh sách.
- Thiếu `canReceiveAlerts` → câu nghiệp vụ thay cho danh sách, không gọi API cảnh báo.

### Chi tiết cảnh báo — `/app/alerts/:id`

- Trạng thái, loại sự kiện, mốc thời gian (giờ xảy ra và giờ nhận nếu khác nhau), người đã xác nhận và lịch sử thao tác.
- **Nút Gọi nằm ngay dưới tiêu đề**, trước mọi thao tác đổi trạng thái, để máy nhỏ hoặc chữ lớn vẫn thấy mà không cuộn. Khung liên hệ bên dưới chỉ còn tên, số và các liên hệ khác.
- Cảnh báo nghi ngã chưa đóng có khung **Nếu đúng là bị ngã**: nút Gọi 115 và việc nên làm, lấy từ thư viện hướng dẫn nên không phụ thuộc AI hay máy chủ. SOS không hiện vì chưa biết chuyện gì.
- “Tôi đang hỗ trợ” (xác nhận) và “Đóng cảnh báo” (nhập lý do) gửi kèm `expectedVersion`; 409 hiện thông báo “Cảnh báo đã thay đổi ở nơi khác” và tải lại, không tự ghi đè.
- Ghi chú khi cảnh báo bắt đầu trước mốc chia sẻ quyền: không lộ lịch sử trước mốc.

### Sức khỏe — `/app/overview`

- Gộp Tổng quan và Lịch sử đo. Hàng đầu có **Phiếu đi khám** và **Tải Excel**; chọn 24 giờ, 7 hoặc 30 ngày, ghi vào `?days=`. Khoảng không có số đo thì ẩn hai nút đó.
- Bốn ô số: nhịp tim trung bình (tính theo số lần đo), thấp nhất – cao nhất, bước chân, và số giờ (hoặc số ngày) có số đo, tính bằng cả khoảng trừ các lúc trống. Thiếu dữ liệu ghi “—”. Nhãn “Dữ liệu mô phỏng” nằm cạnh ô chọn khoảng; không lặp câu miễn trừ.
- Biểu đồ vẽ vừa khung; từ 7 ngày có thêm khung **Từng ngày**. Ngày không có số đo ghi “—”.
- **Từng lần đo** thu gọn sẵn, gồm khoảng thiếu và bảng; vẫn giới hạn 400 dòng, phần đủ nằm trong tệp tải về.
- Cảnh báo đang mở và trạng thái vòng đeo không lặp lại ở đây; hai thứ này ở Hôm nay, Cảnh báo và Vòng đeo.
- Có hàng **Nhờ trợ lý giải thích số đo này**. Bảng theo dõi không còn lối vào ở đây; quản trị mở từ trang Quản trị.
- Khoảng xem vẫn bị cắt theo quyền: số ngày được xem và mốc được mời.

### Phiếu đi khám — `/app/history/report`

- Vào từ nút **Phiếu đi khám** ở header Lịch sử, giữ nguyên khoảng `from`/`to` đang xem. Phiếu 1 trang A4: hồ sơ, kỳ báo cáo, số mẫu, độ phủ, nhịp tim TB/thấp/cao, tổng bước, khoảng thiếu, số lần ngã/SOS và 3–5 **điểm chú ý** kèm ngày.
- Chỉ nêu số liệu, có câu “không phải kết luận y khoa”; dữ liệu tổng hợp mang nhãn **Dữ liệu mô phỏng**. Nút **In / Lưu PDF** dùng hộp thoại in của trình duyệt; khi in ẩn rail/topbar/nút, nền trắng, không cắt nội dung.
- Quyền và cửa sổ chia sẻ do server chốt (`canViewMeasurements`, `sharedFrom`/`historyDays`); thiếu quyền hiện thông báo nghiệp vụ và không gọi dữ liệu.

### Gia đình — `/app/subjects`

- H1 “Gia đình”. Mỗi người một khung, ghi vai trò và quyền bằng chữ. Ba ô nói luôn tình hình: **Sức khỏe** (nhịp tim gần nhất, lúc nào), **Người xem cùng** (tên hoặc số người; người thân thấy **Quyền của tôi**: đang được gì và xin thêm gì), **Vòng đeo** (kết nối, pin). Không được xem số đo thì ô ghi “Bạn chưa được xem”.
- **Chỉ theo dõi một người (v25):** hiện thẳng ba khung Vòng đeo, Người xem cùng, Liên hệ khẩn cấp thay cho ba ô dẫn đường. Từ hai người thì dùng ba ô gọn.
- **Vùng nguy hiểm:** “Lưu trữ hồ sơ” và “Yêu cầu xóa dữ liệu”, cả hai yêu cầu nhập lại tên hồ sơ. Lưu trữ nói rõ thu hồi chia sẻ nhưng **không xóa** số đo/cảnh báo; yêu cầu xóa trả trạng thái “đã ghi nhận”, không hứa xóa ngay.

### Lịch nhắc — `/app/care`

- **v25:** một trang, không tab. Bên trái là việc hôm nay và lịch đã đặt (cùng dáng hàng); bên phải là kết quả 7/30 ngày và **Nhắc tự động**. Gạt công tắc là lưu ngay với giờ mặc định, bấm **Đổi** mới mở cài đặt.
- Chưa có lịch nào: chọn Uống thuốc, Đo huyết áp, Đi bộ hoặc Uống nước để điền sẵn tên và giờ, xem lại rồi mới lưu. Không gợi ý thuốc hay liều.

- Mục riêng trên thanh điều hướng; thẻ **Nhắc hôm nay** trên Hôm nay là lối tắt (tối đa 3 việc chưa đánh dấu).
- Chủ hồ sơ tạo/sửa/xoá lịch: loại (Thuốc/Sinh hoạt/Đo chỉ số/Khác), tiêu đề, ghi chú, 1–6 giờ, thứ trong tuần, khoảng ngày, bật/tắt. Người thân có `canViewMeasurements` xem và đánh dấu **Đã thực hiện/Bỏ qua/Hoàn tác**, không sửa lịch.
- Thẻ nhắc trên Hôm nay và trang Nhắc chăm sóc đều ghi “Chỉ là nhắc việc bạn tự đặt, không thay tư vấn y tế.”; không có gợi ý liều hay nội dung chẩn đoán. Đây là phần web của FR-15; thiết bị chưa rung/kêu và chưa gửi xác nhận ngược.

### Người xem cùng — `/app/subjects/:id/share`

- Chỉ chủ hồ sơ mở được; trang xác minh quyền **trước** khi gọi API lời mời/liên kết chia sẻ.
- Mời người thân bằng email với các quyền độc lập (xem số đo + số ngày lịch sử, nhận cảnh báo, xác nhận, đóng, xem AI) và hạn lời mời. `acceptUrl`/token chỉ hiện **một lần** ngay sau khi tạo, có nút ẩn và cảnh báo không xem lại được.
- Danh sách người nhận ghi rõ quyền bằng chữ; thu hồi có xác nhận đúng người và cảnh báo bản CSV đã tải không thu hồi được.
- **Liên hệ khẩn cấp:** tối đa 5, chọn một liên hệ chính; chủ hồ sơ thêm/sửa/xóa, caregiver có quyền nhận cảnh báo chỉ đọc.

### Trợ lý — `/app/assistant`

- **Lịch sử trò chuyện (v25):** cột bên trái liệt kê các cuộc theo ngày; màn hẹp mở bằng nút **Lịch sử**. Địa chỉ `?c=` giữ đúng cuộc khi tải lại. Mở cuộc cũ nói tiếp được, kể cả lịch đang nói dở. Xóa từng cuộc, có hỏi lại. Chỉ người hỏi xem được.
- Lịch được đề xuất có nút **Tạo lịch này**, chưa bấm thì chưa lưu.
- Câu nói rõ việc và giờ (“nhắc uống nước lúc 9 giờ sáng mỗi ngày”) được máy chủ hiểu ngay bằng luật (`simple-reminder.ts`), không gọi AI nên vẫn chạy khi dịch vụ AI hỏng. Còn một chữ lạ, một con số thừa hay một điều kiện thì chuyển cho AI.
- Mỗi câu trả lời về số liệu mang badge nguồn (**AI** hoặc **Tóm tắt theo mẫu**), nhãn “Dữ liệu mô phỏng” khi số liệu là tổng hợp, và danh sách nguồn kèm thời điểm. Thiếu quyền xem số đo thì khóa gửi; đổi hồ sơ thì mở cuộc mới.
- Một khung trò chuyện cao hết màn. Web đoán câu là hỏi hay đặt lịch (`features/assistant/intent.ts`); máy chủ vẫn kiểm quyền và nội dung.
- Nút **mic** dùng nhận giọng nói của trình duyệt (Chrome, Edge gửi âm thanh tới hãng trình duyệt); chữ vào ô nhập, người dùng tự bấm Gửi. Trình duyệt không hỗ trợ thì ẩn nút.
- Nút **ảnh** đọc chữ trên đơn thuốc ngay trên máy bằng Tesseract; ảnh không gửi đi. Web bỏ dòng tên, tuổi, địa chỉ, chẩn đoán rồi đưa chữ vào ô nhập để xem lại. Kết quả luôn là đề xuất.
- Hỏi cách chăm sóc (phòng ngã, vừa bị ngã, nghi đột quỵ, đau ngực, quên thuốc, đo huyết áp…) thì hiện thẻ hướng dẫn: khi nào gọi 115 kèm nút gọi, các bước, điều nên tránh, liên kết nguồn. Không có hướng dẫn thì nói thẳng là chưa có.
- Câu trả lời mới luôn cuộn về dòng đầu, để câu gọi 115 không bị khuất trên điện thoại.
- Câu hỏi về nhịp tim kèm biểu đồ của đúng khoảng được hỏi. Câu nhắc “không thay bác sĩ” đứng một lần dưới ô nhập.
- Chạm câu hỏi ở trang khác thì gửi luôn; mở bằng đường dẫn `?q=` thì chỉ điền sẵn. Câu đặt lịch không bao giờ tự gửi.

### Vòng đeo — `/app/devices`

- Trạng thái kết nối, lần nhận dữ liệu cuối, pin (khi có); nhịp tim chỉ hiện khi có quyền xem số đo.
- Chủ hồ sơ gắn vòng bằng QR, Bluetooth hoặc mã dùng một lần, và tháo ra (có xác nhận). Gắn thành công **không** hứa vòng đã kết nối.
- **Cần sửa** nằm ngay dưới vòng đeo. **Báo hỏng** chỉ hỏi vòng đeo bị gì; vòng mất kết nối hoặc pin yếu thì chọn sẵn, kèm một cách thử trước khi gửi. Hỏi thêm vòng nào khi có nhiều vòng. Đánh dấu **Đã sửa xong** phải ghi đã làm gì; người khác vừa làm xong thì báo và cho tải lại. Người thân chỉ xem.
- Việc của vòng đeo chưa gắn với ai nằm ở Quản trị › Vòng đeo, không có thì ẩn.

### Tài khoản — `/app/settings`

- Khung trái: Tên của bạn, Mật khẩu, Mã khôi phục, Thông báo, Chữ lớn, mỗi mục một dòng nói tình trạng và một nút; form chỉ mở khi bấm. Khung phải: **Máy đang đăng nhập**.
- Máy đang dùng đứng đầu. Mỗi máy có tên như “Chrome trên Windows” để nhận ra máy lạ; phiên tạo trước bản này ghi “Máy khác”. Máy chủ chỉ lưu tên trình duyệt và hệ điều hành, không lưu chuỗi User-Agent. Đăng xuất từng máy hoặc mọi máy khác, có hỏi lại. Đổi mật khẩu giữ máy này và đăng xuất máy khác.
- Trang này không hiện dữ liệu sức khỏe.

### Quản trị — `/app/admin`

- Năm mục: Tổng quan, Người dùng, Vòng đeo, Cài đặt, Nhật ký. Chỉ tài khoản admin mở được; không hiện dữ liệu sức khỏe.
- **Tổng quan:** năm số, ba số đầu là việc cần xem (cảnh báo chưa đóng, yêu cầu sửa chữa, vòng đeo mất kết nối) và đổi màu khi khác 0. Bên dưới là việc chạy nền, gửi thông báo, dọn dữ liệu cũ, đều chỉ đọc.
- **Người dùng:** tìm theo email hoặc tên, tạm khóa hoặc kích hoạt lại; tạm khóa phải ghi lý do, thu hồi phiên và đóng stream.
- **Vòng đeo:** thêm vòng, tạo mã gắn (khóa khi đang có người đeo), đổi khóa có xác nhận. Mã và khóa chỉ hiện **một lần**.
- **Cài đặt:** giá trị của policy `device_runtime`. Bấm **Kiểm tra** rồi mới **Áp dụng** được; web vẫn gửi `expectedVersion` và `previewDigest`, chỉ không in ra màn hình. Có người đổi trước thì mời tải lại.
- **Nhật ký:** lọc bằng ô chọn tên việc tiếng Việt và người thực hiện, đổi là lọc ngay. Mã gốc và dữ liệu JSON nằm trong **Xem chi tiết**.

### Bảng theo dõi (Studio) — `/app/studio`

- **Đi vào từ cuối trang Sức khỏe**; không có mục riêng trong menu. Khi mở, mục Sức khỏe sáng và đường dẫn đầu trang quay về Sức khỏe.
- `/app/studio`: các bảng đã tạo; tạo bảng chỉ cần tên và ai xem được. `key` do web sinh từ tên, kèm đuôi ngẫu nhiên.
- `/app/studio/:id`: bên trái là các khung (tên, loại, lựa chọn của loại đó), bên phải là xem trước và **Công bố**. Xem trước tự tải theo bản đã lưu và người đang chọn. Còn phần chưa lưu thì khóa Công bố. **Dùng lại** một bản cũ tạo bản công bố **mới**, không sửa lịch sử.
- Lựa chọn của khung khớp `WIDGET_OPTION_SPECS` ở máy chủ; đổi loại khung thì bỏ lựa chọn của loại cũ. `refreshSeconds` không có trên giao diện vì chưa có tác dụng.
- `/app/studio/:id/data`: số đo theo bản đã công bố, tôn trọng quyền và mốc chia sẻ; có nhãn “Dữ liệu mô phỏng” khi nguồn là tổng hợp.

### 404 trong khung — `/app/*`

- `EmptyState` “Không tìm thấy trang” với đường về tổng quan; nav, menu tài khoản và banner vẫn hoạt động vì nằm trong shell.

## Dữ liệu mô phỏng hiển thị ở đâu

Dữ liệu telemetry trong demo là tổng hợp (`source=simulator`), không phải đo từ người thật. Máy chủ nhận ra bộ giả lập qua `firmware_version` có đuôi `-sim`. Nhãn “Dữ liệu mô phỏng” chỉ nằm ở nơi có số đo giả lập: Hôm nay, Sức khỏe, phiếu đi khám, câu trả lời của trợ lý và Bảng theo dõi. Trang chưa có số đo (trang chủ, đăng nhập, đăng ký, lời mời, 404) không gắn nhãn; khung xem trước ghi “Hình minh họa”. Không dùng tên hoặc ảnh bệnh nhân thật trong demo.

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
| Candidate thiếu kết quả | “Mất liên lạc” trong tab Cần xử lý, có gửi thông báo; không nói là đã ngã và không tự chuyển thành an toàn |
| Cảnh báo bắt đầu trước mốc chia sẻ | Hiển thị trạng thái an toàn hiện tại kèm ghi chú “Bắt đầu trước khi bạn được chia sẻ quyền”; không lộ lịch sử trước mốc |
| Kênh thông báo lỗi | Hộp cảnh báo vẫn lưu; badge cảnh báo đang mở và banner thông báo mới là tín hiệu trong ứng dụng, chưa hiển thị trạng thái gửi/đang thử/hết lượt của kênh ngoài |
| Không được chia sẻ số đo | Sức khỏe/Lịch sử hiện “Chủ hồ sơ không chia sẻ số đo”; cảnh báo vẫn hiển thị nếu có `canReceiveAlerts`; không hiện số 0 giả |
| AI lỗi hoặc bị tắt | Chỉ số và cảnh báo vẫn dùng được; cung cấp tóm tắt theo mẫu nếu đủ dữ liệu |

## Dễ sử dụng và quyền riêng tư

Nút hủy/SOS trên thiết bị cần thao tác dễ phân biệt. Giao diện dùng chữ rõ, nhãn có nghĩa, không dùng màu là tín hiệu duy nhất, điều hướng bàn phím và bố cục thích ứng. Cần thử nhiệm vụ thực tế để kết luận phù hợp với người cao tuổi; không coi thiết kế đẹp là bằng chứng sử dụng tốt.

Thông báo ở màn hình khóa chỉ chứa nội dung tối thiểu theo lựa chọn chia sẻ, không đưa toàn bộ chỉ số sức khỏe. Từ v15, quyền thông báo chỉ được xin khi người dùng bấm bật ở Tài khoản; trang Cảnh báo nói rõ máy này đã bật hay chưa. Đã kiểm nhận được khi rời ứng dụng trên Chrome cho Windows; chưa kiểm trên điện thoại và trình duyệt khác.

## Bằng chứng giao diện

Ảnh v13 ngày 27/12/2026 nằm ở `reports/qa/evidence/v13-redesign/` (trang chủ, Hôm nay, Lịch nhắc, Trợ lý; `truoc-hom-nay.png` là bản trước). Các ảnh v7 dưới đây chỉ còn giá trị lịch sử.

Ảnh và số đo hành vi do từng lane chụp trên web đang chạy với API cục bộ + seed demo, lưu **trong repo** để người khác kiểm lại:

| Nhóm màn | Thư mục | Nội dung |
| --- | --- | --- |
| Khung, công khai, tài khoản, Người thân, Thiết bị | `reports/qa/evidence/v7-foundation/` | ảnh 1280×900, 390×844, 360×740, chữ lớn; `shell-behavior.json` (nav active, context trên H1, menu tài khoản không có Studio); `css-ledger.md` |
| Công khai, đăng nhập/đăng ký, lời mời, 404 | `reports/qa/evidence/v7-p/` | ảnh guest/đã đăng nhập/lỗi trường/token lời mời sai; `states.json` |
| Hôm nay, Cảnh báo, hộp thông báo, chi tiết cảnh báo, trợ lý | `reports/qa/evidence/v7-c/` | ảnh 4 cỡ; `behaviour.json` (tab inbox, mark-read, URL sau reload) |
| Sức khỏe, Lịch sử đo | `reports/qa/evidence/v7-h/` | ảnh 24 giờ/30 ngày, 4 cỡ chữ |
| Người thân, Chia sẻ và liên hệ, Thiết bị, Công việc, Tài khoản | `reports/qa/evidence/v7-r/` | ảnh 4 cỡ + ảnh trạng thái xác nhận/thu hồi/tạo form |
| Quản trị, Studio | `reports/qa/evidence/v7-a/` | ảnh 5 tab quản trị và 3 trang Studio, 4 cỡ chữ |

Ảnh chứng minh bố cục tại thời điểm chụp, **không** thay cho kiểm khả dụng với người cao tuổi/người chăm sóc thật, kiểm Firefox/WebKit, thiết bị thật hay AI provider thật.

## Lịch sử giao diện trước v7

Các vòng v2 (thêm cài đặt tài khoản, xu hướng, liên hệ khẩn cấp), v3 (trợ lý là trung tâm) và v4 (IA đơn giản, nav 4 mục có menu “Thêm”) đã bị **v7 thay thế**: v7 giữ nguyên nghiệp vụ nhưng thay nền tảng trình bày, bỏ menu “Thêm”, đưa **Sức khỏe** vào nav chính và trả hộp thông báo về đúng chỗ. Nhật ký thay đổi và bằng chứng của từng vòng nằm ở [chương 14](14-ke-hoach-trien-khai-phan-mem.md), không lặp lại ở đây.

## Phần chỉ là mô phỏng hoặc chưa có

- Toàn bộ telemetry/nhịp tim/bước chân trong demo là dữ liệu tổng hợp, không phải đo từ người thật.
- Chưa có firmware ESP32, thiết bị lắp thật hay số liệu độ chính xác té ngã (sơ đồ nối dây đề xuất ở `hardware/schematics`); các màn hình cảnh báo chỉ phản ánh sự kiện do simulator gửi.
- Không có ứng dụng native. Khi chưa bật thông báo đẩy, cảnh báo chỉ cập nhật lúc trang đang mở và còn kết nối.
- Không có dịch vụ AI mặc định; khi chưa cấu hình provider, trợ lý trả tóm tắt theo mẫu và ghi rõ là fallback.
- Không có xóa cứng; retention mới ở backend (có API preview chỉ đọc) và chưa có màn hình cấu hình, không có màn hình xem vùng cách ly ingest, không có form tạo thiết bị trong quản trị, không có báo cáo PDF (đã đưa vào kế hoạch mở rộng `FR-16`, chưa triển khai) và chưa có kiểm khả dụng với người cao tuổi.
