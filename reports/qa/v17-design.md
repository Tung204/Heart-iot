# Xem trước giao diện v17 — 27/12/2026

> Từ khi thêm [v18](v18-design.md), mở `http://localhost:5187/?design=v17` để xem lại v17. Địa chỉ không có tham số bên dưới mô tả lần kiểm thử ban đầu.

**Đang chờ người dùng duyệt.** [Xem 11 cặp ảnh máy tính và điện thoại](evidence/v17-design/index.html). Chạy `pnpm --filter @heart-iot/web dev:design` từ thư mục gốc, mở `http://localhost:5187`. Cần API cục bộ cổng 3000 với WEB_ORIGIN tương ứng và DB thử tổng hợp riêng. Ảnh tĩnh không cần API; preview chạy thật có thể ghi dữ liệu qua API, không dùng với dữ liệu thật.

## Phạm vi và căn cứ

- Dùng skill frontend-design và nguyên tắc phân cấp chữ, hành động chính trong NHS Service Manual: [Typography](https://service-manual.nhs.uk/design-system/styles/typography), [Buttons](https://service-manual.nhs.uk/design-system/components/buttons). Đây là tham khảo, không phải chứng nhận. Giữ Be Vietnam Pro tự host, nhãn tiếng Việt, chế độ chữ lớn, chú thích nguồn dữ liệu và giới hạn của cảnh báo.
- Điều kiện bật và [điểm nạp](../../frontend/src/main.tsx) giới hạn CSS, SVG tự vẽ và markup mới trong DEV mode design. Các lớp trình bày ở preview.css, welcome.css, workspace.css, features.css. Không sửa HTML sinh tự động hoặc phụ thuộc mới. Không bật khi chạy dev mặc định/build chính.
- Giữ component và thứ tự xử lý tín hiệu, thay cách nhóm số đo, lịch, điều hướng và tab. Không dựng kết quả giả hoặc trạng thái mới. 404 trong app dùng tiêu đề H1 ở bản duyệt. Không đổi API, nguồn số đo, phân quyền, job, nghiệp vụ trợ lý, cấu hình Studio hay xuất CSV. CSS chỉ cho screen, không đổi mẫu in.
- Stack tại workspace: React 19.3.1, Vite 8.3.8, Playwright 1.65.1. Đã tra tài liệu gốc qua Context7 về conditional JSX, mode/DEV và viewport (nguồn gần phiên bản gồm Vite 8.3.5, Playwright 1.65.2, React hiện hành). Đối chiếu runtime bằng build và browser.

## Bằng chứng và giới hạn

- Không có script lint web. Typecheck, build web đạt. Kiểm bundle: không có CSS preview, hình family hay cờ data-design. Vitest tuần tự cho LandingPage, router, TodayPage: **31/31** mặc định và **31/31** ở mode design, cùng nhóm test, không cộng dồn.
- Chromium, Vite DEV, API thật + PGlite seed tổng hợp. Khách: trang chủ, đăng nhập, đăng ký, 404. Chủ hồ sơ: Hôm nay, cảnh báo, chi tiết, hộp thông báo, tổng quan, lịch sử, phiếu khám, lịch nhắc, hồ sơ, chia sẻ, thiết bị, trợ lý đặt lịch/hỏi dữ liệu, công việc, tài khoản, Studio danh sách, 404. Admin: 5 tab. Mỗi trạng thái đo ở 1366/390/320 px chữ thường và 1024/360 px chữ lớn (đặt data-text-size). **130/130** trường hợp có một H1, chiều rộng trang không vượt viewport và không có nhãn giờ trục ngày bị bẻ dòng. Phát hiện và sửa lỗi trục 24:00, cột số đo và phiên đăng nhập khi chữ lớn. Ảnh lưu chỉ là vùng nhìn đầu trang ở 1366×900 và 390×844.
- Kiểm riêng viewport 390 px: mở menu tài khoản, bật chữ lớn, đóng bằng Escape, sang Cảnh báo rồi Trợ lý, chuyển Hỏi dữ liệu và thấy ô nhập. Không gửi yêu cầu AI, không gọi điện, không thay đổi cảnh báo.
- Chưa kiểm mọi trạng thái, link mời hợp lệ, trình sửa/chi tiết Studio, Firefox/WebKit, thiết bị thật, đọc màn hình, bản in hay nghiệm thu với người dùng. Không kết luận đạt WCAG hoặc đủ điều kiện phát hành. Bước tiếp theo: duyệt bản xem trước trước khi đổi giao diện mặc định.
