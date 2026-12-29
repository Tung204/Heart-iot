import request from 'supertest';
import { eq } from 'drizzle-orm';
import { createTestApp, loginUser, registerUser, TEST_ORIGIN, type TestContext, type TestUser } from './test-app';
import { auditLogs, users } from '../src/database/schema';

const API = '/api/v1';
const NEW_PASSWORD = 'mat-khau-dat-lai-789';

/** FR-01 — quên mật khẩu bằng mã khôi phục tự cất, không cần email. */
describe('Mã khôi phục mật khẩu', () => {
  let ctx: TestContext;

  // Mỗi test một app: bộ đếm theo IP nằm trong bộ nhớ, không để test này khóa test kia.
  beforeEach(async () => {
    ctx = await createTestApp();
  });
  afterEach(async () => {
    await ctx.close();
  });

  const createCode = (user: TestUser, currentPassword = user.password) =>
    user.agent.post(`${API}/me/recovery-code`).set('Origin', TEST_ORIGIN).send({ currentPassword });

  const recover = (email: string, code: string, newPassword = NEW_PASSWORD) =>
    request(ctx.app.getHttpServer())
      .post(`${API}/auth/recover`)
      .set('Origin', TEST_ORIGIN)
      .send({ email, code, newPassword });

  async function codeOf(user: TestUser): Promise<string> {
    const response = await createCode(user);
    expect(response.status).toBe(200);
    return response.body.code as string;
  }

  it('chưa đăng nhập không xem hay tạo được mã', async () => {
    const anon = request(ctx.app.getHttpServer());
    expect((await anon.get(`${API}/me/recovery-code`)).status).toBe(401);
    const create = await anon
      .post(`${API}/me/recovery-code`)
      .set('Origin', TEST_ORIGIN)
      .send({ currentPassword: 'x' });
    expect(create.status).toBe(401);
  });

  it('mã 20 chữ số chỉ trả một lần, DB giữ bản băm, trạng thái không lộ mã', async () => {
    const user = await registerUser(ctx.app);
    const before = await user.agent.get(`${API}/me/recovery-code`);
    expect(before.body).toEqual({ createdAt: null });

    const created = await createCode(user);
    expect(created.status).toBe(200);
    expect(created.body.code).toMatch(/^\d{4}( \d{4}){4}$/);

    const status = await user.agent.get(`${API}/me/recovery-code`);
    expect(status.body).toEqual({ createdAt: created.body.createdAt });

    const digits = String(created.body.code).replace(/ /g, '');
    const [row] = await ctx.db.select().from(users).where(eq(users.id, user.session.user.id));
    expect(row?.recoveryCodeHash).toMatch(/^scrypt\$/);
    const stored = JSON.stringify([row, await ctx.db.select().from(auditLogs)]);
    expect(stored).not.toContain(digits);
    expect(stored).not.toContain(created.body.code);
    expect(JSON.stringify((await user.agent.get(`${API}/me`)).body)).not.toContain('recovery');
  });

  it('tạo mã phải đúng mật khẩu; dò 10 lần thì bị chặn', async () => {
    const user = await registerUser(ctx.app);
    for (let i = 0; i < 10; i += 1) {
      const wrong = await createCode(user, 'sai-mat-khau-999');
      expect(wrong.status).toBe(400);
    }
    expect((await createCode(user)).status).toBe(429);
    expect((await user.agent.get(`${API}/me/recovery-code`)).body.createdAt).toBeNull();
  });

  it('đặt lại mật khẩu: vào được ngay, phiên cũ và mật khẩu cũ hết hiệu lực, có mã mới', async () => {
    const user = await registerUser(ctx.app);
    const code = await codeOf(user);

    // Gõ lại từ giấy: gạch nối và khoảng trắng tùy ý, email khác hoa thường.
    const typed = ` ${code.replace(/ /g, '-')} `;
    const response = await recover(user.email.toUpperCase(), typed);
    expect(response.status).toBe(200);
    expect(response.body.user.id).toBe(user.session.user.id);
    expect(response.headers['set-cookie']?.[0]).toContain('HttpOnly');
    expect(response.body.recoveryCode.code).not.toBe(code);

    expect((await user.agent.get(`${API}/me`)).status).toBe(401);
    const oldPassword = await request(ctx.app.getHttpServer())
      .post(`${API}/auth/login`)
      .set('Origin', TEST_ORIGIN)
      .send({ email: user.email, password: user.password });
    expect(oldPassword.status).toBe(401);
    await loginUser(ctx.app, user.email, NEW_PASSWORD);

    // Mã cũ dùng một lần; mã mới trong response dùng được cho lần sau.
    expect((await recover(user.email, code)).status).toBe(400);
    const again = await recover(user.email, response.body.recoveryCode.code, 'mat-khau-lan-ba-000');
    expect(again.status).toBe(200);
  });

  it('email lạ, chưa tạo mã và sai mã trả cùng một lỗi', async () => {
    const withCode = await registerUser(ctx.app);
    await codeOf(withCode);
    const withoutCode = await registerUser(ctx.app);
    const wrong = '0000 0000 0000 0000 0000';
    const bodies = [];
    for (const email of [withCode.email, withoutCode.email, 'khong-co@example.com']) {
      const response = await recover(email, wrong);
      expect(response.status).toBe(400);
      bodies.push({ code: response.body.code, message: response.body.message });
    }
    expect(new Set(bodies.map((body) => JSON.stringify(body))).size).toBe(1);
    await loginUser(ctx.app, withCode.email, withCode.password);
  });

  it('tạo mã mới thì mã cũ hết dùng', async () => {
    const user = await registerUser(ctx.app);
    const first = await codeOf(user);
    const second = await codeOf(user);
    expect((await recover(user.email, first)).status).toBe(400);
    expect((await recover(user.email, second)).status).toBe(200);
  });

  it('đổi mật khẩu thì mã đã tạo trước đó hết dùng, kể cả mã do người khác tạo sẵn', async () => {
    const user = await registerUser(ctx.app);
    const planted = await codeOf(user);
    const changed = await user.agent
      .post(`${API}/me/password`)
      .set('Origin', TEST_ORIGIN)
      .send({ currentPassword: user.password, newPassword: NEW_PASSWORD });
    expect(changed.status).toBe(204);

    expect((await user.agent.get(`${API}/me/recovery-code`)).body).toEqual({ createdAt: null });
    expect((await recover(user.email, planted, 'ke-gian-dat-lai-123')).status).toBe(400);
    // Chủ tài khoản tạo mã mới bằng mật khẩu mới và dùng được.
    const fresh = await createCode(user, NEW_PASSWORD);
    expect(fresh.status).toBe(200);
    expect((await recover(user.email, fresh.body.code, 'mat-khau-lan-ba-456')).status).toBe(200);
  });

  it('hai request cùng một mã: chỉ một request đổi được mật khẩu', async () => {
    const user = await registerUser(ctx.app);
    const code = await codeOf(user);
    const results = await Promise.all([
      recover(user.email, code, 'mat-khau-thu-nhat-1'),
      recover(user.email, code, 'mat-khau-thu-hai-22'),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
  });

  it('10 lần thử từ một IP thì chặn, kể cả mã đúng; đăng nhập bình thường không bị khóa', async () => {
    const user = await registerUser(ctx.app);
    const code = await codeOf(user);
    const statuses = await Promise.all(
      Array.from({ length: 10 }, () => recover(user.email, '1111 1111 1111 1111 1111')),
    );
    expect(statuses.every((r) => r.status === 400)).toBe(true);
    const blocked = await recover(user.email, code);
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toContain('mã khôi phục');
    await loginUser(ctx.app, user.email, user.password);
  });

  it('tài khoản bị khóa không tự mở lại bằng mã; mật khẩu giữ nguyên', async () => {
    const user = await registerUser(ctx.app);
    const code = await codeOf(user);
    const id = user.session.user.id;
    await ctx.db.update(users).set({ status: 'disabled' }).where(eq(users.id, id));
    expect((await recover(user.email, code)).status).toBe(403);
    await ctx.db.update(users).set({ status: 'active' }).where(eq(users.id, id));
    await loginUser(ctx.app, user.email, user.password);
  });

  it('mã thiếu số hoặc mật khẩu mới quá ngắn bị 422; origin lạ bị chặn', async () => {
    const user = await registerUser(ctx.app);
    const code = await codeOf(user);
    expect((await recover(user.email, '1234 5678')).status).toBe(422);
    expect((await recover(user.email, `${code} 9`)).status).toBe(422);
    expect((await recover(user.email, code, 'ngan')).status).toBe(422);
    const foreign = await request(ctx.app.getHttpServer())
      .post(`${API}/auth/recover`)
      .set('Origin', 'https://evil.example')
      .send({ email: user.email, code, newPassword: NEW_PASSWORD });
    expect(foreign.status).toBe(403);
  });

  it('nhật ký ghi lần đặt lại và lần sai, không chứa mã hay mật khẩu', async () => {
    const user = await registerUser(ctx.app);
    const code = await codeOf(user);
    await recover(user.email, '2222 2222 2222 2222 2222');
    await recover(user.email, code);
    const logs = (await ctx.db.select().from(auditLogs)).filter(
      (row) => row.action === 'auth.password_recover',
    );
    expect(logs.map((row) => row.outcome).sort()).toEqual(['failed', 'success']);
    const text = JSON.stringify(logs);
    expect(text).not.toContain(NEW_PASSWORD);
    expect(text).not.toContain(code);
  });
});
