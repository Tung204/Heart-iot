#!/usr/bin/env node
/**
 * Sinh PDF "Danh sách linh kiện hoàn thiện phần cứng" (bản 2) từ hardware/bom/bom-linh-kien-v2.csv.
 *
 * Chạy tại gốc repository (cần đã cài dependency của frontend vì dùng Chromium của Playwright):
 *   node tools/hardware/build-bom-pdf.mjs              ghi hardware/bom/Heart-IoT-Linh-kien-phan-cung-v2.pdf
 *   node tools/hardware/build-bom-pdf.mjs --check      chỉ kiểm CSV, không ghi file
 *   node tools/hardware/build-bom-pdf.mjs --html x.html  ghi thêm HTML trung gian để xem trước
 *
 * CSV là nguồn dữ liệu. Sửa CSV (Excel: lưu dạng "CSV UTF-8") rồi chạy lại. Script không tự điền
 * giá: cột Tien_thuc_tra_VND chỉ hiện trong PDF khi đã có số tiền thực trả.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CSV_PATH = join(repoRoot, 'hardware', 'bom', 'bom-linh-kien-v2.csv');
const PDF_PATH = join(repoRoot, 'hardware', 'bom', 'Heart-IoT-Linh-kien-phan-cung-v2.pdf');
/**
 * Font tiếng Việt của PDF: devDependency riêng ở package.json gốc
 * (`@fontsource/be-vietnam-pro`), không mượn dependency của frontend vì frontend
 * đổi font theo giao diện. Dùng font tĩnh để Chromium nhúng subset TrueType;
 * font biến thiên (variable) bị in thành Type3, file nặng và hiển thị kém hơn.
 */
const FONT_DIR = join(repoRoot, 'node_modules', '@fontsource', 'be-vietnam-pro');

/** Ngày đối chiếu nguồn và lập bản 2; chỉ đổi khi kiểm lại nguồn. */
const CHECKED_ON = '23/12/2026';
const PREVIOUS_VERSION = '06/12/2026';

const COLUMNS = [
  'Ma', 'Nhom', 'Muc_do', 'Linh_kien', 'Thong_so_chon_mua', 'SL_toi_thieu', 'SL_nen_mua', 'Don_vi',
  'Truy_vet', 'Vi_sao_can', 'Kiem_khi_nhan', 'Thay_the', 'Nguon', 'So_voi_ban_06_12',
  'Tien_thuc_tra_VND', 'Noi_mua', 'Ngay_mua', 'Trang_thai',
];

const PRIORITIES = {
  'Bắt buộc': { cls: 'req', note: 'Cần để lắp một vòng đeo chạy được.' },
  'Đánh giá': { cls: 'eval', note: 'Cần để có số đo làm bằng chứng (docs/05, docs/08).' },
  'Tùy chọn': { cls: 'opt', note: 'Chỉ mua khi chưa có hoặc khi cần.' },
  'Giai đoạn sau': { cls: 'later', note: 'Mở rộng ngoài nhà (FR-19, ưu tiên P2).' },
  'Việc cần làm': { cls: 'task', note: 'Không phải mua; làm trước khi đặt in vỏ.' },
};

const CHANGES = {
  'Mới': { cls: 'new', note: 'Dòng mới so với bản 06/12/2026.' },
  'Sửa': { cls: 'fix', note: 'Đã sửa hoặc làm rõ so với bản cũ.' },
  'Giữ': { cls: 'keep', note: 'Giữ như bản cũ.' },
};

const SOURCES = {
  S1: {
    title: 'Seeed Studio Wiki — XIAO ESP32C3 Getting Started',
    url: 'https://wiki.seeedstudio.com/XIAO_ESP32C3_Getting_Started/',
    facts: 'Kích thước 21 × 17,8 mm; sạc pin 380 mA (nhanh) / 40 mA (duy trì); kèm anten ngoài U.FL; đo pin bằng cầu chia 2 × 200 kΩ vào A0; cấp nguồn ngoài vào chân 5V phải qua diode; chân strapping GPIO2, GPIO8, GPIO9.',
  },
  S2: {
    title: 'Bosch Sensortec — BMI160 datasheet BST-BMI160-DS000 (rev 1.0, 25/11/2020)',
    url: 'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bmi160-ds000.pdf',
    facts: 'CHIP_ID (0x00) = 0xD1; VDD 1,71–3,6 V. Địa chỉ I2C 0x68 (SDO nối GND) hoặc 0x69 (SDO nối VDDIO) theo trả lời trên diễn đàn Bosch Sensortec.',
  },
  S3: {
    title: 'Analog Devices — MAX30102 datasheet',
    url: 'https://www.analog.com/media/en/technical-documentation/data-sheets/max30102.pdf',
    facts: 'PART_ID (0xFF) = 0x15; địa chỉ ghi/đọc 0xAE/0xAF (7 bit: 0x57); chip dùng 1,8 V và nguồn LED riêng. Trang analog.com không phản hồi lúc kiểm; đã đối chiếu qua bản datasheet lưu trên SparkFun và DigiKey.',
  },
  S4: {
    title: 'Texas Instruments — INA219 datasheet SBOS448G',
    url: 'https://www.ti.com/lit/ds/symlink/ina219.pdf',
    facts: 'Bước điện áp shunt 10 µV; thời gian chuyển đổi 84 µs (9 bit) đến 532 µs (12 bit); địa chỉ 1000000b (0x40) khi A0 = A1 = GND; điện áp bus 0–26 V.',
  },
  S5: {
    title: 'Espressif — ESP-IDF Sleep Modes (ESP32-C3)',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32c3/api-reference/system/sleep_modes.html',
    facts: 'GPIO0–GPIO5 là RTC IO, dùng được để đánh thức chip từ deep sleep.',
  },
  S6: {
    title: 'USB-IF — USB Type-C Cable and Connector Specification',
    url: 'https://www.usb.org/usb-type-cr-cable-and-connector-specification',
    facts: 'Thiết bị nhận nguồn đặt điện trở Rd 5,1 kΩ trên chân CC để nguồn USB-C cấp 5 V. Trang đặc tả của USB-IF có tồn tại; giá trị Rd nằm trong bản đặc tả, chưa mở lại trong lượt kiểm này.',
  },
};

