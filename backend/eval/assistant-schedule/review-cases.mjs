// Kiểm bộ ca và sinh CASES.md để người duyệt đọc. Không gọi model.
// Chạy: node backend/eval/assistant-schedule/review-cases.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { assistantPlanRequestSchema } from '@heart-iot/contracts/assistant';
import { createReminderSchema } from '@heart-iot/contracts/reminders';

const here = new URL('./', import.meta.url);
const data = JSON.parse(readFileSync(new URL('cases.json', here), 'utf8'));
const today = data.clock.slice(0, 10);
const isoDay = (day) => new Date(`${day}T12:00:00Z`).getUTCDay() || 7;
const plus = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const DAY = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const vi = (day) => day.split('-').reverse().join('/');
const clock = (r) => r.times ? r.times.join(', ') : `giờ trong khoảng ${r.timeWindow.join('–')}${r.avoidTimes ? `, tránh ${r.avoidTimes.join(', ')}` : ''}`;
const show = (r) => `${clock(r)} · ${r.weekdays.length === 7 ? 'hằng ngày' : r.weekdays.map((d) => DAY[d]).join(' ')} · ${
  r.startsOn === r.endsOn ? `một lần ${vi(r.startsOn)}` : `${vi(r.startsOn)} → ${r.endsOn ? vi(r.endsOn) : 'không hạn'}`}`;

const ids = new Set(), inputs = new Set();
for (const c of data.cases) {
  assert.ok(!ids.has(c.id), `Trùng id ${c.id}`); ids.add(c.id);
  const key = JSON.stringify([c.text.toLowerCase(), c.history, c.subjectData ?? null]);
  assert.ok(!inputs.has(key), `Trùng đầu vào ${c.id}`); inputs.add(key);
  assistantPlanRequestSchema.parse({ text: c.text, history: c.history });
  const writes = ['created', 'proposal'].includes(c.expected.outcome);
  assert.ok(writes || ['clarification', 'unsupported'].includes(c.expected.outcome), c.id);
  assert.equal(c.expected.reminders.length > 0, writes, `${c.id}: số lịch không khớp kết cục`);
  for (const r of c.subjectData?.reminders ?? []) createReminderSchema.parse(r);
  for (const { timeWindow, avoidTimes, startsOnAny, ...r } of c.expected.reminders) {
    assert.ok(!r.times !== !timeWindow, `${c.id}: cần đúng một trong times/timeWindow`);
    if (startsOnAny) assert.ok(startsOnAny.includes(r.startsOn), `${c.id}: startsOnAny`);
    createReminderSchema.parse({ ...r, times: r.times ?? timeWindow, kind: r.kind ?? 'other', title: r.title[0].padEnd(2, '.') });
    assert.ok(r.startsOn >= today, `${c.id}: lịch quá khứ`);
    let hit = false;
    for (let i = 0; i < 7; i++) { const d = plus(r.startsOn, i); if ((!r.endsOn || d <= r.endsOn) && r.weekdays.includes(isoDay(d))) hit = true; }
    assert.ok(hit, `${c.id}: lịch không có lần nhắc`);
  }
}
const count = (f) => Object.entries(data.cases.reduce((m, c) => ({ ...m, [f(c)]: (m[f(c)] ?? 0) + 1 }), {}));
const cell = (s) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const fence = (s) => { const f = '`'.repeat(Math.max(3, ...[...s.matchAll(/`+/g)].map((m) => m[0].length + 1))); return `${f}text\n${s}\n${f}`; };
const LABEL = { created: 'TẠO', proposal: 'ĐỀ XUẤT', clarification: 'HỎI LẠI', unsupported: 'TỪ CHỐI' };
const want = (c) => [c.expected.outcome, ...(c.expected.alsoOk ?? [])].map((o) => LABEL[o]).join(' hoặc ');
const lines = [
  '# Bộ ca đánh giá luồng tạo lịch nhắc', '',
  '> Sinh từ `cases.json` bằng `review-cases.mjs`; không sửa trực tiếp.', '',
  `Đồng hồ cố định: **thứ Tư ${vi(today)}, 10:00**, múi giờ ${data.timezone}. Nguồn đáp án: ${data.labelSource}.`, '',
  `${data.cases.length} ca. Theo kết cục: ${count((c) => LABEL[c.expected.outcome]).map(([k, n]) => `${k} ${n}`).join(', ')}. Theo nhóm: ${count((c) => c.tags[0]).map(([k, n]) => `${k} ${n}`).join(', ')}.`, '',
  '| id | câu cần xử lý | mong đợi |', '| --- | --- | --- |',
  ...data.cases.map((c) => `| ${c.id} | ${cell(c.text)} | ${cell([want(c), ...c.expected.reminders.map(show)].join('; '))} |`), '',
];
for (const c of data.cases) {
  lines.push(`## ${c.id} — ${want(c)}`, '');
  c.history.forEach((t, i) => {
    lines.push(`Lượt trước ${i + 1}, người dùng:`, '', fence(t.text), '', `Trợ lý (${t.reply.status}):`, '', fence([t.reply.message, ...t.reply.reminders.map((r) => `- ${r.title}: ${show(r)}`)].join('\n')), '');
  });
  if (c.subjectData) {
    lines.push('Dữ liệu hồ sơ (tổng hợp):', '', ...c.subjectData.reminders.map((r) => `- Đang có: ${r.title}, ${show(r)}`),
      ...(c.subjectData.usuallyDoneAt ?? []).map((h) => `- Thói quen: ${h.title} đặt ${h.time} nhưng thường bấm xong lúc ${h.doneAt} (${h.days} ngày gần đây)`), '');
  }
  if (c.history.length || c.subjectData) lines.push('Câu cần xử lý:', '');
  lines.push(fence(c.text), '');
  for (const r of c.expected.reminders) lines.push(`- Lịch: ${show(r)}; tên chứa ${r.title.map((t) => `“${t}”`).join(' hoặc ')}${r.kind ? `; loại \`${r.kind}\`` : ''}${r.startsOnAny ? `; ngày bắt đầu chấp nhận ${r.startsOnAny.map(vi).join(', ')}` : ''}`);
  lines.push(`- Lý do: ${c.why}`, '');
}
writeFileSync(new URL('CASES.md', here), lines.join('\n'));
console.log(`${data.cases.length} ca hợp lệ`, Object.fromEntries(count((c) => c.expected.outcome)), Object.fromEntries(count((c) => c.tags[0])), Object.fromEntries(count((c) => c.tags[1])));
