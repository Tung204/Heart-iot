import { and, eq } from 'drizzle-orm';
import { DEFAULT_CARE_PERMISSIONS } from '@heart-iot/contracts';
import { CareRulesModule } from '../src/care-rules/care-rules.module';
import { CareSchedulerService } from '../src/care-rules/care-scheduler.service';
import { NotificationService } from '../src/notifications/notifications.service';
import { NotificationsModule } from '../src/notifications/notifications.module';
import { ENV, type AppEnv } from '../src/config/env';
import { DB, type AppDb } from '../src/database/database';
import {
  auditLogs,
  careLinks,
  careReminderCompletions,
  careReminders,
  deviceAssignments,
  devices,
  incidents,
  jobRuns,
  notificationOutbox,
  notificationPreferences,
  pushSubscriptions,
  subjects,
  subjectRules,
  telemetry,
} from '../src/database/schema';
import {
  createModuleTestApp,
  registerUser,
  type TestContext,
  type TestUser,
} from './test-app';

const PERMISSIONS = { ...DEFAULT_CARE_PERMISSIONS, canViewMeasurements: true, canViewAi: true };
const OWNER_ONLY = { ...DEFAULT_CARE_PERMISSIONS, canViewMeasurements: true };
const NOW = new Date('2026-11-20T11:10:00.000Z'); // 18:10 Asia/Ho_Chi_Minh
const SHARED_FROM = new Date('2026-11-01T00:00:00.000Z');
const DIGEST_NOW = new Date('2026-11-20T13:05:00.000Z'); // 20:05

