# Hồ sơ phần cứng

Nơi lưu BOM được xác minh, sơ đồ mạch/pin mapping, thiết kế vỏ và bằng chứng đo nguồn/tín hiệu. **Bản hiện hành là danh sách linh kiện bản 2, kiểm tra ngày 23/12/2026. Chưa mua linh kiện, chưa có file CAD/STL, chưa có hóa đơn hay kết quả đo nguồn/cảm biến trên phần cứng thật.**

Bản hiện hành (23/12/2026):

- [Heart-IoT-Linh-kien-phan-cung-v2.pdf](bom/Heart-IoT-Linh-kien-phan-cung-v2.pdf): danh sách mua theo mức Bắt buộc, Đánh giá, Tùy chọn và Giai đoạn sau; sơ đồ khối và gán chân đề xuất; bước kiểm khi nhận hàng; 15 điểm sửa so với bản 06/12/2026; nguồn thông số đã đối chiếu. Không ghi giá tham khảo.
- [bom-linh-kien-v2.csv](bom/bom-linh-kien-v2.csv): nguồn dữ liệu của PDF, UTF-8 có BOM. Khi đã mua, điền `Tien_thuc_tra_VND`, `Noi_mua`, `Ngay_mua` và `Trang_thai`, rồi sinh lại PDF bằng `node tools/hardware/build-bom-pdf.mjs` tại gốc repository sau khi chạy `pnpm install` (script dùng Chromium của Playwright trong `frontend` và font Be Vietnam Pro là devDependency ở `package.json` gốc; thiếu font thì script dừng thay vì đổi sang font hệ thống). Thêm `--check` để chỉ kiểm CSV. Nếu sửa bằng Excel, lưu lại dạng "CSV UTF-8".

Bản 06/12/2026, giữ để đối chiếu; các điểm sai và thiếu được liệt kê ở mục 04 của bản 2:

- [Heart-IoT-BOM-va-Mo-Hinh-Phan-Cung.pdf](bom/Heart-IoT-BOM-va-Mo-Hinh-Phan-Cung.pdf), [bom-linh-kien.md](bom/bom-linh-kien.md), [bom-linh-kien.csv](bom/bom-linh-kien.csv). Giá tham khảo trong các file này không kèm link sản phẩm nên chưa đối chiếu được.
- Ảnh minh họa, không phải file CAD: [render-01-thiet-bi-va-de-sac.jpg](enclosure/render-01-thiet-bi-va-de-sac.jpg), [render-02-deo-co-tay-thuc-te.jpg](enclosure/render-02-deo-co-tay-thuc-te.jpg), [render-03-tach-lop-lap-rap.jpg](enclosure/render-03-tach-lop-lap-rap.jpg).

Các ứng viên và trình tự khảo sát nằm ở [thiết kế phần cứng](../docs/05-phan-cung-va-firmware.md).

Khi có đầu ra, tổ chức theo `bom`, `schematics`, `enclosure` và `measurements`. BOM cần mã part/module cụ thể, số lượng, nguồn datasheet, nhà cung cấp, ngày/giá, điện áp và lý do chọn. Kết quả đo cần board/firmware/config/version và điều kiện thử.

Chưa có linh kiện thì ghi “chưa xác minh”; không điền giá 0 hoặc thông số định mức của một chip thành thông số cả module. Ảnh/video lớn lưu ở nơi chia sẻ phù hợp và dẫn link đã kiểm quyền; không đưa dữ liệu nhận diện người tham gia vào Git.
