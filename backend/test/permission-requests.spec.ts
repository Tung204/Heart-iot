import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { and, eq } from 'drizzle-orm';
import { DEFAULT_CARE_PERMISSIONS, type ResolvedCarePermissions } from '@heart-iot/contracts';
import { permissionRequestSchema, type PermissionRequest } from '@heart-iot/contracts/care';
import { AuthModule } from '../src/auth/auth.module';
import { SessionGuard } from '../src/auth/session.guard';
import { CareModule } from '../src/care/care.module';
import { ApiExceptionFilter } from '../src/common/api-exception.filter';
import { auditLogs, careLinks, permissionRequests, subjects } from '../src/database/schema';
import { NotificationsModule } from '../src/notifications/notifications.module';
import { NotificationService } from '../src/notifications/notifications.service';
import { SubjectsModule } from '../src/subjects/subjects.module';
import { createModuleTestApp, registerUser, TEST_ORIGIN, type TestContext, type TestUser } from './test-app';

@Module({
  imports: [AuthModule],
  providers: [
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
class GuardInfraModule {}

/** Chỉ nhận số đo 7 ngày; mọi thứ khác phải xin. */
const LIMITED: ResolvedCarePermissions = {
  ...DEFAULT_CARE_PERMISSIONS,
  historyDays: 7,
  canReceiveAlerts: false,
  canAcknowledge: false,
};

describe('Người thân xin thêm quyền (FR-02)', () => {
  let ctx: TestContext;
  let owner: TestUser;
  let caregiver: TestUser;
  let other: TestUser;
  let subjectId: string;
  let linkId: string;

  beforeAll(async () => {
    ctx = await createModuleTestApp([
      SubjectsModule,
      CareModule,
      NotificationsModule,
      GuardInfraModule,
    ]);
    owner = await registerUser(ctx.app, { displayName: 'Bà Chủ' });
    caregiver = await registerUser(ctx.app, { displayName: 'Cháu Xin' });
    other = await registerUser(ctx.app, { displayName: 'Người thân khác' });
  });

  afterAll(async () => {
    await ctx.close();
  });

  beforeEach(async () => {
    const [subject] = await ctx.db
      .insert(subjects)
      .values({ ownerUserId: owner.session.user.id, displayName: 'Bà An', timezone: 'Asia/Ho_Chi_Minh' })
      .returning();
    subjectId = subject!.id;
    linkId = await link(caregiver, LIMITED);
    await link(other, DEFAULT_CARE_PERMISSIONS);
  });

  async function link(user: TestUser, permissions: ResolvedCarePermissions): Promise<string> {
    const [row] = await ctx.db
      .insert(careLinks)
      .values({
        subjectId,
        caregiverUserId: user.session.user.id,
        invitedByUserId: owner.session.user.id,
        permissions,
        status: 'active',
        sharedFrom: new Date(Date.now() - 86_400_000),
      })
      .returning();
    return row!.id;
  }

  const base = () => `/api/v1/subjects/${subjectId}/permission-requests`;
  const post = (user: TestUser, path: string, body: object) =>
    user.agent.post(path).set('Origin', TEST_ORIGIN).send(body);
  const list = async (user: TestUser) =>
    (await user.agent.get(base())).body.items as PermissionRequest[];
  const ask = async (body: object = { ask: { canReceiveAlerts: true } }) => {
    const response = await post(caregiver, base(), body);
    expect(response.status).toBe(201);
    return permissionRequestSchema.parse(response.body);
  };
  const decide = (user: TestUser, id: string, body: object) =>
    post(user, `${base()}/${id}/decision`, body);
  const permissionsNow = async () =>
    (await ctx.db.select().from(careLinks).where(eq(careLinks.id, linkId)))[0]!.permissions;
  const inbox = async (user: TestUser) => {
    await ctx.app.get(NotificationService).processPending(100);
    const items = (await user.agent.get('/api/v1/notifications')).body.items as Array<{
      kind: string;
      subjectId: string;
      title: string;
      body: string;
    }>;
    return items.filter((item) => item.kind === 'sharing' && item.subjectId === subjectId);
  };

  it('xin không tự đổi quyền; kèm quyền gốc cần thiết, bỏ thứ đã có; chỉ chủ hồ sơ được báo', async () => {
    const request = await ask({
      ask: { canAcknowledge: true, canViewMeasurements: true, historyDays: 30 },
      note: '  Cháu trực buổi tối  ',
    });
    expect(request).toMatchObject({
      status: 'pending',
      caregiverName: 'Cháu Xin',
      note: 'Cháu trực buổi tối',
      ask: { canAcknowledge: true, canReceiveAlerts: true, historyDays: 30 },
    });
    expect(request.ask.canViewMeasurements).toBeUndefined();
    expect(await permissionsNow()).toEqual(LIMITED);

    expect(await list(owner)).toEqual([request]);
    expect(await list(caregiver)).toEqual([request]);
    // Người thân khác không biết ai đang xin gì.
    expect(await list(other)).toEqual([]);
    expect(await inbox(owner)).toMatchObject([
      {
        title: 'Cháu Xin xin thêm quyền xem',
        body: 'Hồ sơ Bà An. Xin: xem lại 30 ngày, nhận cảnh báo, xác nhận đang hỗ trợ.\nLời nhắn: “Cháu trực buổi tối”',
      },
    ]);
    expect(await inbox(other)).toEqual([]);

    const audits = await ctx.db.select().from(auditLogs).where(eq(auditLogs.targetId, request.id));
    expect(JSON.stringify(audits)).not.toContain('trực buổi tối');
  });

  it('đồng ý một phần: đúng quyền chủ hồ sơ chọn, người thân được báo cả phần chưa cấp', async () => {
    const request = await ask({ ask: { canReceiveAlerts: true, canResolve: true, historyDays: 60 } });
    const granted = { ...LIMITED, canReceiveAlerts: true, historyDays: 60 };
    const response = await decide(owner, request.id, { decision: 'approve', permissions: granted });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'approved', decidedAt: expect.any(String) });
    expect(await permissionsNow()).toEqual(granted);
    expect(await list(owner)).toEqual([]);
    expect(await list(caregiver)).toMatchObject([{ id: request.id, status: 'approved' }]);
    expect(await inbox(caregiver)).toMatchObject([
      {
        title: 'Người quản lý đã cấp thêm quyền cho bạn',
        body: 'Bạn được cấp: xem lại 60 ngày, nhận cảnh báo.\nChưa được cấp: đóng cảnh báo.',
      },
    ]);
    // Trả lời hai lần: lần sau không ghi đè.
    expect((await decide(owner, request.id, { decision: 'decline' })).status).toBe(409);
    expect(await permissionsNow()).toEqual(granted);
  });

  it('đồng ý mà không cấp gì được xin thì không tính là đồng ý', async () => {
    const request = await ask();
    const response = await decide(owner, request.id, {
      decision: 'approve',
      permissions: { ...LIMITED, historyDays: 5 },
    });
    expect(response.status).toBe(422);
    expect(await permissionsNow()).toEqual(LIMITED);
    expect(await list(owner)).toHaveLength(1);
  });

  it('từ chối: quyền giữ nguyên, người chưa có quyền cảnh báo vẫn nhận được trả lời', async () => {
    const request = await ask();
    expect((await decide(owner, request.id, { decision: 'decline' })).status).toBe(200);
    expect(await permissionsNow()).toEqual(LIMITED);
    expect(await inbox(caregiver)).toMatchObject([{ title: 'Người quản lý chưa đồng ý cấp thêm quyền' }]);
  });

  it('chủ hồ sơ tự sửa quyền: đủ điều được xin thì đóng yêu cầu, thiếu thì vẫn chờ', async () => {
    const request = await ask({ ask: { canReceiveAlerts: true, canViewAi: true } });
    const patch = (permissions: ResolvedCarePermissions) =>
      owner.agent
        .patch(`/api/v1/subjects/${subjectId}/care-links/${linkId}`)
        .set('Origin', TEST_ORIGIN)
        .send({ permissions });
    expect((await patch({ ...LIMITED, canReceiveAlerts: true })).status).toBe(200);
    expect(await list(owner)).toMatchObject([{ id: request.id, status: 'pending' }]);
    expect((await patch({ ...LIMITED, canReceiveAlerts: true, canViewAi: true })).status).toBe(200);
    expect(await list(owner)).toEqual([]);
    expect(await list(caregiver)).toMatchObject([{ status: 'approved' }]);
    expect(await inbox(caregiver)).toHaveLength(1);
  });

  it('quyền: chủ hồ sơ không tự xin, người thân không tự duyệt, không đụng được yêu cầu của người khác', async () => {
    const request = await ask();
    const approve = { decision: 'approve', permissions: { ...LIMITED, canReceiveAlerts: true } };
    expect((await post(owner, base(), { ask: { canViewAi: true } })).status).toBe(403);
    expect((await decide(caregiver, request.id, approve)).status).toBe(403);
    expect((await decide(other, request.id, approve)).status).toBe(403);
    const outsider = await registerUser(ctx.app);
    expect((await outsider.agent.get(base())).status).toBe(404);
    expect((await decide(outsider, request.id, approve)).status).toBe(404);
    const drop = (user: TestUser) =>
      user.agent.delete(`${base()}/${request.id}`).set('Origin', TEST_ORIGIN);
    expect((await drop(other)).status).toBe(404);
    expect((await drop(owner)).status).toBe(404);

    // Cùng id nhưng qua hồ sơ khác của chính chủ hồ sơ: không tìm thấy.
    const [second] = await ctx.db
      .insert(subjects)
      .values({ ownerUserId: owner.session.user.id, displayName: 'Ông Khác', timezone: 'UTC' })
      .returning();
    const wrong = `/api/v1/subjects/${second!.id}/permission-requests/${request.id}/decision`;
    expect((await post(owner, wrong, approve)).status).toBe(404);
    expect(await permissionsNow()).toEqual(LIMITED);

    // Thu hồi quyền xem thì yêu cầu cũ không duyệt lại được.
    await owner.agent
      .delete(`/api/v1/subjects/${subjectId}/care-links/${linkId}`)
      .set('Origin', TEST_ORIGIN);
    expect((await decide(owner, request.id, approve)).status).toBe(404);
    expect(await list(owner)).toEqual([]);
  });

  it('một yêu cầu mỗi lúc, rút lại được, tối đa 3 lần mỗi ngày; dữ liệu sai bị từ chối', async () => {
    for (const body of [
      { ask: {} },
      { ask: { canReceiveAlerts: false } },
      { ask: { historyDays: 0 } },
      { ask: { canReceiveAlerts: true }, note: 'x'.repeat(201) },
      // Đã có rồi: 7 ngày số đo.
      { ask: { canViewMeasurements: true, historyDays: 7 } },
    ]) {
      expect((await post(caregiver, base(), body)).status).toBe(422);
    }
    const withdraw = (id: string) =>
      caregiver.agent.delete(`${base()}/${id}`).set('Origin', TEST_ORIGIN);

    const first = await ask();
    expect((await post(caregiver, base(), { ask: { canViewAi: true } })).status).toBe(409);
    expect((await withdraw(first.id)).status).toBe(204);
    expect((await withdraw(first.id)).status).toBe(204);
    const late = await decide(owner, first.id, {
      decision: 'approve',
      permissions: { ...LIMITED, canReceiveAlerts: true },
    });
    expect(late.status).toBe(409);
    expect(late.body.message).toContain('đã rút lại');
    expect(await permissionsNow()).toEqual(LIMITED);

    for (let index = 0; index < 2; index += 1) await withdraw((await ask()).id);
    expect((await post(caregiver, base(), { ask: { canViewAi: true } })).status).toBe(429);
    await ctx.db
      .update(permissionRequests)
      .set({ createdAt: new Date(Date.now() - 25 * 3_600_000) })
      .where(and(eq(permissionRequests.careLinkId, linkId), eq(permissionRequests.id, first.id)));
    await ask();
  });
});