const FINDINGS = [
  ['sai', 'M-03 ghi linh kiện Bosch BMI160 nhưng link datasheet trỏ chip ST LSM6DSO.', 'Sửa link về datasheet Bosch BMI160; thêm bước đọc CHIP_ID = 0xD1 khi nhận hàng.'],
  ['thieu', 'Đế sạc nối thẳng 5 V từ pogo vào chân 5V của XIAO. Seeed yêu cầu diode khi cấp nguồn ngoài vào chân này.', 'Thêm M-14: diode Schottky 1 A nối tiếp, anot phía đế.'],
  ['thieu', 'Module USB-C trên đế không nêu điện trở CC 5,1 kΩ; thiếu điện trở này thì củ sạc và cáp USB-C có thể không cấp 5 V.', 'M-10 ghi rõ yêu cầu; thêm bước đo CC xuống GND khi nhận.'],
  ['chuakiem', 'Ba ảnh trong hardware/enclosure được gọi là "render 3D" và "mô hình CAD tách lớp" nhưng repo không có file CAD hay STL.', 'Ghi ảnh là minh họa; thêm việc E-01 thiết kế CAD trước khi đặt in (M-13).'],
  ['chuakiem', 'Kích thước "khoảng 45 × 37 × 16 mm" và kết luận "rất gọn" chưa được kiểm bằng CAD hay linh kiện thật.', 'Coi là ước lượng; chốt kích thước sau E-01 với số đo bằng thước cặp.'],
  ['chuakiem', 'INA219 được ghi để "đo dòng đỉnh Wi-Fi". Với bước 10 µV trên shunt 0,1 Ω (khoảng 0,1 mA) và chuyển đổi 84–532 µs, module không đo được dòng ngủ cỡ µA hay xung ngắn.', 'M-11 ghi rõ giới hạn; thêm K-01 (tùy chọn) nếu cần đo dòng ngủ và xung.'],
  ['thieu', 'Không có thiết bị tham chiếu nhịp tim, trong khi docs/08 yêu cầu tính sai số so với tham chiếu.', 'Thêm K-02: đai ngực ECG hoặc máy kẹp ngón có công bố sai số.'],
  ['thieu', 'Không có vật tư thử va chạm và dụng cụ gắn thắt lưng cho bước khảo sát vị trí đeo trong docs/05.', 'Thêm K-03 (thảm xốp, vật thay thế) và K-04 (đai/kẹp thắt lưng).'],
  ['thieu', 'Còi điện từ được lái qua transistor nhưng chỉ motor có diode chống ngược.', 'M-07 và M-08: dùng 1N4148 song song cho cả còi.'],
  ['sai', 'Sơ đồ ghi LED qua điện trở 330 Ω nhưng bộ linh kiện chỉ có 220 Ω.', 'M-08 bổ sung 330 Ω.'],
  ['thieu', 'Hướng dẫn lắp dùng băng dính 2 mặt và xốp EVA nhưng BOM không có dòng riêng; thiếu thiếc, flux, thước cặp và chốt lò xo dây đeo.', 'Thêm M-15, M-16, T-03, T-05; M-13 ghi kèm chốt lò xo 20 mm.'],
  ['luuy', 'Công tắc mắc nối tiếp dây BAT+: khi gạt TẮT, mạch sạc của XIAO không nạp được pin.', 'M-09 ghi lưu ý vận hành: chỉ dùng làm công tắc cất giữ, để BẬT khi đặt lên đế.'],
  ['luuy', 'Đo pin: Seeed gợi ý cầu chia 2 × 200 kΩ vào A0 (GPIO2 là chân strapping); bản cũ dùng 2 × 100 kΩ vào D1.', 'Giữ D1 để tránh chân strapping, đổi sang 2 × 200 kΩ 1% như Seeed để giảm dòng rò; kiểm sai số ADC khi lắp.'],
  ['luuy', 'Motor được gán vào D7 (GPIO20, chân RX của UART0); bootloader dùng UART0 lúc khởi động.', 'Đề xuất motor ở D10, còi ở D7, LED ở D6; thêm 10 kΩ kéo xuống cực B của mỗi transistor.'],
  ['chuakiem', 'Giá tham khảo ngày 06/12/2026 không kèm link sản phẩm hay ảnh chụp nên không đối chiếu được.', 'Không chép sang bản 2 (AGENTS.md: không tự điền giá). Cột "Đã trả" để trống, điền khi mua thật.'],
];

const SEVERITY = {
  sai: 'Sai',
  thieu: 'Thiếu',
  chuakiem: 'Chưa kiểm',
  luuy: 'Lưu ý',
};

const KEY_CHANGES = [
  ['M-03', 'Sửa link datasheet IMU về đúng Bosch BMI160; thêm bước đọc CHIP_ID khi nhận hàng.'],
  ['M-14', 'Thêm diode Schottky cho đường sạc qua chân 5V theo yêu cầu của Seeed; module USB-C phải có điện trở CC 5,1 kΩ.'],
  ['E-01', 'Thêm việc thiết kế CAD: ảnh cũ chỉ là minh họa, repo chưa có file để in 3D.'],
  ['K-02', 'Thêm thiết bị tham chiếu nhịp tim, vật tư thử va chạm và kẹp thắt lưng để có số đo làm bằng chứng.'],
  ['M-11', 'Ghi rõ giới hạn của INA219: đo được dòng trung bình, không đo được dòng ngủ hay xung ngắn.'],
  ['Giá', 'Bỏ giá tham khảo không truy vết được; cột "Đã trả" để điền khi mua thật.'],
];

const PIN_MAP = [
  ['D1', 'GPIO3 · ADC1', 'Cầu chia áp pin 2 × 200 kΩ 1% + tụ 0,1 µF', 'Seeed gợi ý A0 (GPIO2) nhưng đó là chân strapping.'],
  ['D2', 'GPIO4 · RTC', 'Nút SOS nối GND, dùng kéo lên', 'Đánh thức được từ deep sleep (GPIO0–5).'],
  ['D3', 'GPIO5 · RTC', 'Nút Hủy/Xác nhận nối GND, dùng kéo lên', 'Như trên.'],
  ['D4', 'GPIO6', 'SDA: MAX30102 (0x57), BMI160 (0x68), INA219 (0x40, chỉ khi đo)', 'Kéo lên 3,3 V; thêm 4,7 kΩ nếu module chưa có.'],
  ['D5', 'GPIO7', 'SCL: cùng bus I2C', ''],
  ['D6', 'GPIO21 · U0TXD', 'LED trạng thái qua 330 Ω', 'LED có thể nháy lúc khởi động.'],
  ['D7', 'GPIO20 · U0RXD', 'Còi: 1 kΩ vào cực B NPN, 10 kΩ kéo xuống, 1N4148 song song còi', ''],
  ['D10', 'GPIO10', 'Motor: 1 kΩ vào cực B NPN, 10 kΩ kéo xuống, 1N4148 + 100 µF', 'Đổi chỗ với còi so với bản cũ.'],
  ['D0 · D8 · D9', 'GPIO2 · 8 · 9', 'Không dùng', 'Chân strapping; D9 là nút Boot.'],
  ['BAT+ / BAT−', '—', 'Pin LiPo qua công tắc M-09', 'Gạt TẮT thì pin không được sạc.'],
  ['5V / GND', '—', 'Pogo đế sạc qua diode Schottky M-14', 'Seeed: cấp nguồn ngoài vào chân 5V phải qua diode.'],
];

const RECEIVING = [
  ['XIAO ESP32C3', 'M-01', 'Xem có anten U.FL; cắm USB-C; nạp chương trình quét I2C.', 'Máy tính nhận cổng, nạp được.'],
  ['MAX30102', 'M-02', 'Đo điện áp SDA/SCL khi cấp nguồn; đọc thanh ghi 0xFF.', 'Kéo lên khoảng 3,3 V; PART_ID = 0x15.'],
  ['GY-BMI160', 'M-03', 'Quét địa chỉ I2C; đọc thanh ghi 0x00.', 'Trả lời ở 0x68 hoặc 0x69; CHIP_ID = 0xD1.'],
  ['Pin LiPo', 'M-04', 'Xem tấm PCM; đo điện áp; kiểm cực.', 'Có PCM, không phồng; ghi điện áp và kích thước thật.'],
  ['Module USB-C', 'M-10', 'Đo CC1 và CC2 xuống GND.', 'Khoảng 5,1 kΩ mỗi chân.'],
  ['Pogo nam châm', 'M-10', 'Thử hít hai chiều; đo thông mạch.', 'Chỉ hít một chiều, thông đúng cực.'],
  ['Motor và còi', 'M-06 · M-07', 'Chạy qua mạch NPN ở 3,3 V.', 'Motor rung; còi kêu bằng PWM, chỉ tách một tiếng khi cấp DC.'],
  ['INA219', 'M-11', 'Quét địa chỉ; đọc ký hiệu điện trở shunt.', 'Trả lời ở 0x40; ghi giá trị shunt thật.'],
  ['Công tắc', 'M-09', 'Đo thông/ngắt.', 'Ngắt hẳn khi gạt TẮT.'],
  ['Cáp USB-C', 'M-12', 'Nạp chương trình bằng cáp này.', 'Truyền dữ liệu được.'],
];

