// Dựng đúng app NestJS (AppModule, HTTP, quyền, transaction) với PGlite trong bộ nhớ và
// đồng hồ cố định. Chỉ nghe lén fetch tới model để lấy model/usage/nội dung, không sửa mã sản phẩm.
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { mock } from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
export const suite = JSON.parse(readFileSync(at('cases.json'), 'utf8'));
export const today = suite.clock.slice(0, 10);
const ORIGIN = 'http://localhost:5173';
const plus = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * Model trả về có đúng model đã yêu cầu không. Chấp nhận tiền tố hãng do bên trung gian thêm
 * ("z-ai/glm-5.3-flash" cho "glm-5.3-flash") và hậu tố ngày; khác tên model là sai.
 */
export function sameModel(requested, served) {
  if (served === requested) return true;
  const name = requested.includes('/') ? served : served.replace(/^[^/]+\//, '');
  const base = requested.replace(/-latest$|-0$/, '');
  return name === requested || (name.startsWith(base) && /^[-@](\d{8}|\d{4}-\d{2}-\d{2})$/.test(name.slice(base.length)));
}

/** Chỉ lấy AI_* từ .env; biến shell được ưu tiên. Không in giá trị. */
function aiEnv() {
  const file = at('../../../.env');
  if (!existsSync(file)) return;
  for (const [k, v] of Object.entries(require('dotenv').parse(readFileSync(file)))) if (k.startsWith('AI_')) process.env[k] ??= v;
}

/** fake: (testCase) => { status?, body } để tự kiểm, không gọi mạng. */
export async function startApp({ model, fake } = {}) {
  const build = at('../../build/src/app.module.js');
  const how = 'Chạy: pnpm --filter @heart-iot/api exec tsc -p tsconfig.json --outDir build';
  if (!existsSync(build)) throw new Error(`Chưa biên dịch. ${how}`);
  // Đo nhầm mã cũ thì điểm vô nghĩa: mã nguồn mới hơn bản biên dịch là dừng.
  const src = at('../../src/');
  const newest = Math.max(...readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.ts')).map((f) => statSync(src + f).mtimeMs));
  if (newest > statSync(build).mtimeMs) throw new Error(`backend/src đã đổi sau lần biên dịch. ${how}`);
  for (const k of Object.keys(process.env)) if (/^(DATABASE_URL|MQTT_|WEB_PUSH_|RETENTION_|PORT$|SESSION_TTL)/.test(k)) delete process.env[k];
  Object.assign(process.env, { NODE_ENV: 'test', PGLITE_MEMORY: 'true', WEB_ORIGIN: ORIGIN, TZ: 'UTC' });
  if (fake) Object.assign(process.env, { AI_BASE_URL: 'http://fake.invalid/v1', AI_API_KEY: 'fake', AI_MODEL: 'fake' });
  else aiEnv();
  if (model) process.env.AI_MODEL = model;
  if (!process.env.AI_BASE_URL || !process.env.AI_MODEL) throw new Error('Thiếu AI_BASE_URL hoặc AI_MODEL');

  // loadEnv tự tìm .env theo cwd; nạp ở thư mục tạm để cấu hình khác không lọt vào.
  const cwd = process.cwd();
  process.chdir(tmpdir());
  let mod;
  try {
    require('reflect-metadata');
    mod = {
      core: require('@nestjs/core'), orm: require('drizzle-orm'), app: require(build),
      cfg: require(at('../../build/src/configure-app.js')), env: require(at('../../build/src/config/env.js')),
      db: require(at('../../build/src/database/database.js')), schema: require(at('../../build/src/database/schema.js')),
    };
    mod.env.loadEnv();
  } finally { process.chdir(cwd); }

  const realFetch = globalThis.fetch;
  const calls = new AsyncLocalStorage();
  globalThis.fetch = async (url, init) => {
    const store = calls.getStore();
    if (!store || !String(url).endsWith('/chat/completions')) return realFetch(url, init);
    const call = { request: JSON.parse(init.body), started: performance.now() };
    store.calls.push(call);
    try {
      const response = fake
        ? (({ status = 200, body }) => new Response(JSON.stringify(body), { status }))(fake(store.testCase))
        : await realFetch(url, init);
      call.status = response.status;
      const text = await response.clone().text();
      try { call.body = JSON.parse(text); } catch { call.body = null; }
      return response;
    } finally { call.seconds = (performance.now() - call.started) / 1000; }
  };

  mock.timers.enable({ apis: ['Date'], now: Date.parse(suite.clock) });
  const app = await mod.core.NestFactory.create(mod.app.AppModule, { logger: false, abortOnError: false });
  const env = app.get(mod.env.ENV);
  const running = new Map();
  app.use((req, _res, next) => { const s = running.get(req.headers['x-eval-key']); return s ? calls.run(s, next) : next(); });
  mod.cfg.configureApp(app, env);
  await app.listen(0, '127.0.0.1');
  if (app.get(mod.db.DATABASE).kind !== 'pglite') throw new Error('Eval chỉ được dùng PGlite trong bộ nhớ');
  const base = `http://127.0.0.1:${app.getHttpServer().address().port}/api/v1`;
  const db = app.get(mod.db.DB);
  const { careReminders, careReminderCompletions, subjects } = mod.schema;

  async function runCase(c) {
    // Mỗi lần chạy một tài khoản và hồ sơ mới: không lẫn trạng thái, không chạm giới hạn theo user.
    const key = randomUUID();
    let cookie;
    const http = async (path, body) => {
      const res = await realFetch(base + path, { method: 'POST', body: JSON.stringify(body),
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-eval-key': key, ...(cookie ? { cookie } : {}) } });
      const json = await res.json();
      if (!res.ok) throw Object.assign(new Error(`${path.split('/').at(-1)}: HTTP ${res.status} ${json?.error?.code ?? ''}`), { failure_class: 'harness' });
      cookie ??= res.headers.getSetCookie()[0]?.split(';')[0];
      return json;
    };
    const session = await http('/auth/register', { email: `eval-${key}@example.test`, password: 'mat-khau-demo-123', displayName: 'Người dùng tổng hợp' });
    const [subject] = await db.insert(subjects).values({ ownerUserId: session.user.id, displayName: 'Hồ sơ tổng hợp', timezone: suite.timezone }).returning();
    const seeded = new Map();
    for (const r of c.subjectData?.reminders ?? []) seeded.set(r.title, await http(`/subjects/${subject.id}/reminders`, r));
    for (const h of c.subjectData?.usuallyDoneAt ?? []) {
      const r = seeded.get(h.title);
      let left = h.days;
      for (let i = 1; left > 0 && i < 60; i++) {
        const day = plus(today, -i);
        if (!r.weekdays.includes(new Date(`${day}T12:00:00Z`).getUTCDay() || 7)) continue;
        await db.insert(careReminderCompletions).values({ reminderId: r.id, subjectId: subject.id, occurrenceDate: day, scheduledTime: h.time, status: 'done', completedByUserId: session.user.id, completedAt: new Date(`${day}T${h.doneAt}:00+07:00`) });
        left--;
      }
    }
    const rows = () => db.select().from(careReminders).where(mod.orm.eq(careReminders.subjectId, subject.id));
    const before = new Map((await rows()).map((r) => [r.id, JSON.stringify(r)]));

    const store = { testCase: c, calls: [] };
    running.set(key, store);
    let res;
    try { res = await http(`/subjects/${subject.id}/assistant/commands`, { schemaVersion: 1, requestKey: randomUUID(), text: c.text, history: c.history }); }
    finally { running.delete(key); }
    const call = store.calls[0];
    if (store.calls.length !== 1) throw Object.assign(new Error(`cần đúng 1 lượt model, có ${store.calls.length}`), { failure_class: 'harness' });

    const u = call.body?.usage;
    const cached = u?.prompt_tokens_details?.cached_tokens ?? u?.prompt_cache_hit_tokens ?? 0;
    const usage = u ? { input_tokens: u.prompt_tokens - cached, output_tokens: u.completion_tokens, cache_read_input_tokens: cached, cache_creation_input_tokens: 0 } : undefined;
    const reason = res.status === 'unavailable' ? res.plan?.result?.reason : null;
    if (reason && reason !== 'invalid_output') {
      // Lỗi hạ tầng không phải lỗi hiểu câu: vào errors.jsonl, chỉ 429/5xx được thử lại.
      throw Object.assign(new Error(`provider: ${reason}${call.status ? ` HTTP ${call.status}` : ''}`), { status: call.status === 200 ? undefined : call.status, failure_class: reason === 'timeout' ? 'timeout' : 'provider_error' });
    }
    const after = await rows();
    const observed = {
      status: res.status, message: res.message,
      proposed: res.plan?.result?.reminders ?? [],
      saved: after.filter((r) => !before.has(r.id)),
      oldChanged: [...before].some(([id, old]) => JSON.stringify(after.find((r) => r.id === id)) !== old),
    };
    const choice = call.body?.choices?.[0];
    return {
      observed, model: call.body?.model, usage, app_s: call.seconds,
      stop_reason: choice?.finish_reason === 'length' ? 'max_tokens' : choice?.finish_reason,
      transcript: [
        ...call.request.messages.map((m) => ({ role: m.role, content: m.content })),
        { role: 'assistant', content: String(choice?.message?.content ?? ''), ...(choice?.message?.reasoning_content ? { thinking: choice.message.reasoning_content } : {}) },
        { role: 'tool_result', name: 'ket_qua_app', content: JSON.stringify({ ...observed, saved: observed.saved.map(({ title, kind, times, weekdays, startsOn, endsOn }) => ({ title, kind, times, weekdays, startsOn, endsOn })) }, null, 2) },
      ],
    };
  }
  return { runCase, model: env.AI_MODEL, close: async () => { await app.close(); mock.timers.reset(); globalThis.fetch = realFetch; } };
}