describe('Scheduler chăm sóc (V9.2)', () => {
  let ctx: TestContext;
  let db: AppDb;
  let scheduler: CareSchedulerService;
  let notifications: NotificationService;
  let owner: TestUser;
  let caregiver: TestUser;
  let subjectId: string;
  let deviceId: string;
  let assignmentId: string;

  beforeAll(async () => {
    ctx = await createModuleTestApp([CareRulesModule, NotificationsModule]);
    db = ctx.app.get<AppDb>(DB);
    scheduler = ctx.app.get(CareSchedulerService);
    notifications = ctx.app.get(NotificationService);
    owner = await registerUser(ctx.app, { displayName: 'Chủ scheduler' });
    caregiver = await registerUser(ctx.app, { displayName: 'Người thân scheduler' });
    const subjectRows = await db
      .insert(subjects)
      .values({
        ownerUserId: owner.session.user.id,
        displayName: 'Bà scheduler',
        timezone: 'Asia/Ho_Chi_Minh',
      })
      .returning();
    subjectId = subjectRows[0]!.id;
    await db.insert(careLinks).values({
      subjectId,
      caregiverUserId: caregiver.session.user.id,
      invitedByUserId: owner.session.user.id,
      permissions: PERMISSIONS,
      status: 'active',
      acceptedAt: SHARED_FROM,
      sharedFrom: SHARED_FROM,
    });
    const deviceRows = await db
      .insert(devices)
      .values({
        serial: `SCHED-${crypto.randomUUID().slice(0, 8)}`,
        label: 'Thiết bị scheduler',
        credentialHash: 'hash',
        status: 'active',
        lastSeenAt: NOW,
      })
      .returning();
    deviceId = deviceRows[0]!.id;
    const assignmentRows = await db
      .insert(deviceAssignments)
      .values({
        deviceId,
        subjectId,
        assignedByUserId: owner.session.user.id,
        startedAt: new Date('2026-11-01T00:00:00Z'),
      })
      .returning();
    assignmentId = assignmentRows[0]!.id;
  });

  afterAll(async () => {
    await ctx.close();
  });

  beforeEach(async () => {
    await db.delete(notificationOutbox);
    await db.delete(jobRuns);
    await db.delete(auditLogs);
    await db.delete(subjectRules);
    await db.delete(telemetry);
    await db.delete(incidents);
    await db
      .update(devices)
      .set({ lastSeenAt: NOW })
      .where(eq(devices.id, deviceId));
    await db
      .update(careLinks)
      .set({ permissions: PERMISSIONS, status: 'active', revokedAt: null, sharedFrom: SHARED_FROM })
      .where(and(eq(careLinks.subjectId, subjectId), eq(careLinks.caregiverUserId, caregiver.session.user.id)));
  });

  async function setInactivity(overrides: Record<string, unknown> = {}) {
    const response = await owner.agent.put(`/api/v1/subjects/${subjectId}/care-rules/inactivity`).send({
      enabled: true,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      windowStart: '09:00',
      windowEnd: '18:00',
      minSteps: 50,
      graceMinutes: 30,
      ...overrides,
    });
    expect(response.status).toBe(200);
  }

  async function setDigest(overrides: Record<string, unknown> = {}) {
    const response = await owner.agent.put(`/api/v1/subjects/${subjectId}/care-rules/care_digest`).send({
      enabled: true,
      time: '20:00',
      ...overrides,
    });
    expect(response.status).toBe(200);
  }

  async function insertSample(
    measuredAt: string,
    steps: number,
    quality: { heart_rate: 'valid' | 'not_worn'; motion: 'valid' | 'sensor_error' } = {
      heart_rate: 'valid',
      motion: 'valid',
    },
  ) {
    await db.insert(telemetry).values({
      messageId: crypto.randomUUID(),
      deviceId,
      assignmentId,
      bootId: 'boot-sched',
      sequence: Math.floor(Date.parse(measuredAt) / 1000),
      measuredAt: new Date(measuredAt),
      receivedAt: NOW,
      clockStatus: 'synced',
      uptimeMs: 10_000,
      metrics: { heart_rate_bpm: 70, steps_since_boot: steps },
      quality,
      batteryPercent: 80,
      firmwareVersion: '0.1.0-test',
      isLate: false,
      isQuarantined: false,
      payloadHash: crypto.randomUUID(),
      source: 'test',
    });
  }

  /** Đeo máy suốt khung 09:00–18:00, mẫu mỗi 5 phút, tổng cộng đi `steps` bước. */
  async function insertWornDay(steps = 20) {
    const from = Date.parse('2026-11-20T02:00:00.000Z');
    await db.insert(telemetry).values(
      Array.from({ length: 109 }, (_, index) => {
        const measuredAt = new Date(from + index * 5 * 60_000);
        return {
          messageId: crypto.randomUUID(),
          deviceId,
          assignmentId,
          bootId: 'boot-day',
          sequence: index,
          measuredAt,
          receivedAt: measuredAt,
          clockStatus: 'synced' as const,
          uptimeMs: 40 * 24 * 3_600_000,
          metrics: { heart_rate_bpm: 70, steps_since_boot: index < 50 ? 0 : steps },
          quality: { heart_rate: 'valid' as const, motion: 'valid' as const },
          batteryPercent: 80,
          firmwareVersion: '0.1.0-test',
          payloadHash: crypto.randomUUID(),
          source: 'test',
        };
      }),
    );
  }

  async function notificationAudits(): Promise<number> {
    const rows = await db
      .select({ id: auditLogs.id })
      .from(auditLogs)
      .where(and(eq(auditLogs.action, 'care_rule.notification'), eq(auditLogs.targetId, subjectId)));
    return rows.length;
  }

  async function lastSkipReason(): Promise<string | null> {
    const rows = await db
      .select({ metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(and(eq(auditLogs.action, 'care_rule.skipped'), eq(auditLogs.targetId, subjectId)))
      .orderBy(auditLogs.createdAt);
    return (rows[rows.length - 1]?.metadata as { reason?: string } | undefined)?.reason ?? null;
  }

  it('gửi nhắc nhẹ khi ít bước, một lần/ngày, không tạo incident', async () => {
    await setInactivity();
    await insertWornDay(20);

    const first = await scheduler.runOnce(NOW);
    expect(first.skipped).toBe(false);
    expect(first.inactivity).toBe(1);
    const pending = await db.select().from(notificationOutbox);
    expect(pending).toHaveLength(2); // owner + caregiver
    expect(pending[0]).toMatchObject({
      kind: 'care_rule',
      incidentId: null,
      title: 'Nhắc vận động nhẹ',
      status: 'pending',
    });
    expect(pending[0]?.body).toContain('không phải cảnh báo khẩn');

    const sent = await notifications.processPending(20);
    expect(sent.sent).toBe(2);
    const ownerList = await owner.agent.get('/api/v1/notifications');
    expect(ownerList.body.items.some((item: { kind: string }) => item.kind === 'care_rule')).toBe(true);
    expect(await db.select().from(incidents)).toHaveLength(0);

    // Phút kế tiếp vẫn trong grace: dedupe theo ngày/người nhận, không thêm bản ghi.
    const second = await scheduler.runOnce(new Date(NOW.getTime() + 60_000));
    expect(second.skipped).toBe(false);
    const after = await db.select().from(notificationOutbox);
    expect(after).toHaveLength(2);
    expect(await notificationAudits()).toBe(1);

    // Cùng phút: job_runs chặn xử lý lần hai.
    const sameMinute = await scheduler.runOnce(NOW);
    expect(sameMinute.skipped).toBe(true);
  });

  it('không gửi khi offline, not_worn, không mẫu, đủ bước', async () => {
    await setInactivity();
    await db.update(devices).set({ lastSeenAt: new Date(NOW.getTime() - 3600_000) }).where(eq(devices.id, deviceId));
    await scheduler.runOnce(NOW);
    expect(await db.select().from(notificationOutbox)).toHaveLength(0);
    expect(await lastSkipReason()).toBe('offline');

    await db.delete(auditLogs);
    await db
      .update(devices)
      .set({ lastSeenAt: new Date(NOW.getTime() + 60_000) })
      .where(eq(devices.id, deviceId));
    await insertSample('2026-11-20T10:00:00.000Z', 20, { heart_rate: 'not_worn', motion: 'valid' });
    await scheduler.runOnce(new Date(NOW.getTime() + 60_000));
    expect(await db.select().from(notificationOutbox)).toHaveLength(0);
    expect(await lastSkipReason()).toBe('not_worn');

    await db.delete(auditLogs);
    await db.delete(telemetry);
    await db
      .update(devices)
      .set({ lastSeenAt: new Date(NOW.getTime() + 120_000) })
      .where(eq(devices.id, deviceId));
    await scheduler.runOnce(new Date(NOW.getTime() + 120_000));
    expect(await db.select().from(notificationOutbox)).toHaveLength(0);
    expect(await lastSkipReason()).toBe('no_data');

    await db.delete(auditLogs);
    await insertWornDay(200);
    await db
      .update(devices)
      .set({ lastSeenAt: new Date(NOW.getTime() + 180_000) })
      .where(eq(devices.id, deviceId));
    await scheduler.runOnce(new Date(NOW.getTime() + 180_000));
    expect(await db.select().from(notificationOutbox)).toHaveLength(0);
    expect(await lastSkipReason()).toBe('enough_steps');
  });

  it('gửi bản tin cuối ngày bằng template, không có AI/incident', async () => {
    await setDigest();
    await insertWornDay(120);
    const result = await scheduler.runOnce(DIGEST_NOW);
    expect(result.digests).toBe(1);
    const rows = await db.select().from(notificationOutbox);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      kind: 'care_digest',
      title: 'Bản tin chăm sóc cuối ngày',
    });
    expect(rows[0]?.body).toContain('Bản tin chăm sóc ngày 20/11/2026.');
    expect(rows[0]?.body).toContain('Bước chân:');
    expect(rows[0]?.body).toContain('Cảnh báo đang mở: 0.');
    expect(await db.select().from(incidents)).toHaveLength(0);

    expect(rows[0]?.body).toContain('Pin lần đo cuối: 80%.');

    // Các phút sau trong tối: không gửi lại và không ghi thêm audit mỗi phút.
    for (const minute of [1, 2, 3]) {
      await scheduler.runOnce(new Date(DIGEST_NOW.getTime() + minute * 60_000));
    }
    expect(await db.select().from(notificationOutbox)).toHaveLength(2);
    expect(await notificationAudits()).toBe(1);
  });

  it('bản tin chỉ tới người thân có cả quyền xem số đo và quyền xem trợ lý (FR-20)', async () => {
    await db
      .update(careLinks)
      .set({ permissions: { ...PERMISSIONS, canViewAi: false } })
      .where(eq(careLinks.subjectId, subjectId));
    await setDigest();
    await insertWornDay(120);
    await scheduler.runOnce(DIGEST_NOW);
    const rows = await db.select().from(notificationOutbox);
    expect(rows.map((row) => row.recipientUserId)).toEqual([owner.session.user.id]);
  });

  async function insertOpenFall() {
    await db.insert(incidents).values({
      subjectId,
      assignmentId,
      deviceId,
      deviceIncidentId: crypto.randomUUID(),
      type: 'fall',
      state: 'open',
      lastRevision: 1,
      detectedAt: new Date('2026-11-20T03:00:00.000Z'),
      lastEventAt: new Date('2026-11-20T03:00:00.000Z'),
    });
  }

  async function digestBodies() {
    const rows = await db.select().from(notificationOutbox);
    const bodyOf = (userId: string) => rows.find((row) => row.recipientUserId === userId)?.body ?? '';
    return {
      rows,
      owner: bodyOf(owner.session.user.id),
      caregiver: bodyOf(caregiver.session.user.id),
    };
  }

  it('bản tin cuối ngày: người thân chưa được chia sẻ cảnh báo không đọc được số cảnh báo', async () => {
    await db
      .update(careLinks)
      .set({ permissions: { ...PERMISSIONS, canReceiveAlerts: false } })
      .where(eq(careLinks.subjectId, subjectId));
    await setDigest();
    await insertWornDay(120);
    await insertOpenFall();
    await scheduler.runOnce(DIGEST_NOW);
    const bodies = await digestBodies();
    expect(bodies.owner).toContain('Cảnh báo đang mở: 1.');
    expect(bodies.caregiver).toContain('Cảnh báo: người quản lý chưa chia sẻ phần này với bạn.');
    expect(bodies.caregiver).not.toContain('Cảnh báo đang mở');
  });

  it('bản tin cuối tuần: gửi một lần đúng thứ, mỗi người một bản theo mốc chia sẻ của họ (FR-20)', async () => {
    // Người thân mới được chia sẻ từ 00:00 ngày 19/11 giờ Việt Nam → chỉ thấy 2 ngày.
    await db
      .update(careLinks)
      .set({ sharedFrom: new Date('2026-11-18T17:00:00.000Z') })
      .where(eq(careLinks.subjectId, subjectId));
    const response = await owner.agent
      .put(`/api/v1/subjects/${subjectId}/care-rules/care_digest_weekly`)
      .send({ enabled: true, weekday: 5, time: '20:00' });
    expect(response.status).toBe(200);
    await insertWornDay(1200);
    await insertSample('2026-11-16T03:00:00.000Z', 0);
    await insertOpenFall();

    // Thứ Năm và trước giờ gửi: chưa gửi.
    expect((await scheduler.runOnce(new Date(DIGEST_NOW.getTime() - 86_400_000))).digests).toBe(0);
    expect((await scheduler.runOnce(NOW)).digests).toBe(0);
    expect((await scheduler.runOnce(DIGEST_NOW)).digests).toBe(1);
    await scheduler.runOnce(new Date(DIGEST_NOW.getTime() + 60_000));

    const bodies = await digestBodies();
    expect(bodies.rows).toHaveLength(2);
    expect(bodies.rows[0]).toMatchObject({ kind: 'care_digest', title: 'Bản tin chăm sóc cuối tuần' });
    expect(bodies.owner).toContain('Bản tin chăm sóc 7 ngày, từ 14/11/2026 đến 20/11/2026.');
    expect(bodies.owner).toContain('Có số đo 2/7 ngày');
    expect(bodies.owner).toContain('Bước chân: 1.200');
    expect(bodies.owner).toContain('Cảnh báo ghi nhận: 1. Đang mở: 1.');
    expect(bodies.owner).not.toContain('chỉ tính từ lúc');
    expect(bodies.caregiver).toContain(
      'Bản này chỉ tính từ lúc bạn được chia sẻ dữ liệu: 00:00 ngày 19/11/2026.',
    );
    expect(bodies.caregiver).toContain('Có số đo 1/2 ngày');
  });

  it('lịch nhắc: tới giờ báo chủ hồ sơ; quá 30 phút chưa đánh dấu mới báo người thân; đã làm thì thôi', async () => {
    await db.delete(careReminders);
    const [reminder] = await db
      .insert(careReminders)
      .values({
        subjectId,
        kind: 'medication',
        title: 'Thuốc huyết áp',
        times: ['08:00', '23:50'],
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        startsOn: '2026-11-01',
        createdAt: new Date('2026-11-01T00:00:00.000Z'),
        updatedAt: new Date('2026-11-01T00:00:00.000Z'),
      })
      .returning();
    const at = (time: string) => new Date(`2026-11-20T${time}:00.000+07:00`);
    const sent = async () =>
      (await db.select().from(notificationOutbox).orderBy(notificationOutbox.createdAt)).map((row) => [
        row.recipientUserId === owner.session.user.id ? 'owner' : 'caregiver',
        row.title,
      ]);

    await scheduler.runOnce(at('07:59'));
    expect(await sent()).toEqual([]);
    for (const time of ['08:00', '08:01', '08:14', '08:29']) await scheduler.runOnce(at(time));
    expect(await sent()).toEqual([['owner', 'Đến giờ: Thuốc huyết áp']]);
    for (const time of ['08:30', '08:31']) await scheduler.runOnce(at(time));
    expect(await sent()).toEqual([
      ['owner', 'Đến giờ: Thuốc huyết áp'],
      ['caregiver', 'Chưa ghi nhận: Thuốc huyết áp'],
    ]);

    // Bật thông báo đẩy: nhận thêm qua kênh đó, màn hình khóa không lộ tên thuốc.
    const env = ctx.app.get<AppEnv>(ENV);
    Object.assign(env, { WEB_PUSH_ENABLED: true });
    await db.insert(notificationPreferences).values({ userId: owner.session.user.id, webPushCareEnabled: true });
    await db.insert(pushSubscriptions).values({
      userId: owner.session.user.id,
      endpoint: 'https://push.example.test/send/scheduler',
      p256dh: 'k'.repeat(40),
      auth: 'a'.repeat(20),
    });
    await db.delete(notificationOutbox);
    await db.update(careReminders).set({ times: ['09:00', '23:50'] });
    await scheduler.runOnce(at('09:00'));
    const both = await db.select().from(notificationOutbox);
    expect(both.map((row) => row.channel).sort()).toEqual(['in_app', 'web_push']);
    const pushed = both.find((row) => row.channel === 'web_push')!;
    expect(`${pushed.title} ${pushed.body}`).not.toContain('huyết áp');
    Object.assign(env, { WEB_PUSH_ENABLED: false });

    // Đã đánh dấu thì không báo "chưa ghi nhận", kể cả mốc 30 phút rơi sang hôm sau.
    await db.delete(notificationOutbox);
    await scheduler.runOnce(at('23:50'));
    await db.insert(careReminderCompletions).values({
      reminderId: reminder!.id,
      subjectId,
      occurrenceDate: '2026-11-20',
      scheduledTime: '23:50',
      status: 'done',
    });
    await scheduler.runOnce(new Date(at('23:50').getTime() + 31 * 60_000));
    expect(await sent()).toEqual([['owner', 'Đến giờ: Thuốc huyết áp']]);
    await db.delete(careReminders);
  });

  it('thu hồi quyền giữa lúc chờ → caregiver bị superseded', async () => {
    await setInactivity();
    await insertWornDay(20);
    await scheduler.runOnce(NOW);
    await db
      .update(careLinks)
      .set({ permissions: { ...PERMISSIONS, canViewMeasurements: false } })
      .where(and(eq(careLinks.subjectId, subjectId), eq(careLinks.caregiverUserId, caregiver.session.user.id)));
    await notifications.processPending(20);
    const rows = await db
      .select({ recipient: notificationOutbox.recipientUserId, status: notificationOutbox.status })
      .from(notificationOutbox);
    expect(rows.find((row) => row.recipient === owner.session.user.id)?.status).toBe('sent');
    expect(rows.find((row) => row.recipient === caregiver.session.user.id)?.status).toBe('superseded');
  });

  it('khi WEB_PUSH_ENABLED bật: chỉ xếp web_push nhóm chăm sóc cho người bật webPushCare và không lộ số đo', async () => {
    const env = ctx.app.get<AppEnv>(ENV);
    const previous = env.WEB_PUSH_ENABLED;
    (env as { WEB_PUSH_ENABLED: boolean }).WEB_PUSH_ENABLED = true;
    try {
      await db.delete(notificationPreferences);
      await db.delete(pushSubscriptions);
      await db.insert(notificationPreferences).values([
        { userId: owner.session.user.id, webPushEnabled: true, webPushCareEnabled: true },
        { userId: caregiver.session.user.id, webPushEnabled: true, webPushCareEnabled: false },
      ]);
      await db.insert(pushSubscriptions).values([
        {
          userId: owner.session.user.id,
          endpoint: `https://push.example.test/care/${crypto.randomUUID()}`,
          p256dh: 'BL7ELU24fJTAlH5Kyl8N6BDCac8u9li_U5PIwG963MOvdYs9s7LSzj8x_7v7RFdLZ9Eap50PiiyF5K0TDAis7t0',
          auth: 'juarI8x__VnHvsOgfeAPHg',
        },
        {
          userId: caregiver.session.user.id,
          endpoint: `https://push.example.test/care/${crypto.randomUUID()}`,
          p256dh: 'BL7ELU24fJTAlH5Kyl8N6BDCac8u9li_U5PIwG963MOvdYs9s7LSzj8x_7v7RFdLZ9Eap50PiiyF5K0TDAis7t0',
          auth: 'juarI8x__VnHvsOgfeAPHg',
        },
      ]);

      await setDigest();
      await insertWornDay(120);
      await scheduler.runOnce(DIGEST_NOW);

      const pushRows = await db
        .select()
        .from(notificationOutbox)
        .where(eq(notificationOutbox.channel, 'web_push'));
      expect(pushRows).toHaveLength(1);
      expect(pushRows[0]).toMatchObject({
        recipientUserId: owner.session.user.id,
        kind: 'care_digest',
        title: 'Bản tin chăm sóc',
      });
      expect(pushRows[0]?.body).not.toContain('120');
    } finally {
      (env as { WEB_PUSH_ENABLED: boolean }).WEB_PUSH_ENABLED = previous;
      await db.delete(pushSubscriptions);
      await db.delete(notificationPreferences);
    }
  });
});