const BENCH_STEPS = [
  ['Thử trên breadboard', 'Quét I2C, đọc dữ liệu thô của MAX30102 và BMI160; ghi cấu hình và phiên bản driver.', 'docs/05, bước 1'],
  ['Đo dòng từng chế độ', 'Dùng INA219 đo lúc chờ, lúc đo, lúc gửi Wi-Fi, lúc rung và kêu. Ghi điều kiện đo; chưa ghi thời lượng pin khi chưa đo thời gian chạy thật.', 'docs/05, mục pin'],
  ['Nhịp tim so với tham chiếu', 'Phiên ngồi yên, căn thời gian với K-02; ghi tỷ lệ mất tín hiệu và điều kiện tiếp xúc.', 'docs/05 bước 2; docs/08'],
  ['Chuyển động và va chạm', 'Thu hoạt động thường ngày có nhãn ở cổ tay và thắt lưng (K-04); thử va chạm bằng vật thay thế (K-03), báo kết quả riêng.', 'docs/05 bước 3; docs/08'],
  ['Vỏ và lắp hoàn chỉnh', 'Đo kích thước thật, vẽ CAD (E-01), in thử, lắp khô, hàn dây 30 AWG, đóng vỏ rồi đo lại dòng và tín hiệu.', 'E-01, M-13'],
  ['Ghi lại chi phí', 'Điền số tiền thực trả, nơi mua, ngày mua vào bom-linh-kien-v2.csv; giữ hóa đơn hoặc ảnh chụp; chạy lại script để cập nhật PDF.', 'hardware/bom'],
];

// ---------------------------------------------------------------- CSV

function parseCsv(raw) {
  const text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  const firstLine = text.slice(0, text.search(/\r?\n/) === -1 ? text.length : text.search(/\r?\n/));
  const delimiter = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (quoted) throw new Error('CSV kết thúc khi còn mở dấu ngoặc kép.');
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.some((value) => value.trim() !== ''));
  if (!header) throw new Error('CSV rỗng.');
  return { header: header.map((h) => h.trim()), records: body };
}

function loadItems() {
  const { header, records } = parseCsv(readFileSync(CSV_PATH, 'utf8'));
  const errors = [];
  const missing = COLUMNS.filter((column) => !header.includes(column));
  if (missing.length) throw new Error(`CSV thiếu cột: ${missing.join(', ')}`);

  const seen = new Set();
  const groupTitles = new Map();
  const items = records.map((record, index) => {
    const line = index + 2;
    const item = Object.fromEntries(header.map((key, i) => [key, (record[i] ?? '').trim()]));
    if (!/^[A-Z]-\d{2}$/.test(item.Ma)) errors.push(`Dòng ${line}: mã "${item.Ma}" không đúng dạng X-00.`);
    if (seen.has(item.Ma)) errors.push(`Dòng ${line}: mã ${item.Ma} bị trùng.`);
    seen.add(item.Ma);

    const group = /^([A-H])\.\s+(.+)$/.exec(item.Nhom);
    if (!group) {
      errors.push(`Dòng ${line}: nhóm "${item.Nhom}" phải có dạng "A. Tên nhóm".`);
    } else {
      const [, key, title] = group;
      if (groupTitles.has(key) && groupTitles.get(key) !== title) {
        errors.push(`Dòng ${line}: nhóm ${key} có hai tên khác nhau.`);
      }
      groupTitles.set(key, title);
      item.groupKey = key;
    }
    if (!PRIORITIES[item.Muc_do]) errors.push(`Dòng ${line}: mức "${item.Muc_do}" không hợp lệ.`);
    const change = item.So_voi_ban_06_12.split(':')[0].trim();
    if (!CHANGES[change]) errors.push(`Dòng ${line}: cột So_voi_ban_06_12 phải bắt đầu bằng Mới, Sửa hoặc Giữ.`);
    item.change = change;
    item.changeNote = item.So_voi_ban_06_12.includes(':')
      ? item.So_voi_ban_06_12.slice(item.So_voi_ban_06_12.indexOf(':') + 1).trim()
      : '';
    for (const key of ['SL_toi_thieu', 'SL_nen_mua']) {
      if (!/^\d+$/.test(item[key])) errors.push(`Dòng ${line}: ${key} phải là số nguyên.`);
    }
    item.sources = item.Nguon ? item.Nguon.split(/[;,\s]+/).filter(Boolean) : [];
    for (const source of item.sources) {
      if (!SOURCES[source]) errors.push(`Dòng ${line}: nguồn ${source} chưa khai báo.`);
    }
    const paid = item.Tien_thuc_tra_VND.replace(/[.\s,]/g, '');
    if (paid && !/^\d+$/.test(paid)) errors.push(`Dòng ${line}: Tien_thuc_tra_VND chỉ được chứa số.`);
    item.paid = paid ? Number(paid) : null;
    return item;
  });
  if (!items.length) errors.push('CSV không có dòng linh kiện nào.');
  if (errors.length) throw new Error(`CSV không hợp lệ:\n- ${errors.join('\n- ')}`);
  return { items, groupTitles };
}

// ---------------------------------------------------------------- HTML

const esc = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

const vnd = (amount) => `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} đ`;

/** Thiếu font thì dừng hẳn: lặng lẽ đổi sang font hệ thống sẽ đổi khổ chữ và dàn trang. */
function fontFaces() {
  if (!existsSync(FONT_DIR)) {
    throw new Error(`Thiếu ${relative(repoRoot, FONT_DIR)}; chạy pnpm install ở gốc repo rồi chạy lại.`);
  }
  return ['400', '500', '600', '700'].map((weight) => {
    const css = readFileSync(join(FONT_DIR, `${weight}.css`), 'utf8');
    return css.replace(
      /src:\s*url\(\.\/files\/([^)]+\.woff2)\)\s*format\('woff2'\)(?:,\s*url\([^)]+\)\s*format\('woff'\))?/g,
      (_match, file) => {
        const data = readFileSync(join(FONT_DIR, 'files', file)).toString('base64');
        return `src: url(data:font/woff2;base64,${data}) format('woff2')`;
      },
    );
  }).join('\n');
}

