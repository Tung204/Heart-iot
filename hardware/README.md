# Hồ sơ phần cứng

Nơi lưu BOM được xác minh, sơ đồ mạch/pin mapping, thiết kế vỏ và bằng chứng đo nguồn/tín hiệu. **Bản hiện hành là danh sách linh kiện bản 2, kiểm tra ngày 23/12/2026. Chưa mua linh kiện, chưa có file CAD/STL hay sơ đồ nguyên lý, chưa có hóa đơn hay kết quả đo nguồn/cảm biến trên phần cứng thật.**

Bản hiện hành (23/12/2026):

- [Heart-IoT-Linh-kien-phan-cung-v2.pdf](bom/Heart-IoT-Linh-kien-phan-cung-v2.pdf): danh sách mua theo mức Bắt buộc, Đánh giá, Tùy chọn và Giai đoạn sau; sơ đồ khối và gán chân đề xuất; bước kiểm khi nhận hàng; 15 điểm sửa so với bản 06/12/2026; nguồn thông số đã đối chiếu. Không ghi giá tham khảo.
- [bom-linh-kien-v2.csv](bom/bom-linh-kien-v2.csv): nguồn dữ liệu của PDF, UTF-8 có BOM. Khi đã mua, điền `Tien_thuc_tra_VND`, `Noi_mua`, `Ngay_mua` và `Trang_thai`, rồi sinh lại PDF bằng `node tools/hardware/build-bom-pdf.mjs` tại gốc repository sau khi chạy `pnpm install` (script dùng Chromium của Playwright trong `frontend` và font Be Vietnam Pro là devDependency ở `package.json` gốc; thiếu font thì script dừng thay vì đổi sang font hệ thống). Thêm `--check` để chỉ kiểm CSV. Nếu sửa bằng Excel, lưu lại dạng "CSV UTF-8".

Bản 06/12/2026 (PDF, bảng md/csv và 3 ảnh minh họa trong `enclosure/`) đã gỡ khỏi thư mục ngày 23/12/2026 theo quyết định của người dùng, sau khi được lưu một lần trong lịch sử git (commit `3879a7d`). Các điểm sai và thiếu của bản đó được liệt kê ở mục 04 của bản 2; giá tham khảo trong bản đó không kèm link sản phẩm, ảnh là ảnh minh họa chứ không phải file CAD.

**Sơ đồ nối dây đề xuất** trên breadboard ở [schematics](schematics/README.md), theo bảng gán chân của BOM bản 2.

Các ứng viên và trình tự khảo sát nằm ở [thiết kế phần cứng](../docs/05-phan-cung-va-firmware.md).

Khi có đầu ra, tổ chức theo `bom`, `schematics`, `enclosure` và `measurements`. BOM cần mã part/module cụ thể, số lượng, nguồn datasheet, nhà cung cấp, ngày/giá, điện áp và lý do chọn. Kết quả đo cần board/firmware/config/version và điều kiện thử.

Chưa có linh kiện thì ghi “chưa xác minh”; không điền giá 0 hoặc thông số định mức của một chip thành thông số cả module. Ảnh/video lớn lưu ở nơi chia sẻ phù hợp và dẫn link đã kiểm quyền; không đưa dữ liệu nhận diện người tham gia vào Git.
