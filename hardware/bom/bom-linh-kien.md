# Danh sách linh kiện phần cứng mua một lần (BOM ứng viên + Giá tham khảo 06/12/2026)

**Trạng thái tài liệu:** Danh sách **mua một lần trọn gói** (cập nhật ngày 06/12/2026) kèm **giá tham khảo tra cứu trực tuyến tại Việt Nam** (Thegioiic, HShop, Nshop, xưởng in 3D VN, Shopee) và **mô hình render 3D + hướng dẫn xếp tầng/đi dây gọn**. **Chưa có hóa đơn mua thực tế, chưa có số đo dòng/thời lượng pin hoặc độ chính xác phát hiện ngã trên phần cứng thật.**

- **Bản PDF đầy đủ để in / mang đi mua (6 trang, kèm 3 ảnh render 3D, mặt cắt xếp tầng & sơ đồ đi dây màu):** [Heart-IoT-BOM-va-Mo-Hinh-Phan-Cung.pdf](Heart-IoT-BOM-va-Mo-Hinh-Phan-Cung.pdf)
- **Bảng tính theo dõi báo giá & hóa đơn thực tế (CSV UTF-8 mở bằng Excel):** [bom-linh-kien.csv](bom-linh-kien.csv)
- **Ảnh render mô hình 3D hoàn chỉnh:** [Tổng thể + Đế sạc](../enclosure/render-01-thiet-bi-va-de-sac.jpg) · [Tỷ lệ đeo cổ tay thực tế](../enclosure/render-02-deo-co-tay-thuc-te.jpg) · [Tách lớp lắp ráp 3 tầng](../enclosure/render-03-tach-lop-lap-rap.jpg)

> **Quy ước trung thực (`AGENTS.md` & `docs/05`):** Cột giá tham khảo được tổng hợp từ giá niêm yết trực tuyến ngày 06/12/2026 (chưa gồm phí ship ~30.000–60.000đ và có thể biến động theo tồn kho/khuyến mãi lúc mua). Cột **giá mua thực tế** trong CSV vẫn giữ trạng thái `Chưa mua` cho đến khi bạn chốt đơn; hạng mục chưa xác minh nguồn giá ghi rõ `Chưa xác minh` (không đặt `0`).

---

## 1. Tóm tắt ngân sách toàn dự án (tham khảo 06/12/2026)

| Gói ngân sách / Hạng mục | Nội dung chính | Thấp nhất | Trung bình | Cao nhất |
| --- | --- | ---: | ---: | ---: |
| **A. Gói Chính — Mua 1 lần (Khuyên dùng)** | Đủ 100% từ test bàn đến đóng vỏ đeo hoàn chỉnh + đế sạc nam châm + **dự phòng 1 bộ MCU/PPG/IMU/Pin** + `INA219` đo dòng | 875.356 đ | **1.090.000 đ** | 1.361.544 đ |
| **B. Gói Tiết kiệm (Tối giản chi phí)** | Đổi 2× `XIAO ESP32C3` → 1× `ESP32-C3 SuperMini` + 1× `TP4056`; mua đúng 1 cái cảm biến/pin (không có đồ dự phòng; vỏ dày thêm ~2–3 mm) | 481.636 đ | **658.000 đ** | 884.272 đ |
| **C. Tùy chọn: Dụng cụ đo & hàn** | Chỉ mua nếu chưa có sẵn: Đồng hồ vạn năng `DT-830B`/`XL830L` + Tay hàn chỉnh nhiệt 60W `NO.907` *(chưa gồm thiếc/nhựa thông)* | 286.140 đ | **306.160 đ** | 322.620 đ |
| **D. Tùy chọn nâng cao: Ngoài nhà 4G + GPS (`FR-19`)** | 2 module lõi `SIMCom A7670C/A7680C` + GPS `ATGM336H`/`NEO-M8N` *(tách thiết bị riêng, chưa gồm pin xả ≥2C & SIM 4G)* | 486.780 đ | **685.000 đ** | 1.047.660 đ |

### Hạng mục CHỦ ĐỘNG KHÔNG MUA cho thân đeo (ràng buộc 18/11/2026)
- **Không mua màn hình OLED/TFT lớn, không mua loa phát giọng nói, không mua micro đàm thoại** cho thân đeo để giữ thiết bị nhỏ gọn, nhẹ tay cho người cao tuổi (trợ lý AI xử lý ở server và web).

