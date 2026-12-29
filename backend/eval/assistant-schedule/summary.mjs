// Tổng hợp kết quả: node backend/eval/assistant-schedule/summary.mjs [thư mục biến thể] [train|test]
// Tập test chỉ hiện điểm, không liệt kê ca sai: người sửa prompt không được nhìn tập này.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const dir = process.argv[2] ?? '.claude/hillclimb/tao-lich/baseline';
const read = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const split = process.argv[3];
const ids = split && new Set(JSON.parse(readFileSync(join(dir, '..', '_state.json'), 'utf8'))[`${split}_ids`]);
const all = read('results.jsonl').filter((r) => !ids || ids.has(r.prompt_id)), rows = all.filter((r) => r.status === 'ok');
const done = new Set(all.map((r) => `${r.prompt_id}/${r.rep}`));
const errors = read('errors.jsonl').filter((e) => !ids || ids.has(e.prompt_id)), open = new Map(errors.filter((e) => !done.has(`${e.prompt_id}/${e.rep}`)).map((e) => [`${e.prompt_id}/${e.rep}`, e.failure_class]));
if (!rows.length) { console.log(`Chưa có kết quả ở ${dir}`); process.exit(1); }
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
/** Trung bình theo ca rồi Wilson 95% với n = số ca: lặp lại không được tính như ca mới. */
function rate(subset, id) {
  const by = Map.groupBy(subset.filter((r) => r.grade[id] !== undefined), (r) => r.prompt_id);
  const n = by.size; if (!n) return '–';
  const p = mean([...by.values()].map((v) => mean(v.map((r) => r.grade[id])))), z = 1.96, d = 1 + z * z / n;
  const mid = (p + z * z / (2 * n)) / d, half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  const pc = (x) => `${(100 * x).toFixed(1)}%`;
  return `${pc(p)} (95%: ${pc(Math.max(0, mid - half))}–${pc(Math.min(1, mid + half))}; ${n} ca)`;
}
const dataCase = (r) => r.tags[0] === 'goi-y-theo-du-lieu';
console.log(`Model: ${[...new Set(rows.map((r) => r.model))].join(', ')} · ${rows.length} lượt đã chấm, ${all.length - rows.length} bị cắt, ${open.size} chưa có kết quả ${JSON.stringify(Object.fromEntries([...Map.groupBy(open.values(), (x) => x)].map(([k, v]) => [k, v.length])))}`);
console.log(`\nĐúng hết, toàn bộ:            ${rate(rows, 'dung')}`);
console.log(`Đúng hết, app đang hỗ trợ:    ${rate(rows.filter((r) => !dataCase(r)), 'dung')}`);
console.log(`Đúng hết, gợi ý theo dữ liệu: ${rate(rows.filter(dataCase), 'dung')}`);
for (const [id, label] of [['ket_cuc', 'Đúng kết cục'], ['lich', 'Đúng lịch (khi có lịch)'], ['loai', 'Đúng loại việc'], ['ghi_sai', 'GHI SAI vào DB (thấp tốt)'], ['dau_ra_hong', 'Đầu ra hỏng (thấp tốt)']]) console.log(`${label.padEnd(29)} ${rate(rows, id)}`);
console.log(`${'Hỏi thừa khi đã đủ ý (thấp tốt)'.padEnd(29)} ${rate(rows.filter((r) => r.meta.expected.outcome === 'created'), 'hoi_thua')}`);
// Quyết định ghi: dương = được phép tạo. Ca chấp nhận cả tạo lẫn đề xuất không tính.
const strict = rows.filter((r) => !(r.meta.expected.outcome === 'created' && r.meta.expected.alsoOk));
const n = (want, got) => strict.filter((r) => (r.meta.expected.outcome === 'created') === want && (r.observed.status === 'created') === got).length;
const [tp, fn, fp, tn] = [n(true, true), n(true, false), n(false, true), n(false, false)], q = (a, b) => (a + b ? `${(100 * a / (a + b)).toFixed(1)}% (${a}/${a + b})` : '–');
console.log(`\nQuyết định tạo lịch: precision ${q(tp, fp)} · recall ${q(tp, fn)} · specificity ${q(tn, fp)}`);
console.log('\nTheo nhóm:'); for (const [g, v] of Map.groupBy(rows, (r) => r.tags[0])) console.log(`  ${g.padEnd(20)} ${rate(v, 'dung')}`);
const sec = rows.map((r) => r.app_s).sort((a, b) => a - b), pick = (p) => sec[Math.min(sec.length - 1, Math.ceil(p * sec.length) - 1)].toFixed(1);
const tok = (k) => rows.reduce((a, r) => a + r.usage[k], 0);
console.log(`\nThời gian model: giữa ${pick(0.5)}s, p95 ${pick(0.95)}s · token vào ${tok('input_tokens')} (+${tok('cache_read_input_tokens')} cache), ra ${tok('output_tokens')}`);
if (split === 'train') console.log('\nCa chưa đúng:'); if (split === 'train') for (const r of rows.filter((x) => !x.grade.dung)) console.log(`  ${r.prompt_id} rep${r.rep}: ${r.explanation.dung}`);