function dial() {
  const cx = 60;
  const cy = 60;
  const ticks = [];
  for (let i = 0; i <= 24; i += 1) {
    const angle = ((210 - (240 * i) / 24) * Math.PI) / 180;
    const major = i % 4 === 0;
    const r1 = major ? 40 : 44;
    const x1 = cx + r1 * Math.cos(angle);
    const y1 = cy - r1 * Math.sin(angle);
    const x2 = cx + 50 * Math.cos(angle);
    const y2 = cy - 50 * Math.sin(angle);
    ticks.push(`<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${major ? '#f3f1ec' : '#7d776c'}" stroke-width="${major ? 1.6 : 1}"/>`);
  }
  const arc = (from, to, r) => {
    const a0 = (from * Math.PI) / 180;
    const a1 = (to * Math.PI) / 180;
    const sx = cx + r * Math.cos(a0);
    const sy = cy - r * Math.sin(a0);
    const ex = cx + r * Math.cos(a1);
    const ey = cy - r * Math.sin(a1);
    const large = Math.abs(from - to) > 180 ? 1 : 0;
    return `M${sx.toFixed(2)} ${sy.toFixed(2)} A${r} ${r} 0 ${large} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`;
  };
  return `<svg class="cover__dial" viewBox="0 0 120 104" aria-hidden="true">
    <path d="${arc(210, -30, 55)}" fill="none" stroke="#3a3a35" stroke-width="3"/>
    <path d="${arc(210, 96, 55)}" fill="none" stroke="#ff4f12" stroke-width="3" stroke-linecap="round"/>
    ${ticks.join('')}
    <circle cx="${(cx + 55 * Math.cos((96 * Math.PI) / 180)).toFixed(2)}" cy="${(cy - 55 * Math.sin((96 * Math.PI) / 180)).toFixed(2)}" r="3.2" fill="#ff4f12"/>
    <text x="60" y="66" text-anchor="middle" class="dial__n">v2</text>
    <text x="60" y="80" text-anchor="middle" class="dial__l">BOM</text>
  </svg>`;
}

function renderCover(items) {
  const count = (level) => items.filter((item) => item.Muc_do === level).length;
  const tasks = items.filter((item) => item.Muc_do === 'Việc cần làm');
  const stats = [
    ['req', count('Bắt buộc'), 'Bắt buộc', 'Đủ để lắp một vòng đeo chạy được.'],
    ['eval', count('Đánh giá'), 'Đánh giá', 'Để có số đo làm bằng chứng.'],
    ['opt', count('Tùy chọn'), 'Tùy chọn', 'Chỉ mua khi chưa có.'],
    ['later', count('Giai đoạn sau'), 'Giai đoạn sau', 'Ngoài nhà, FR-19.'],
    ['fix', FINDINGS.length, 'Điểm đã sửa', `So với bản ${PREVIOUS_VERSION}.`],
  ];
  return `
<header class="cover">
  ${dial()}
  <div class="cover__kicker">Heart-IoT · Hồ sơ phần cứng · Bản 2</div>
  <h1>Danh sách linh kiện<br><em>hoàn thiện phần cứng</em></h1>
  <p class="cover__lede">Vòng đeo tay theo dõi nhịp tim, nghi ngã và nhắc việc; kết nối Wi-Fi, sạc bằng đế nam châm. Bản này kiểm tra lại BOM ngày ${PREVIOUS_VERSION}, sửa chỗ sai và bổ sung phần còn thiếu.</p>
  <dl class="cover__meta">
    <div><dt>Lập và đối chiếu nguồn</dt><dd>${CHECKED_ON}</dd></div>
    <div><dt>Thay cho</dt><dd>Bản ${PREVIOUS_VERSION}</dd></div>
    <div><dt>Nguồn dữ liệu</dt><dd class="mono">hardware/bom/bom-linh-kien-v2.csv</dd></div>
  </dl>
  <ul class="cover__status">
    <li>Chưa mua</li><li>Chưa đo trên phần cứng thật</li><li>Chưa có file CAD</li><li>Không phải thiết bị y tế</li>
  </ul>
</header>

<section class="stats" aria-label="Tóm tắt">
  ${stats.map(([cls, n, label, desc]) => `
  <div class="stat stat--${cls}">
    <div class="stat__n mono">${String(n).padStart(2, '0')}</div>
    <div class="stat__l">${esc(label)}</div>
    <div class="stat__d">${esc(desc)}</div>
  </div>`).join('')}
</section>
${tasks.length ? `<p class="stats__task"><span class="chip chip--task">Việc cần làm</span> ${tasks.map((t) => `<b class="mono">${esc(t.Ma)}</b> ${esc(t.Linh_kien)}`).join('; ')} — làm trước khi đặt in vỏ.</p>` : ''}

<div class="intro">
  <section class="intro__col">
    <h2 class="mini">Thay đổi chính</h2>
    <ol class="changes">
      ${KEY_CHANGES.map(([code, text]) => `<li><span class="changes__code mono">${esc(code)}</span><span>${esc(text)}</span></li>`).join('')}
    </ol>
  </section>
  <section class="intro__col">
    <h2 class="mini">Cách dùng</h2>
    <ol class="howto">
      <li>In ra, mang theo khi mua. Đánh dấu ô vuông khi đã mua đủ số lượng “nên mua”.</li>
      <li>Ghi số tiền thực trả và nơi mua vào cột cuối, rồi chép vào file CSV. Giữ hóa đơn hoặc ảnh chụp.</li>
      <li>Kiểm hàng theo mục 03 ngay khi nhận. Chưa đạt thì chưa hàn.</li>
    </ol>
    <h2 class="mini">Quy ước</h2>
    <ul class="legend">
      ${Object.entries(PRIORITIES).map(([label, p]) => `<li><span class="chip chip--${p.cls}">${esc(label)}</span><span>${esc(p.note)}</span></li>`).join('')}
      <li class="legend__changes">${Object.entries(CHANGES).map(([label, c]) => `<span class="chg chg--${c.cls}">${esc(label)}</span>`).join('')}<span>so với bản ${PREVIOUS_VERSION}.</span></li>
    </ul>
  </section>
</div>

<aside class="note">
  <b>Tài liệu không ghi giá tham khảo, độ chính xác, thời lượng pin hay kết quả đo.</b>
  Các mục này chỉ điền khi đã có hóa đơn và số đo thật (AGENTS.md, docs/05). Giá tham khảo trong bản ${PREVIOUS_VERSION} không kèm link sản phẩm nên không được chép sang. Bản cũ đã gỡ khỏi <span class="mono">hardware/bom</span>; khi cần đối chiếu, lấy lại từ lịch sử git của repo.
</aside>`;
}

function renderItemRow(item) {
  const priority = PRIORITIES[item.Muc_do];
  const change = CHANGES[item.change];
  const minQty = Number(item.SL_toi_thieu);
  const details = [
    ['Vì sao', item.Vi_sao_can],
    ['Kiểm khi nhận', item.Kiem_khi_nhan],
    ['Thay thế', item.Thay_the],
  ].filter(([, text]) => text);
  const paid = item.paid !== null
    ? `<div class="paid mono">${esc(vnd(item.paid))}</div><div class="paid__meta">${esc([item.Noi_mua, item.Ngay_mua].filter(Boolean).join(' · '))}</div>`
    : '<div class="write"></div><div class="write__l">đã trả</div><div class="write write--short"></div><div class="write__l">nơi mua</div>';
  return `
<tr>
  <td class="c-box"><span class="box${item.Trang_thai && item.Trang_thai !== 'Chưa mua' ? ' box--done' : ''}"></span></td>
  <td class="c-code">
    <div class="code mono">${esc(item.Ma)}</div>
    <span class="chip chip--${priority.cls}">${esc(item.Muc_do)}</span>
    <span class="chg chg--${change.cls}">${esc(item.change)}</span>
  </td>
  <td class="c-item">
    <div class="name">${esc(item.Linh_kien)}</div>
    ${item.Thong_so_chon_mua ? `<div class="spec">${esc(item.Thong_so_chon_mua)}</div>` : ''}
    <div class="trace">Truy vết: ${esc(item.Truy_vet || '—')}</div>
    ${item.changeNote ? `<div class="delta">${esc(item.change)} so với ${PREVIOUS_VERSION}: ${esc(item.changeNote)}</div>` : ''}
  </td>
  <td class="c-qty">
    <div class="qty mono">${esc(item.SL_nen_mua)}</div>
    <div class="qty__unit">${esc(item.Don_vi)}</div>
    ${minQty > 0 ? `<div class="qty__min">tối thiểu ${minQty}</div>` : ''}
  </td>
  <td class="c-why">
    ${details.map(([label, text]) => `<p><b>${esc(label)}.</b> ${esc(text)}</p>`).join('')}
    ${item.sources.length ? `<p class="src">Nguồn thông số: ${item.sources.map((s) => `<span class="mono">${esc(s)}</span>`).join(', ')}</p>` : ''}
  </td>
  <td class="c-paid">${paid}</td>
</tr>`;
}

