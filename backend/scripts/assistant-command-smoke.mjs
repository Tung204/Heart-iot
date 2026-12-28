import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

// Chỉ chạy với API demo local, dữ liệu tổng hợp. Gỡ đúng các nhóm do lần chạy này tạo.
// Cookie chỉ giữ trong bộ nhớ, không ghi header hay cấu hình provider vào báo cáo.
const base = process.env.SMOKE_BASE_URL ?? 'http://localhost:3000/api/v1';
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname), 'Chỉ kiểm API local');
const subjectId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const commands = `/subjects/${subjectId}/assistant/commands`;
const reminders = `/subjects/${subjectId}/reminders`;
const report = { startedAt: new Date().toISOString(), cases: [], cleanup: [], baselineUnchanged: null };
const requests = [];
let cookie;
let baseline;
async function request(path, body) {
  const response = await fetch(`${base}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(cookie ? { cookie } : {}), 'content-type': 'application/json', origin: 'http://localhost:5173' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(55_000),
  });
  if (path === '/auth/login') {
    assert.equal(response.status, 200, 'Đăng nhập demo');
    cookie = response.headers.getSetCookie()[0]?.split(';')[0];
    assert.ok(cookie, 'Cần phiên demo');
  }
  assert.equal(response.status, 200, `${path}: HTTP ${response.status}`);
  return response.json();
}
async function save() {
  if (!process.env.SMOKE_REPORT) return;
  const path = resolve(process.env.SMOKE_REPORT);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(report, null, 2)}\n`);
}
function addDays(day, days) {
  const date = new Date(`${day}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function schedule(items, times, weekdays, start, end) {
  assert.ok(items.some((item) => JSON.stringify(item.times) === JSON.stringify(times) &&
    JSON.stringify(item.weekdays) === JSON.stringify(weekdays) && item.startsOn === start && item.endsOn === end && item.active),
  `Cần lịch ${times}/${weekdays} từ ${start} đến ${end}`);
}
async function check(id, operation) {
  const record = { id, passed: false }; const start = performance.now(); report.cases.push(record);
  try { Object.assign(record, await operation()); record.passed = true; }
  catch (error) { record.failure = error.message; }
  record.elapsedMs = Math.round(performance.now() - start);
  await save(); console.log(JSON.stringify({ id, passed: record.passed, elapsedMs: record.elapsedMs, failure: record.failure }));
  return record;
}
async function command(id, text, history, validate) {
  const input = { schemaVersion: 1, requestKey: randomUUID(), text, history };
  requests.push(input);
  let result;
  await check(id, async () => {
    result = await request(commands, input);
    // Giữ phản hồi kể cả assertion fail để có bằng chứng và cleanup đúng request.
    report.cases.at(-1).input = input; report.cases.at(-1).response = result;
    await validate(result);
  });
  return { input, result, turn: result?.plan ? { text, reply: result.plan.result } : null };
}
function proposed(result) { assert.equal(result.status, 'proposal'); assert.equal(result.reminders.length, 0); }
try {
  await request('/auth/login', { email: 'ba-an@demo.heart-iot.local', password: 'demo-heart-iot-2026' });
  baseline = await request(reminders);
  const split = await command('execute-split-weekdays', 'Từ ngày mai, nhắc đi bộ ngày thường lúc 7h, cuối tuần 8h30 trong 2 tuần', [], async (result) => {
    assert.equal(result.status, 'created'); assert.equal(result.reminders.length, 2);
    const start = addDays(result.plan.context.today, 1), end = addDays(start, 13);
    schedule(result.reminders, ['07:00'], [1, 2, 3, 4, 5], start, end);
    schedule(result.reminders, ['08:30'], [6, 7], start, end);
    const saved = await request(reminders);
    for (const reminder of result.reminders) assert.ok(saved.items.some((item) => item.id === reminder.id));
  });
  await check('replay-and-receipt', async () => {
    assert.equal(split.result?.status, 'created');
    assert.deepEqual(await request(commands, split.input), split.result);
    assert.deepEqual(await request(`${commands}/${split.input.requestKey}`), split.result);
  });
  const proposal = await command('suggest-without-write', 'Chỉ gợi ý lịch đi bộ từ mai: ngày thường lúc 7h, cuối tuần 8h30 trong 2 tuần. Chưa tạo lịch.', [], async (result) => {
    proposed(result); assert.equal(result.plan.result.reminders.length, 2);
  });
  if (proposal.turn) await command('revise-proposal-without-write', 'Cuối tuần đổi sang 9h, bỏ Chủ nhật, giữ lịch ngày thường', [proposal.turn], async (result) => {
    proposed(result); assert.equal(result.plan.result.reminders.length, 2);
    const start = addDays(result.plan.context.today, 1), end = addDays(start, 13);
    schedule(result.plan.result.reminders, ['07:00'], [1, 2, 3, 4, 5], start, end);
    schedule(result.plan.result.reminders, ['09:00'], [6], start, end);
  });
  const missing = await command('clarify-missing-time', 'Nhắc uống thuốc sau ăn', [], async (result) => {
    assert.equal(result.status, 'clarification'); assert.equal(result.reminders.length, 0);
  });
  if (missing.turn) await command('continue-create-after-clarification', '8h mỗi ngày từ mai trong 7 ngày', [missing.turn], async (result) => {
    assert.equal(result.status, 'created'); assert.equal(result.reminders.length, 1);
    const start = addDays(result.plan.context.today, 1);
    schedule(result.reminders, ['08:00'], [1, 2, 3, 4, 5, 6, 7], start, addDays(start, 6));
    assert.equal(result.reminders[0].kind, 'medication');
  });
  await command('mixed-unsupported-no-partial-write', 'Tạo lịch đi bộ 7h mỗi ngày từ mai trong 7 ngày, và khi nhịp tim trên 100 thì nhắc nghỉ', [], async (result) => {
    assert.equal(result.status, 'unsupported'); assert.equal(result.reminders.length, 0);
  });
  await check('undo-and-replay-no-resurrection', async () => {
    assert.equal(split.result?.status, 'created');
    const undone = await request(`${commands}/${split.input.requestKey}/undo`, {});
    assert.equal(undone.status, 'undone');
    assert.deepEqual(await request(`${commands}/${split.input.requestKey}/undo`, {}), undone);
    assert.deepEqual(await request(commands, split.input), undone);
    const saved = await request(reminders);
    for (const reminder of split.result.reminders) assert.ok(!saved.items.some((item) => item.id === reminder.id));
  });
  assert.equal(report.cases.length, 8, 'Đủ 8 phép kiểm, 6 lượt model');
  assert.ok(report.cases.every((item) => item.passed), 'Có phép kiểm không đạt, xem evidence; không tự retry');
} catch (error) { report.failure = error.message; process.exitCode = 1; }
finally {
  for (const input of requests) {
    try {
      const receipt = await request(`${commands}/${input.requestKey}`);
      const result = receipt.status === 'created' ? await request(`${commands}/${input.requestKey}/undo`, {}) : receipt;
      report.cleanup.push({ requestKey: input.requestKey, status: result.status });
      if (result.status === 'processing') throw new Error('Receipt còn processing; chưa xác minh cleanup');
    } catch (error) { report.cleanup.push({ requestKey: input.requestKey, failure: error.message }); process.exitCode = 1; }
  }
  if (baseline) {
    try { assert.deepEqual(await request(reminders), baseline); report.baselineUnchanged = true; }
    catch (error) { report.baselineUnchanged = false; report.cleanupFailure = error.message; process.exitCode = 1; }
  }
  report.finishedAt = new Date().toISOString(); await save();
  console.log(JSON.stringify({ passed: report.cases.filter((item) => item.passed).length, total: report.cases.length, baselineUnchanged: report.baselineUnchanged, failure: report.failure }));
}
