# Sơ đồ nối dây

Bản lắp thử trên breadboard, theo bảng gán chân của BOM bản 2 ngày 23/12/2026. **Chưa lắp và chưa đo trên phần cứng thật.**

| File | Dùng để |
| --- | --- |
| `heart-iot-breadboard.fzz` | Mở và sửa bằng Fritzing. Linh kiện tự vẽ đã nằm sẵn trong file. |
| `so-do-fritzing.png` | Xem nhanh, chèn vào báo cáo. |
| `so-do-fritzing.html` | Bản có nhãn tiếng Việt, bảng chân và các điểm phải kiểm trước khi cấp điện. |
| `so-do-breadboard.svg` | Ảnh vector xuất từ Fritzing, chưa có nhãn. |
| `build_fritzing.py` | Sinh lại file `.fzz` khi đổi chân. |

Đổi chân: sửa `build()` và `EXPECTED` trong `build_fritzing.py`, rồi chạy `python hardware/schematics/build_fritzing.py`. Script dừng nếu dây nối không khớp danh sách net trong `EXPECTED`.

Kiểm ngày 27/12/2026: 19/19 net khớp; file mở và xuất SVG được bằng Fritzing CD-498 (0.9.4). Chỉ tab **Breadboard** được sắp xếp; tab Schematic và PCB chưa vẽ. Module INA219 chỉ gắn khi đo dòng nên không có trong hình.