function renderBom(items, groupTitles) {
  const keys = [...groupTitles.keys()].sort();
  const paidItems = items.filter((item) => item.paid !== null);
  const paidTotal = paidItems.reduce((sum, item) => sum + item.paid, 0);
  const groups = keys.map((key) => {
    const rows = items.filter((item) => item.groupKey === key);
    return `
<section class="group">
  <table class="bom">
    <colgroup><col class="w-box"><col class="w-code"><col class="w-item"><col class="w-qty"><col class="w-why"><col class="w-paid"></colgroup>
    <thead>
      <tr class="grp-row"><th colspan="6"><div class="grp"><span class="grp__key mono">${esc(key)}</span>${esc(groupTitles.get(key))}<span class="grp__meta">${rows.length} dòng</span></div></th></tr>
      <tr><th></th><th>Mã · mức</th><th>Linh kiện và thông số chọn mua</th><th>Nên mua</th><th>Vì sao cần · kiểm gì</th><th>Đã trả</th></tr>
    </thead>
    <tbody>${rows.map(renderItemRow).join('')}</tbody>
  </table>
</section>`;
  }).join('');
  return `
<section class="page">
  <h2 class="sec"><span class="sec__no mono">01</span>Danh sách linh kiện cần mua</h2>
  <p class="sec__lede">${items.length} dòng trong ${keys.length} nhóm. Cột “Nên mua” đã gồm dự phòng cho linh kiện dễ hỏng khi hàn thử; “tối thiểu” là số đủ cho một bộ. ${paidItems.length ? `Đã ghi số tiền thực trả cho ${paidItems.length}/${items.length} dòng, cộng ${esc(vnd(paidTotal))}.` : 'Chưa dòng nào có số tiền thực trả.'}</p>
  ${groups}
  <aside class="nobuy">
    <b>Chủ động không mua cho thân đeo:</b> màn hình OLED/TFT lớn, loa phát giọng nói, micro đàm thoại. Ràng buộc gọn nhẹ xác nhận ngày 18/11/2026 trong docs/05; trợ lý AI chạy ở server và web.
  </aside>
</section>`;
}

function renderDiagram() {
  return `
<figure class="diagram">
<svg viewBox="0 0 720 392" role="img" aria-label="Sơ đồ khối: cảm biến, nút, đầu ra và nguồn nối với XIAO ESP32C3">
  <defs>
    <marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill="#151513"/></marker>
  </defs>
  <rect x="270" y="6" width="180" height="44" rx="7" class="d-soft"/>
  <text x="360" y="24" class="d-t d-c">API Heart-IoT</text>
  <text x="360" y="40" class="d-s d-c">POST /ingest · HTTP (docs/04)</text>
  <line x1="360" y1="102" x2="360" y2="55" class="d-air" marker-end="url(#arr)"/>
  <text x="368" y="82" class="d-s">Wi-Fi 2,4 GHz</text>

  <rect x="270" y="104" width="180" height="180" rx="9" class="d-mcu"/>
  <text x="360" y="128" class="d-t d-c d-inv">XIAO ESP32C3</text>
  <text x="360" y="143" class="d-s d-c d-inv2">M-01 · sạc LiPo 380 mA</text>
  <text x="280" y="191" class="d-pin">D4 SDA · D5 SCL</text>
  <text x="280" y="251" class="d-pin">D2 · D3</text>
  <text x="440" y="164" class="d-pin d-e">D6</text>
  <text x="440" y="206" class="d-pin d-e">D7</text>
  <text x="440" y="248" class="d-pin d-e">D10</text>
  <text x="330" y="277" class="d-pin d-c">BAT</text>
  <text x="380" y="277" class="d-pin d-c">D1</text>
  <text x="430" y="277" class="d-pin d-c">5V</text>

  <rect x="20" y="128" width="176" height="44" rx="6" class="d-box"/>
  <text x="32" y="146" class="d-t">MAX30102 · PPG</text>
  <text x="32" y="162" class="d-s">I2C 0x57 · M-02</text>
  <rect x="20" y="182" width="176" height="44" rx="6" class="d-box"/>
  <text x="32" y="200" class="d-t">GY-BMI160 · IMU</text>
  <text x="32" y="216" class="d-s">I2C 0x68 · M-03</text>
  <rect x="20" y="236" width="176" height="40" rx="6" class="d-box d-dash"/>
  <text x="32" y="252" class="d-t">INA219 · chỉ khi đo</text>
  <text x="32" y="267" class="d-s">I2C 0x40 · M-11</text>
  <path d="M196 150 H222 M196 204 H222 M222 150 V256" class="d-i2c"/>
  <path d="M196 256 H222" class="d-i2c d-dashline"/>
  <path d="M222 187 H270" class="d-i2c"/>
  <text x="226" y="180" class="d-k">I2C</text>

  <rect x="20" y="290" width="176" height="44" rx="6" class="d-box"/>
  <text x="32" y="308" class="d-t">Nút SOS · nút Hủy</text>
  <text x="32" y="324" class="d-s">M-05 · nối GND, kéo lên</text>
  <path d="M196 312 H240 V247 H270" class="d-gpio"/>

  <rect x="524" y="142" width="176" height="36" rx="6" class="d-box"/>
  <text x="536" y="157" class="d-t">LED trạng thái</text>
  <text x="536" y="171" class="d-s">330 Ω · M-08</text>
  <rect x="524" y="184" width="176" height="36" rx="6" class="d-box"/>
  <text x="536" y="199" class="d-t">Còi thụ động · M-07</text>
  <text x="536" y="213" class="d-s">NPN + 1N4148</text>
  <rect x="524" y="226" width="176" height="36" rx="6" class="d-box"/>
  <text x="536" y="241" class="d-t">Motor rung · M-06</text>
  <text x="536" y="255" class="d-s">NPN + 1N4148 + 100 µF</text>
  <path d="M450 160 H524 M450 202 H524 M450 244 H524" class="d-gpio"/>

  <rect x="110" y="344" width="160" height="40" rx="6" class="d-box"/>
  <text x="122" y="360" class="d-t">Pin LiPo ≥ 400 mAh</text>
  <text x="122" y="376" class="d-s">có PCM · M-04</text>
  <rect x="292" y="346" width="76" height="36" rx="6" class="d-box"/>
  <text x="330" y="361" class="d-t d-c">Công tắc</text>
  <text x="330" y="375" class="d-s d-c">M-09</text>
  <path d="M270 364 H292" class="d-pwr"/>
  <path d="M330 346 V284" class="d-pwr"/>
  <path d="M330 318 H380 V284" class="d-gpio"/>
  <text x="338" y="334" class="d-k">2 × 200 kΩ</text>

  <rect x="524" y="290" width="176" height="78" rx="6" class="d-box"/>
  <text x="536" y="308" class="d-t">Đế sạc · M-10</text>
  <text x="536" y="324" class="d-s">USB-C cái, CC 5,1 kΩ</text>
  <text x="536" y="339" class="d-s">→ pogo nam châm 2 chân</text>
  <text x="536" y="354" class="d-s">→ Schottky M-14 → chân 5V</text>
  <path d="M524 329 H430 V284" class="d-pwr"/>
</svg>
<figcaption class="legend-line">
  <span><i class="ln ln--pwr"></i>Nguồn và sạc</span>
  <span><i class="ln ln--i2c"></i>Bus I2C</span>
  <span><i class="ln ln--gpio"></i>GPIO, ADC</span>
  <span><i class="ln ln--dash"></i>Chỉ khi đo, hoặc không dây</span>
</figcaption>
</figure>`;
}

