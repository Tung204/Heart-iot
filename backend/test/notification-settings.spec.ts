import { eq } from 'drizzle-orm';
import { ENV, type AppEnv } from '../src/config/env';
import { DB, type AppDb } from '../src/database/database';
import { notificationPreferences, pushSubscriptions, sessions } from '../src/database/schema';
import { listPushRecipientIds } from '../src/notifications/push-recipients';
import { PUSH_TRANSPORT, PushTransportError, type PushTransport } from '../src/notifications/push-transport';
import { NotificationsModule } from '../src/notifications/notifications.module';
import {
  createModuleTestApp,
  registerUser,
  type TestContext,
  type TestUser,
} from './test-app';

const SUBSCRIPTION = {
  endpoint: 'https://push.example.test/send/abc-123',
  expirationTime: null,
  keys: {
    p256dh: 'BL7ELU24fJTAlH5Kyl8N6BDCac8u9li_U5PIwG963MOvdYs9s7LSzj8x_7v7RFdLZ9Eap50PiiyF5K0TDAis7t0',
    auth: 'juarI8x__VnHvsOgfeAPHg',
  },
};

describe('Tuỳ chọn thông báo và subscription Web Push', () => {
  let ctx: TestContext;
  let db: AppDb;
  let owner: TestUser;
  let other: TestUser;

  beforeAll(async () => {
    ctx = await createModuleTestApp([NotificationsModule]);
    db = ctx.app.get<AppDb>(DB);
    owner = await registerUser(ctx.app, { displayName: 'Chủ nhận thông báo' });
    other = await registerUser(ctx.app, { displayName: 'Người khác' });
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('mặc định in-app bật, Web Push tắt và không nhận subscription khi cờ tắt', async () => {
    const prefs = await owner.agent.get('/api/v1/me/notification-preferences');
    expect(prefs.status).toBe(200);
    expect(prefs.body).toEqual({
      inApp: true,
      webPush: false,
      webPushCare: false,
      webPushAvailable: false,
      webPushPublicKey: null,
    });

    const enable = await owner.agent
      .put('/api/v1/me/notification-preferences')
      .send({ webPush: true });
    expect(enable.status).toBe(409);

    const enableCare = await owner.agent
      .put('/api/v1/me/notification-preferences')
      .send({ webPushCare: true });
    expect(enableCare.status).toBe(409);

    const add = await owner.agent.post('/api/v1/me/push-subscriptions').send(SUBSCRIPTION);
    expect(add.status).toBe(409);

    const list = await owner.agent.get('/api/v1/me/push-subscriptions');
    expect(list.status).toBe(200);
    expect(list.body).toEqual({ available: false, items: [] });
  });

  it('bật cờ → lưu preference, đăng ký và xoá subscription; không trả endpoint/khóa', async () => {
    const env = ctx.app.get<AppEnv>(ENV);
    (env as { WEB_PUSH_ENABLED: boolean; WEB_PUSH_VAPID_PUBLIC_KEY?: string }).WEB_PUSH_ENABLED = true;
    (env as { WEB_PUSH_VAPID_PUBLIC_KEY?: string }).WEB_PUSH_VAPID_PUBLIC_KEY = 'test-public';

    const available = await owner.agent.get('/api/v1/me/notification-preferences');
    expect(available.body.webPushAvailable).toBe(true);

    const enabled = await owner.agent
      .put('/api/v1/me/notification-preferences')
      .send({ webPush: true });
    expect(enabled.status).toBe(200);
    expect(enabled.body).toMatchObject({
      inApp: true,
      webPush: true,
      webPushCare: false,
      webPushAvailable: true,
      webPushPublicKey: 'test-public',
    });
    const enabledCare = await owner.agent
      .put('/api/v1/me/notification-preferences')
      .send({ webPushCare: true });
    expect(enabledCare.status).toBe(200);
    expect(enabledCare.body).toMatchObject({
      inApp: true,
      webPush: true,
      webPushCare: true,
    });
    const prefRows = await db
      .select()
      .from(notificationPreferences)
      .where(eq(notificationPreferences.userId, owner.session.user.id));
    expect(prefRows[0]).toMatchObject({ webPushEnabled: true, webPushCareEnabled: true });

    const added = await owner.agent
      .post('/api/v1/me/push-subscriptions')
      .set('user-agent', 'Test Browser/1.0')
      .send(SUBSCRIPTION);
    expect(added.status).toBe(201);
    expect(added.body).toEqual({
      id: expect.any(String),
      endpointHost: 'push.example.test',
      createdAt: expect.any(String),
      lastUsedAt: null,
    });
    expect(JSON.stringify(added.body)).not.toContain(SUBSCRIPTION.endpoint);
    expect(JSON.stringify(added.body)).not.toContain(SUBSCRIPTION.keys.p256dh);

    const listed = await owner.agent.get('/api/v1/me/push-subscriptions');
    expect(listed.status).toBe(200);
    expect(listed.body).toMatchObject({ available: true, items: [added.body] });

    // Cùng endpoint nhưng tài khoản khác không được chiếm.
    const conflict = await other.agent.post('/api/v1/me/push-subscriptions').send(SUBSCRIPTION);
    expect(conflict.status).toBe(409);

    // Không xoá được subscription của người khác.
    expect(
      (await other.agent.delete(`/api/v1/me/push-subscriptions/${added.body.id}`)).status,
    ).toBe(404);
    expect(
      (await owner.agent.delete(`/api/v1/me/push-subscriptions/${added.body.id}`)).status,
    ).toBe(204);
    expect((await db.select().from(pushSubscriptions)).length).toBe(0);
  });

  it('đăng xuất là máy đó ngừng nhận; người khác đăng nhập cùng trình duyệt bật lại được', async () => {
    const first = await registerUser(ctx.app, { displayName: 'Người dùng trước' });
    const second = await registerUser(ctx.app, { displayName: 'Người dùng sau' });
    const input = { ...SUBSCRIPTION, endpoint: 'https://push.example.test/send/shared-browser' };
    const firstId = first.session.user.id;
    await first.agent.put('/api/v1/me/notification-preferences').send({ webPush: true });
    expect((await first.agent.post('/api/v1/me/push-subscriptions').send(input)).status).toBe(201);
    expect([...(await listPushRecipientIds(db, [firstId]))]).toEqual([firstId]);
    expect((await second.agent.post('/api/v1/me/push-subscriptions').send(input)).status).toBe(409);

    // Phiên chỉ hết hạn vì lâu không mở ứng dụng: vẫn phải nhận cảnh báo.
    await db.update(sessions).set({ expiresAt: new Date(0) }).where(eq(sessions.userId, firstId));
    expect((await listPushRecipientIds(db, [firstId])).size).toBe(1);

    // Phiên bị thu hồi (đăng xuất, mất máy): ngừng ngay.
    await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.userId, firstId));
    expect((await listPushRecipientIds(db, [firstId])).size).toBe(0);
    expect((await second.agent.post('/api/v1/me/push-subscriptions').send(input)).status).toBe(201);
    const rows = await db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, input.endpoint));
    expect(rows.map((row) => row.userId)).toEqual([second.session.user.id]);
  });

  it('gửi thử: đúng máy của mình, máy đã gỡ quyền thì xóa, có giới hạn tần suất', async () => {
    const user = await registerUser(ctx.app, { displayName: 'Người gửi thử' });
    const push = ctx.app.get<PushTransport>(PUSH_TRANSPORT);
    const send = jest.spyOn(push, 'send').mockResolvedValue(undefined);
    const add = (name: string) =>
      user.agent
        .post('/api/v1/me/push-subscriptions')
        .send({ ...SUBSCRIPTION, endpoint: `https://push.example.test/send/${name}` });
    const kept = (await add('kept')).body.id as string;
    const gone = (await add('gone')).body.id as string;
    const test = (agent: TestUser['agent'], id: string) =>
      agent.post(`/api/v1/me/push-subscriptions/${id}/test`);

    expect((await test(other.agent, kept)).status).toBe(404);
    expect(send).not.toHaveBeenCalled();
    expect((await test(user.agent, kept)).body).toEqual({ status: 'sent' });
    expect(send.mock.calls[0]![0].endpoint).toBe('https://push.example.test/send/kept');

    send.mockRejectedValueOnce(new PushTransportError({ statusCode: 410 }));
    expect((await test(user.agent, gone)).body).toEqual({ status: 'gone' });
    expect((await test(user.agent, gone)).status).toBe(404);
    send.mockRejectedValueOnce(new PushTransportError({ statusCode: 503 }));
    expect((await test(user.agent, kept)).body).toEqual({ status: 'failed' });

    for (let index = 0; index < 2; index += 1) await test(user.agent, kept);
    expect((await test(user.agent, kept)).status).toBe(429);
    send.mockRestore();
  });

  it('từ chối payload sai: inApp không tắt được, endpoint HTTP, khóa không phải base64url', async () => {
    const env = ctx.app.get<AppEnv>(ENV);
    (env as { WEB_PUSH_ENABLED: boolean }).WEB_PUSH_ENABLED = true;

    expect(
      (await owner.agent.put('/api/v1/me/notification-preferences').send({ inApp: false })).status,
    ).toBe(422);
    expect(
      (
        await owner.agent
          .post('/api/v1/me/push-subscriptions')
          .send({ ...SUBSCRIPTION, endpoint: 'http://push.example.test/send/abc' })
      ).status,
    ).toBe(422);
    expect(
      (
        await owner.agent
          .post('/api/v1/me/push-subscriptions')
          .send({ ...SUBSCRIPTION, keys: { p256dh: 'short', auth: 'short' } })
      ).status,
    ).toBe(422);
    expect(
      (await owner.agent.post('/api/v1/me/push-subscriptions').send({ ...SUBSCRIPTION, extra: 1 }))
        .status,
    ).toBe(422);
    expect(
      (
        await owner.agent
          .post('/api/v1/me/push-subscriptions')
          .send({ ...SUBSCRIPTION, endpoint: 'https://127.0.0.1/send/abc' })
      ).status,
    ).toBe(422);
  });
});