---

## 2. Gói Chính — Mua một lần trọn bộ (`M-01` → `M-13`)

| Mã | Linh kiện ứng viên & mã gợi ý | SL | Truy vết | Khoảng đơn giá (VNĐ) | Đơn giá TB | Thành tiền TB | Nguồn tham khảo (06/12/2026) | Lưu ý kỹ thuật khi mua |
| --- | --- | --- | --- | ---: | ---: | ---: | --- | --- |
| `M-01` | **Seeed Studio XIAO ESP32C3** (21×17.5×3.5 mm, sẵn mạch sạc LiPo 1S + anten Wi-Fi) | 2 cái | Lõi MCU | 170.000–189.000 | 180.000 đ | **360.000 đ** | HShop.vn · [Wiki](https://wiki.seeedstudio.com/XIAO_ESP32C3/) | 1 lắp mạch + 1 dự phòng. Logic GPIO 3.3V (không đưa 5V vào GPIO). |
| `M-02` | **Module cảm biến nhịp tim PPG MAX30102** (bản gọn ~14×14 hoặc 18.5×14 mm, I2C `0x57`) | 2 cái | `FR-04`, `FR-18` | 34.000–48.232 | 40.000 đ | **80.000 đ** | Thegioiic / Nshop · [Datasheet](https://www.analog.com/en/products/max30102.html) | Kiểm lỗi pull-up I2C 1.8V trên một số board rẻ; đo áp SDA/SCL trước khi chạy. |
| `M-03` | **Module IMU 6 trục GY-BMI160** *(hoặc `LSM6DS3`; thay thế `MPU-6050`: 67–85k)* | 2 cái | `FR-04`, `FR-06` | 38.760–43.000 | 41.000 đ | **82.000 đ** | Thegioiic · [LSM6DSO](https://www.st.com/content/st_com/en/products/mems-and-sensors/inemo-inertial-modules/lsm6dso.html) | Nhỏ (~13×18 mm), ít nhiễu hơn MPU-6050, địa chỉ I2C không trùng `0x57`. |
| `M-04` | **Pin LiPo 1S 3.7V 400 mAh có sẵn mạch bảo vệ PCM** (`502535` hoặc `602035`) | 2 viên | `FR-08` | 15.960–41.040 | 29.000 đ | **58.000 đ** | Thegioiic | Tuyệt đối không dùng cell trần không PCM; đo cực `+`/`−` trước khi hàn. |
| `M-05` | **Bộ nút nhấn SOS đỏ (12×12 mm) & Nút Hủy/Xác nhận xanh (6×6 / 12×12 mm)** | 1 bộ (10 cái) | `FR-06`, `FR-09`, `FR-15` | 6.000–15.000 | 10.000 đ | **10.000 đ** | Thegioiic / Nshop | Tách màu và vị trí hoàn toàn để người cao tuổi không bấm nhầm SOS. |
| `M-06` | **Động cơ rung mini dạng đồng xu ERM 3V cỡ 1027** (Ø10×2.7 mm, sẵn dây) | 3 cái | `FR-06`, `FR-15`, `FR-18` | 5.000–7.000 | 6.000 đ | **18.000 đ** | Thegioiic / Thị trường | Mua 3 cái vì dây mảnh dễ đứt lúc thử; bắt buộc lái qua transistor `M-08`. |
| `M-07` | **Còi bíp thụ động mini Passive Buzzer 9056 (Ø9×4.2 mm) / 1208** | 3 cái | `FR-06`, `FR-09`, `FR-15`, `FR-18` | 2.850–10.000 | 4.000 đ | **12.000 đ** | Thegioiic / Nshop | Passive buzzer cho phép lập trình 3 âm điệu tách biệt (nhắc thuốc / tìm máy / SOS). |
| `M-08` | **Combo lái tải, đo % pin & lọc nhiễu:** `2N2222A` (×10), `1N4148` (×10), điện trở (`220Ω`, `1kΩ`, `4.7kΩ`, `10kΩ`, `100kΩ 1%`), tụ `0.1µF` & `100µF/16V`, LED 3 mm | 1 combo | Bảo vệ & `FR-08` | 15.000–30.000 | 25.000 đ | **25.000 đ** | Thegioiic / Nshop | Lái motor/buzzer an toàn; 2 trở `100kΩ 1%` + tụ `0.1µF` đo % pin trên chân `D1`. |
| `M-09` | **Công tắc trượt nguồn mini SS12D00** (3 chân xuyên lỗ) | 5 cái | An toàn nguồn | 570–3.000 | 1.600 đ | **8.000 đ** | Thegioiic / Nshop | Lắp nối tiếp trên dây `BAT+` để ngắt hẳn pin khi lưu kho/bảo trì. |
| `M-10` | **Cụm đế sạc nam châm (`FR-18`):** 2 cặp đầu nối nam châm Pogo Pin 2 chân + 2 mạch USB-C cái / `TP4056` dự phòng | 1 cụm | `FR-18` | 40.000–120.000 | 76.000 đ | **76.000 đ** | Shopee / HShop / Nshop | Kiểm cực nam châm chống đặt ngược; đặt 1 tay lên đế là tự hít sạc. |
| `M-11` | **Module đo dòng & điện áp I2C GY-INA219** (`0x40`) | 1 cái | Bằng chứng `docs/05` | 35.000–60.000 | 48.000 đ | **48.000 đ** | Thegioiic / Nshop · [Datasheet](https://www.ti.com/lit/ds/symlink/ina219.pdf) | Đo dòng mA trung bình và dòng đỉnh Wi-Fi để tính thời lượng pin trung thực. |
| `M-12` | **Vật tư test & đi dây gọn:** Breadboard 830 (×1), DuPont (2 vỉ), **Dây Silicone 30AWG (4m, 4 màu)**, Perfboard 2×8 (×2), Header (×2), Co nhiệt (2m), **Băng keo Kapton 10 mm (1 cuộn)**, Cáp USB-C data (×1) | 1 bộ | Lắp ráp gọn đẹp | 125.516–208.000 | 163.000 đ | **163.000 đ** | Thegioiic / Nshop / HShop | Dây Silicone 30AWG + Kapton giúp xếp gọn 3 tầng không bung mối hàn và chống chập. |
| `M-13` | **In 3D vỏ đeo + đế sạc (PLA/PETG) + Dây đồng hồ silicone 20 mm** + đệm xốp đen che sáng PPG | 1 bộ | `FR-04`, Cơ khí | 110.000–220.000 | 150.000 đ | **150.000 đ** | Xưởng in 3D VN / Shopee | Tận dụng xốp EVA đen mỏng làm vòng che sáng quanh mắt `MAX30102`. |
| — | **TỔNG GÓI CHÍNH (MUA 1 LẦN · ĐÃ CÓ DỰ PHÒNG)** | — | — | **875.356–1.361.544** | — | **1.090.000 đ** | *Chưa gồm phí ship ~30–60k* | Có thể giảm xuống **~658.000 đ** nếu đổi sang `ESP32-C3 SuperMini` + mua sát SL 1 bộ. |

---

## 3. Hạng mục Tùy chọn (chỉ mua khi cần)

| Mã | Nhóm | Linh kiện / Dụng cụ | SL | Khoảng giá (VNĐ) | Giá TB | Nguồn (06/12/2026) | Ghi chú |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| `T-01` | Dụng cụ | Đồng hồ vạn năng số (`Vinasemi DT-830B` / `XL830L`) | 1 cái | 64.980–101.460 | **85.000 đ** | Thegioiic | Bỏ qua nếu đã có sẵn hoặc mượn ở lab. |
| `T-02` | Dụng cụ | Tay hàn chỉnh nhiệt 60W (`Vinasemi NO.907`) | 1 cái | 221.160 | **221.160 đ** | Thegioiic | Chưa gồm cuộn thiếc hàn & nhựa thông mua kèm tùy nhu cầu. |
| `N-01` | Ngoài nhà (`FR-19`) | Module 4G LTE Cat-1 `SIMCom A7670C` / `A7680C` + anten LTE | 1 bộ | 313.500–698.820 | **420.000 đ** | Thegioiic / Nshop · [SIMCom](https://www.simcom.com/download/list-863-en.html) | Tách thiết bị riêng khi đi ngoài nhà; không mua module 2G (`SIM800L`). |
| `N-02` | Ngoài nhà (`FR-19`) | Module định vị GNSS (`ATGM336H` hoặc `u-blox NEO-M8N`) | 1 bộ | 173.280–348.840 | **265.000 đ** | Thegioiic / Nshop · [u-blox](https://www.u-blox.com/en/product/neo-m8-series) | UART 3.3V kèm anten gốm. |
| `N-03` | Ngoài nhà (`FR-19`) | Pin LiPo 1000–2000 mAh dòng xả ≥ 2C + Buck 3.8V–4.0V/3A + SIM 4G | 1 bộ | Chưa xác minh | Chưa xác minh | Tùy nhà mạng | Module 4G ăn dòng xung đỉnh ~2A, không cấp từ chân 3.3V ESP32. |

---

## 4. Độ gọn thực tế (~45 × 37 × 16 mm), Xếp 3 tầng & Hướng dẫn đi dây gọn đẹp

Xem hình render chi tiết, bản vẽ mặt cắt ngang và sơ đồ đi dây màu đầy đủ trong [Heart-IoT-BOM-va-Mo-Hinh-Phan-Cung.pdf](Heart-IoT-BOM-va-Mo-Hinh-Phan-Cung.pdf) (trang 4–6):

- **Bố trí 3 tầng kiểu "sandwich":**
  1. **Tầng đáy (`3.5 mm`):** Vỏ đáy + `MAX30102` úp mặt LED sát cửa sổ quang học (bọc vòng xốp đen EVA chặn ánh sáng ngang) + 2 chấu đồng Pogo Pin lệch tâm chống đặt ngược.
  2. **Tầng giữa (`5.2 mm` + vách ngăn & Kapton `1.0 mm`):** Pin phẳng `502535` (35×25×5 mm) dán cố định bằng băng dính 2 mặt mỏng (tuyệt đối không bắn keo nến nóng lên pin) nằm cạnh hốc gắn motor rung `1027` (Ø10×2.7 mm).
  3. **Tầng trên (`4.8 mm` + nắp trên `1.5 mm`):** `XIAO ESP32C3` (21×17.5 mm) đặt ngang cạnh `GY-BMI160` (13×18 mm, gắn cứng phẳng) + `Passive Buzzer 9056` + 2 nút Tactile (SOS đỏ lõm trên mặt, Hủy xanh bên hông).
- **Đề xuất gán chân tham chiếu cho `Seeed Studio XIAO ESP32C3` (tránh 3 chân strapping `D0/D8/D9`):**
  - `D4` (`GPIO6`) = `SDA`, `D5` (`GPIO7`) = `SCL` (bus I2C daisy-chain chung cho `MAX30102` + `GY-BMI160`).
  - `D1` (`GPIO3` / `ADC1_CH3`) = cầu phân áp đo % pin (`100kΩ 1%` + `100kΩ 1%` + tụ `0.1µF`, hoạt động ổn định khi bật Wi-Fi).
  - `D2` (`GPIO4`) = Nút SOS đỏ (active-low, deep-sleep wake); `D3` (`GPIO5`) = Nút Hủy/Xác nhận xanh (active-low).
  - `D7` (`GPIO20`) = PWM lái Motor rung qua `1kΩ` + `2N2222A` + diode `1N4148` + tụ `100µF`.
  - `D10` (`GPIO10`) = PWM lái Passive Buzzer qua `1kΩ` + `2N2222A`; `D6` (`GPIO21`) = LED trạng thái qua trở `330Ω`.
  - `BAT+`/`BAT−` (mặt đáy XIAO) = Pin LiPo 3.7V qua công tắc gạt `SS12D00`; `5V`/`GND` = 2 chấu sạc Pogo Pin đáy.
- **Quy tắc đi dây gọn đẹp:** Tháo bỏ toàn bộ header 2.54 mm khi đóng vỏ, hàn trực tiếp dây **Silicone 30AWG** theo 4 màu cố định (Đỏ nguồn, Đen GND, Vàng SDA, Xanh SCL/IO), gom bó dây men theo rãnh thành vỏ chừa dư 8–10 mm, gom transistor/điện trở lên mảnh Perfboard `12×18 mm` và bọc cách điện toàn bộ mặt lưng bằng băng keo chịu nhiệt **Kapton**.