function renderWiring() {
  return `
<section class="flow">
  <div class="keep">
  <h2 class="sec"><span class="sec__no mono">02</span>Sơ đồ khối và gán chân đề xuất</h2>
  <p class="sec__lede">Giúp hiểu vì sao cần từng linh kiện. Đây là đề xuất để mua đúng, chưa phải sơ đồ nguyên lý đã lắp thử; kiểm lại theo datasheet khi có hàng.</p>
  ${renderDiagram()}
  </div>
  <table class="plain pins">
    <colgroup><col style="width:24mm"><col style="width:30mm"><col><col style="width:52mm"></colgroup>
    <thead><tr><th>Chân XIAO</th><th>GPIO</th><th>Nối tới</th><th>Ghi chú</th></tr></thead>
    <tbody>${PIN_MAP.map(([pin, gpio, to, note]) => `<tr><td class="mono strong">${esc(pin)}</td><td class="mono">${esc(gpio)}</td><td>${esc(to)}</td><td class="muted">${esc(note)}</td></tr>`).join('')}</tbody>
  </table>
  <p class="foot">Nguồn: S1 (gán chân, strapping, chân 5V, cầu chia đo pin), S5 (GPIO0–5 đánh thức từ deep sleep).</p>
</section>`;
}

function renderChecks() {
  return `
<section class="flow">
  <h2 class="sec"><span class="sec__no mono">03</span>Kiểm khi nhận hàng và trình tự thử</h2>
  <p class="sec__lede">Kiểm ngay khi nhận để còn kịp đổi trả. Chưa đạt thì chưa hàn vào mạch.</p>
  <table class="plain recv">
    <colgroup><col style="width:7mm"><col style="width:40mm"><col><col style="width:58mm"></colgroup>
    <thead><tr><th></th><th>Linh kiện</th><th>Kiểm gì</th><th>Đạt khi</th></tr></thead>
    <tbody>${RECEIVING.map(([name, code, how, pass]) => `<tr><td><span class="box"></span></td><td><b>${esc(name)}</b><div class="mono muted">${esc(code)}</div></td><td>${esc(how)}</td><td>${esc(pass)}</td></tr>`).join('')}</tbody>
  </table>
  <h3 class="sub">Trình tự thử sau khi có hàng</h3>
  <ol class="steps">
    ${BENCH_STEPS.map(([title, text, ref], i) => `<li><span class="steps__n mono">${String(i + 1).padStart(2, '0')}</span><div><b>${esc(title)}.</b> ${esc(text)} <span class="steps__ref">${esc(ref)}</span></div></li>`).join('')}
  </ol>
  <aside class="note note--soft">Không yêu cầu người cao tuổi cố tình té ngã. Dữ liệu thử bằng vật thay thế chỉ cho biết phản ứng với kịch bản cơ học, phải báo riêng với dữ liệu trên người (docs/05, docs/08).</aside>
</section>`;
}

function renderFindings() {
  return `
<section class="flow">
  <h2 class="sec"><span class="sec__no mono">04</span>Kết quả kiểm tra bản ${PREVIOUS_VERSION}</h2>
  <p class="sec__lede">Đối chiếu BOM, file CSV, hướng dẫn lắp và PDF cũ với datasheet, Seeed wiki và yêu cầu trong docs/02, docs/05, docs/08. Có ${FINDINGS.length} điểm; tất cả đã được xử lý trong danh sách ở mục 01.</p>
  <table class="plain findings">
    <colgroup><col style="width:8mm"><col style="width:20mm"><col><col style="width:70mm"></colgroup>
    <thead><tr><th>#</th><th>Mức</th><th>Vấn đề trong bản cũ</th><th>Xử lý ở bản 2</th></tr></thead>
    <tbody>${FINDINGS.map(([severity, problem, fix], i) => `<tr><td class="mono muted">${String(i + 1).padStart(2, '0')}</td><td><span class="sev sev--${severity}">${esc(SEVERITY[severity])}</span></td><td>${esc(problem)}</td><td>${esc(fix)}</td></tr>`).join('')}</tbody>
  </table>
</section>`;
}

function renderSources() {
  return `
<section class="sources">
  <h2 class="sec"><span class="sec__no mono">05</span>Nguồn đã đối chiếu ngày ${CHECKED_ON}</h2>
  <dl class="srcs">
    ${Object.entries(SOURCES).map(([key, s]) => `<div class="srcs__row"><dt class="mono">${esc(key)}</dt><dd><b>${esc(s.title)}</b><div class="mono url">${esc(s.url)}</div><div>${esc(s.facts)}</div></dd></div>`).join('')}
  </dl>
  <p class="foot">Tài liệu dự án dùng để đối chiếu: docs/02 (yêu cầu FR), docs/04 (ingest HTTP), docs/05 (phần cứng, khảo sát vị trí đeo), docs/08 (đánh giá nhịp tim và té ngã).</p>
</section>`;
}

