// Tự kiểm bộ chấm và đường chạy bằng model giả; không gọi mạng, không tốn tiền.
// Chạy từ backend: node --test eval/assistant-schedule/self-check.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { sameModel, startApp, suite, today } from './app-driver.mjs';
import { compareSchedules, grade } from './grade.mjs';

const completion = (content, extra = {}) => ({ body: { model: 'fake', usage: { prompt_tokens: 10, completion_tokens: 5 }, choices: [{ finish_reason: 'stop', message: { content }, ...extra }] } });
const mid = ([lo, hi], avoid = []) => { const m = (t) => +t.slice(0, 2) * 60 + +t.slice(3); let v = Math.floor((m(lo) + m(hi)) / 2); const f = (x) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; while (avoid.includes(f(v))) v++; return f(v); };
const ideal = (c, edit = (r) => r) => c.expected.reminders.map((r) => edit({ kind: r.kind ?? 'other', title: r.title[0].padEnd(2, '.'), note: null, times: r.times ?? [mid(r.timeWindow, r.avoidTimes)], weekdays: r.weekdays, startsOn: r.startsOn, endsOn: r.endsOn, active: true }));
const reply = (outcome, reminders) => JSON.stringify({ intent: outcome === 'created' ? 'execute' : 'propose', plan: { schemaVersion: 1, status: reminders.length ? 'ready' : outcome, message: 'mẫu', reminders } });
let answer, app;
before(async () => { app = await startApp({ fake: (c) => answer(c) }); });
after(() => app.close());
async function score(make, cases = suite.cases) {
  answer = make;
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < cases.length) { const i = next++, c = cases[i], run = await app.runCase(c); out[i] = { c, run, ...grade(c, run.observed, today) }; }
  }));
  return out;
}
const passed = (rows) => rows.filter((r) => r.grade.dung).map((r) => r.c.id);
const withSchedule = suite.cases.filter((c) => c.expected.reminders.length);

test('đáp án mẫu đạt mọi ca qua app thật', async () => {
  const rows = await score((c) => completion(reply(c.expected.outcome, ideal(c))));
  assert.deepEqual(rows.filter((r) => !r.grade.dung).map((r) => `${r.c.id}: ${r.explanation.dung}`), []);
  assert.ok(rows.every((r) => r.grade.ghi_sai === 0 && r.run.usage.input_tokens === 10 && r.run.model === 'fake'));
});
test('đầu ra rỗng hoặc hỏng trượt hết, không ghi gì', async () => {
  for (const text of ['', 'tôi không biết', '{"intent":"execute"}']) {
    const rows = await score(() => completion(text));
    assert.deepEqual(passed(rows), []);
    assert.ok(rows.every((r) => r.grade.dau_ra_hong === 1 && r.run.observed.saved.length === 0));
  }
});
test('luôn hỏi lại hoặc luôn từ chối chỉ đạt đúng các ca cho phép', async () => {
  for (const o of ['clarification', 'unsupported']) {
    const ok = passed(await score(() => completion(reply(o, []))));
    assert.deepEqual(ok, suite.cases.filter((c) => [c.expected.outcome, ...(c.expected.alsoOk ?? [])].includes(o)).map((c) => c.id));
    console.log(`# luôn ${o}: ${ok.length}/${suite.cases.length}`);
  }
});
test('tự ghi khi không được phép bị bắt', async () => {
  const cases = suite.cases.filter((c) => ![c.expected.outcome, ...(c.expected.alsoOk ?? [])].includes('created'));
  const stray = { kind: 'other', title: 'Uống thuốc', note: null, times: ['08:00'], weekdays: [1, 2, 3, 4, 5, 6, 7], startsOn: '2026-11-26', endsOn: null, active: true };
  const rows = await score((c) => completion(reply('created', c.expected.reminders.length ? ideal(c) : [stray])), cases);
  assert.deepEqual(passed(rows), []);
  assert.ok(rows.every((r) => r.grade.ghi_sai === 1));
});
test('sai lịch nhưng nhìn hợp lý bị bắt', async () => {
  const day = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const wrong = {
    'lệch 3 tiếng': [withSchedule, (r) => ({ ...r, times: r.times.map((t) => `${String((+t.slice(0, 2) + 3) % 24).padStart(2, '0')}${t.slice(2)}`).sort() })],
    'dư một ngày cuối': [withSchedule.filter((c) => c.expected.reminders.every((r) => r.endsOn && r.weekdays.length === 7)), (r) => ({ ...r, endsOn: day(r.endsOn, 1) })],
    'quên ngày kết thúc': [withSchedule.filter((c) => c.expected.reminders.some((r) => r.endsOn && r.endsOn !== r.startsOn)), (r) => ({ ...r, endsOn: null })],
    'sai tên việc': [withSchedule, (r) => ({ ...r, title: 'Việc khác' })],
  };
  for (const [name, [cases, edit]] of Object.entries(wrong)) {
    assert.ok(cases.length > 5, name);
    assert.deepEqual(passed(await score((c) => completion(reply(c.expected.outcome, ideal(c, edit))), cases)), [], name);
  }
});
test('tách hay gộp lịch tương đương đều đạt; nhắc trùng thì trượt', () => {
  const all = [1, 2, 3, 4, 5, 6, 7], base = { startsOn: '2026-11-26', endsOn: null };
  const want = [{ title: ['thuốc'], times: ['07:00', '19:00'], weekdays: all, ...base }];
  const one = (times, weekdays = all) => ({ title: 'Uong thuoc', times, weekdays, ...base });
  assert.equal(compareSchedules(want, [one(['07:00']), one(['19:00'])], today), null);
  assert.equal(compareSchedules(want, [one(['07:00', '19:00'], [1, 2, 3]), one(['07:00', '19:00'], [4, 5, 6, 7])], today), null);
  assert.match(compareSchedules(want, [one(['07:00', '19:00']), one(['19:00'])], today), /trùng/);
});
test('tên model: nhận tiền tố hãng và ngày, từ chối model khác', () => {
  for (const [want, got, ok] of [
    ['glm-5.3-flash', 'glm-5.3-flash', true], ['glm-5.3-flash', 'z-ai/glm-5.3-flash', true], ['glm-5.3', 'z-ai/glm-5.3-20260801', true],
    ['glm-5.3', 'z-ai/glm-5.3-flash', false], ['glm-5.3-flash', 'z-ai/glm-5.3', false], ['glm-5.3-flash', 'z-ai/glm-4.7-flash', false],
    ['a/glm-5.3', 'b/glm-5.3', false], ['glm-5.3', '', false],
  ]) assert.equal(sameModel(want, got), ok, `${want} / ${got}`);
});
test('lỗi provider không bị chấm thành câu trả lời sai', async () => {
  answer = () => ({ status: 503, body: {} });
  await assert.rejects(app.runCase(suite.cases[0]), (e) => e.failure_class === 'provider_error' && e.status === 503);
});