const CSS = `
@page { size: A4; margin: 13mm 13mm 16mm 13mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: 'Be Vietnam Pro', 'Segoe UI', Arial, sans-serif; font-size: 8.2pt; line-height: 1.45; color: #151513; }
h1, h2, h3, p, ol, ul, dl, dd, figure { margin: 0; }
.mono { font-family: 'Cascadia Mono', Consolas, 'SFMono-Regular', Menlo, monospace; }
.muted { color: #615d55; }
.strong { font-weight: 700; }
.page { break-before: page; }
.flow { margin-top: 9mm; }
.keep { break-inside: avoid; }

.cover { position: relative; overflow: hidden; background: #151513; color: #f3f1ec; border-radius: 3.2mm; padding: 9mm 10mm 7.5mm; }
.cover::after { content: ''; position: absolute; inset: 0; background-image: radial-gradient(rgba(255,255,255,.07) 0.5px, transparent 0.6px); background-size: 3.2mm 3.2mm; pointer-events: none; }
.cover > * { position: relative; z-index: 1; }
.cover__dial { position: absolute; right: 8mm; top: 7mm; width: 40mm; height: auto; }
.dial__n { font: 600 15px 'Be Vietnam Pro', sans-serif; fill: #fff; }
.dial__l { font: 600 7px Consolas, monospace; fill: #9a958b; letter-spacing: 2px; }
.cover__kicker { display: flex; align-items: center; gap: 2.2mm; font-size: 6.9pt; font-weight: 600; letter-spacing: .16em; text-transform: uppercase; color: #c9c4b9; }
.cover__kicker::before { content: ''; width: 2.1mm; height: 2.1mm; border-radius: 50%; background: #ff4f12; box-shadow: 0 0 0 .9mm rgba(255,79,18,.22); }
.cover h1 { margin-top: 4.5mm; font-size: 25pt; line-height: 1.1; font-weight: 600; letter-spacing: -.022em; color: #fff; }
.cover h1 em { font-style: normal; color: #ff7a45; }
.cover__lede { margin-top: 3.5mm; max-width: 122mm; font-size: 9.2pt; line-height: 1.5; color: #d8d3c9; }
.cover__meta { display: flex; gap: 8mm; margin-top: 6mm; padding-top: 3.6mm; border-top: 1px solid rgba(255,255,255,.16); }
.cover__meta dt { font-size: 6.2pt; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: #9a958b; }
.cover__meta dd { margin-top: .8mm; font-size: 8pt; font-weight: 500; color: #fff; }
.cover__status { display: flex; flex-wrap: wrap; gap: 1.8mm; margin-top: 4mm; padding: 0; list-style: none; }
.cover__status li { padding: .5mm 2.6mm; border: 1px solid rgba(255,255,255,.3); border-radius: 99px; font-size: 6.9pt; color: #f3f1ec; }
.cover__status li:last-child { border-color: rgba(255,122,69,.7); color: #ffb48f; }

.stats { display: grid; grid-template-columns: repeat(5, 1fr); gap: 2.4mm; margin-top: 4.5mm; }
.stat { padding: 3mm 3mm 2.6mm; border: 1px solid #d2cdc3; border-radius: 2mm; }
.stat__n { font-size: 19pt; font-weight: 600; line-height: 1; letter-spacing: -.02em; }
.stat__l { margin-top: 1.6mm; font-size: 7.8pt; font-weight: 600; }
.stat__d { margin-top: .5mm; font-size: 6.8pt; line-height: 1.35; color: #615d55; }
.stat--req { background: #151513; border-color: #151513; color: #fff; }
.stat--req .stat__d { color: #c9c4b9; }
.stat--eval { background: #eef7f5; border-color: #9fd3cb; }
.stat--eval .stat__n { color: #0b625b; }
.stat--later .stat__n { color: #7a5100; }
.stat--fix { border-color: #ff4f12; }
.stat--fix .stat__n { color: #a93509; }
.stats__task { margin-top: 2.4mm; font-size: 7.6pt; color: #4f4d47; }

.intro { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; margin-top: 5mm; }
.mini { margin: 0 0 2mm; font-size: 7pt; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: #615d55; }
.intro__col .mini:not(:first-child) { margin-top: 4mm; }
.changes, .howto { padding: 0; list-style: none; }
.changes li { display: grid; grid-template-columns: 11mm 1fr; gap: 2mm; padding: 1.7mm 0; border-top: 1px solid #e6e2da; font-size: 7.8pt; }
.changes li:first-child { border-top: 1.2px solid #151513; }
.changes__code { font-size: 7.4pt; font-weight: 700; color: #a93509; }
.howto { counter-reset: how; }
.howto li { counter-increment: how; position: relative; padding: 0 0 1.8mm 7mm; font-size: 7.8pt; }
.howto li::before { content: counter(how); position: absolute; left: 0; top: .1mm; width: 4.4mm; height: 4.4mm; border-radius: 50%; background: #151513; color: #fff; font: 700 6.4pt Consolas, monospace; display: grid; place-items: center; }
.legend { padding: 0; list-style: none; }
.legend li { display: grid; grid-template-columns: 22mm 1fr; align-items: center; gap: 2mm; padding: .9mm 0; font-size: 7.4pt; color: #4f4d47; }
.legend li .chip { margin: 0; justify-self: start; }
.legend__changes { display: flex !important; gap: 2.6mm !important; }
.legend__changes .chg { margin: 0; }

.note { margin-top: 5mm; padding: 3mm 4mm; border-left: 1.2mm solid #ff4f12; background: #f3f1ec; border-radius: 0 2mm 2mm 0; font-size: 7.6pt; color: #4f4d47; }
.note b { color: #151513; }
.note--soft { border-left-color: #d99100; background: #fbf4e2; }

.sec { display: flex; align-items: baseline; gap: 3mm; margin-bottom: 1.6mm; font-size: 14.5pt; font-weight: 600; letter-spacing: -.012em; }
.sec__no { font-size: 9pt; font-weight: 700; color: #a93509; }
.sec__lede { max-width: 176mm; margin-bottom: 3mm; font-size: 8pt; color: #4f4d47; }
.sec, .sec__lede, .sub { break-after: avoid; }
.sub { margin: 5mm 0 2mm; font-size: 10pt; font-weight: 600; }

.group { margin-top: 3.2mm; }
.grp-row th { padding: 0 0 1.6mm; border-bottom: 0; font-size: 9.6pt; font-weight: 600; letter-spacing: 0; text-transform: none; color: #151513; }
.grp { display: flex; align-items: center; gap: 2.4mm; }
.grp__key { width: 5.4mm; height: 5.4mm; border-radius: 1.2mm; background: #151513; color: #fff; font-size: 7.6pt; display: grid; place-items: center; }
.grp__meta { margin-left: auto; font-size: 6.8pt; font-weight: 500; color: #615d55; }

table { width: 100%; border-collapse: collapse; }
.bom { table-layout: fixed; font-size: 7.4pt; }
.w-box { width: 6mm; } .w-code { width: 21.5mm; } .w-qty { width: 15mm; } .w-why { width: 61mm; } .w-paid { width: 18mm; }
th { padding: 1.3mm 1.6mm; border-bottom: 1.2px solid #151513; text-align: left; font-size: 6.1pt; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #615d55; }
td { padding: 1.7mm 1.6mm; border-bottom: 1px solid #e6e2da; vertical-align: top; }
tr { break-inside: avoid; }
thead { display: table-header-group; }
.box { display: inline-block; width: 3.4mm; height: 3.4mm; margin-top: .4mm; border: 1.1px solid #151513; border-radius: .7mm; }
.box--done { background: #151513; }
.code { font-size: 8pt; font-weight: 700; }
.chip { display: inline-block; margin-top: 1.1mm; padding: .3mm 1.5mm; border: 1px solid transparent; border-radius: 99px; font-size: 5.9pt; font-weight: 600; letter-spacing: .02em; white-space: nowrap; }
.chip--req { background: #151513; color: #fff; }
.chip--eval { background: #d9eeea; border-color: #9fd3cb; color: #0b625b; }
.chip--opt { background: #fff; border-color: #b9b3a8; color: #4f4d47; }
.chip--later { background: #f7ebcd; border-color: #e4cf97; color: #7a5100; }
.chip--task { background: #fff; border: 1px dashed #a93509; color: #a93509; }
.chg { display: flex; align-items: center; gap: 1mm; margin-top: 1mm; font-size: 5.9pt; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.chg::before { content: ''; width: 1.8mm; height: 1.8mm; border-radius: 50%; border: 1px solid currentColor; }
.chg--new { color: #a93509; }
.chg--new::before { background: #ff4f12; border-color: #ff4f12; }
.chg--fix { color: #a93509; }
.chg--keep { color: #8a857b; }
.name { font-size: 8.2pt; font-weight: 600; line-height: 1.3; }
.spec { margin-top: .8mm; color: #4f4d47; }
.trace { margin-top: .8mm; font-size: 6.7pt; color: #615d55; }
.delta { margin-top: .8mm; font-size: 6.7pt; color: #a93509; }
.qty { font-size: 12pt; font-weight: 600; line-height: 1; }
.qty__unit { margin-top: .6mm; font-size: 6.8pt; color: #4f4d47; }
.qty__min { margin-top: .4mm; font-size: 6.4pt; color: #615d55; }
.c-why p { font-size: 7pt; color: #33312d; }
.c-why p + p { margin-top: .8mm; }
.c-why b { color: #151513; }
.c-why .src { font-size: 6.4pt; color: #615d55; }
.write { height: 4.2mm; border-bottom: 1px dotted #7d776c; }
.write--short { height: 3.8mm; }
.write__l { font-size: 5.8pt; color: #8a857b; }
.paid { font-size: 8pt; font-weight: 700; }
.paid__meta { font-size: 6.4pt; color: #615d55; }

.nobuy { margin-top: 5mm; padding: 3mm 4mm; border: 1px dashed #b0142b; border-radius: 2mm; background: #fdf3f3; font-size: 7.6pt; color: #4f4d47; break-inside: avoid; }
.nobuy b { color: #b0142b; }

.diagram { margin: 1mm 0 4mm; padding: 4mm 4mm 2.6mm; border: 1px solid #d2cdc3; border-radius: 2.4mm; background-color: #fbfaf7; background-image: radial-gradient(#d9d4ca 0.45px, transparent 0.55px); background-size: 3.4mm 3.4mm; }
.diagram svg { display: block; width: 100%; height: auto; }
.d-box { fill: #fff; stroke: #151513; stroke-width: 1.2; }
.d-dash { stroke-dasharray: 4 3; }
.d-soft { fill: #f3f1ec; stroke: #b9b3a8; stroke-width: 1; }
.d-mcu { fill: #151513; }
.d-t { font: 600 11px 'Be Vietnam Pro', 'Segoe UI', sans-serif; fill: #151513; }
.d-s { font: 400 9px 'Be Vietnam Pro', 'Segoe UI', sans-serif; fill: #4f4d47; }
.d-k { font: 700 8.5px Consolas, monospace; fill: #4f4d47; }
.d-pin { font: 700 8.5px Consolas, monospace; fill: #f3f1ec; }
.d-c { text-anchor: middle; }
.d-e { text-anchor: end; }
.d-inv { fill: #fff; }
.d-inv2 { fill: #b5b0a6; }
.d-pwr { fill: none; stroke: #ff4f12; stroke-width: 2.4; stroke-linejoin: round; }
.d-i2c { fill: none; stroke: #151513; stroke-width: 1.8; }
.d-dashline { stroke-dasharray: 4 3; }
.d-gpio { fill: none; stroke: #7d776c; stroke-width: 1.3; stroke-linejoin: round; }
.d-air { stroke: #151513; stroke-width: 1.2; stroke-dasharray: 4 3; }
.legend-line { display: flex; flex-wrap: wrap; gap: 5mm; margin-top: 2mm; font-size: 6.8pt; color: #4f4d47; }
.legend-line span { display: inline-flex; align-items: center; gap: 1.6mm; }
.ln { display: inline-block; width: 7mm; height: 0; border-top: 2px solid #151513; }
.ln--pwr { border-top: 2.4px solid #ff4f12; }
.ln--gpio { border-top: 1.4px solid #7d776c; }
.ln--dash { border-top: 1.4px dashed #151513; }

.plain { font-size: 7.6pt; }
.plain td { padding: 1.8mm 1.6mm; }
.pins td:nth-child(3) { color: #151513; }
.foot { margin-top: 2.4mm; font-size: 6.8pt; color: #615d55; }
.recv b { font-weight: 600; }
.steps { padding: 0; list-style: none; }
.steps li { display: grid; grid-template-columns: 9mm 1fr; gap: 2mm; padding: 2mm 0; border-top: 1px solid #e6e2da; font-size: 7.8pt; break-inside: avoid; }
.steps__n { font-size: 9pt; font-weight: 700; color: #a93509; }
.steps__ref { margin-left: 1mm; font-size: 6.6pt; color: #8a857b; white-space: nowrap; }
.sev { display: inline-block; padding: .3mm 1.6mm; border-radius: 99px; font-size: 6.2pt; font-weight: 700; white-space: nowrap; }
.sev--sai { background: #fbe7e7; color: #b0142b; }
.sev--thieu { background: #fdeee6; color: #a93509; }
.sev--chuakiem { background: #f7ebcd; color: #7a5100; }
.sev--luuy { background: #eceae4; color: #4f4d47; }
.findings td:nth-child(3) { color: #151513; }
.findings td:nth-child(4) { color: #33312d; }

.sources { margin-top: 7mm; break-inside: avoid; }
.srcs__row { display: grid; grid-template-columns: 9mm 1fr; gap: 2mm; padding: 2mm 0; border-top: 1px solid #e6e2da; font-size: 7.4pt; }
.srcs__row dt { font-weight: 700; color: #a93509; }
.srcs__row dd { color: #4f4d47; }
.srcs__row dd b { color: #151513; }
.url { font-size: 6.4pt; color: #615d55; word-break: break-all; }
`;

function renderHtml(items, groupTitles) {
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>Heart-IoT — Danh sách linh kiện hoàn thiện phần cứng (bản 2, ${CHECKED_ON})</title>
<style>${fontFaces()}
${CSS}</style>
</head>
<body>
${renderCover(items)}
${renderBom(items, groupTitles)}
${renderWiring()}
${renderChecks()}
${renderFindings()}
${renderSources()}
</body>
</html>`;
}

// ---------------------------------------------------------------- PDF

async function printPdf(html) {
  const requireFromWeb = createRequire(join(repoRoot, 'frontend', 'package.json'));
  let playwright;
  try {
    playwright = requireFromWeb('@playwright/test');
  } catch {
    throw new Error('Không tìm thấy @playwright/test trong frontend. Cài dependency của frontend trước.');
  }
  const browser = await playwright.chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(async () => { await document.fonts.ready; });
    await page.pdf({
      path: PDF_PATH,
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: `<div style="width:100%;padding:0 13mm;display:flex;justify-content:space-between;font-family:'Segoe UI',Arial,sans-serif;font-size:7px;color:#615d55;">
        <span>Heart-IoT · Danh sách linh kiện hoàn thiện phần cứng · Bản 2 · ${CHECKED_ON}</span>
        <span>Trang <span class="pageNumber"></span>/<span class="totalPages"></span></span>
      </div>`,
      margin: { top: '13mm', right: '13mm', bottom: '16mm', left: '13mm' },
    });
  } finally {
    await browser.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const { items, groupTitles } = loadItems();
  console.log(`CSV hợp lệ: ${items.length} dòng, ${groupTitles.size} nhóm.`);
  if (args.includes('--check')) return;

  const html = renderHtml(items, groupTitles);
  const htmlIndex = args.indexOf('--html');
  if (htmlIndex !== -1) {
    const target = args[htmlIndex + 1];
    if (!target) throw new Error('--html cần đường dẫn file.');
    writeFileSync(resolve(target), html, 'utf8');
    console.log(`Đã ghi HTML: ${resolve(target)}`);
  }
  await printPdf(html);
  console.log(`Đã ghi PDF: ${relative(repoRoot, PDF_PATH)}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
