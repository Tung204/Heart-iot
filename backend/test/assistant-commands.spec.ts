import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { DEFAULT_CARE_PERMISSIONS } from '@heart-iot/contracts';
import type { AssistantCommandRequest, AssistantCommandResponse, AssistantPlanResponse } from '@heart-iot/contracts/assistant';
import { AssistantModule } from '../src/assistant/assistant.module';
import { ASSISTANT_AI_ADAPTER, type AssistantAiAdapter } from '../src/assistant/assistant-adapter';
import { AssistantPlannerService } from '../src/assistant/assistant-planner.service';
import { assistantCommands, auditLogs, careLinks, careReminders, sessions, subjects, users } from '../src/database/schema';
import { RemindersService } from '../src/reminders/reminders.service';
import { localDateKey } from '../src/measurements/insights';
import { createModuleTestApp, registerUser, TEST_ORIGIN, type TestContext, type TestUser } from './test-app';

const reminder = { kind: 'activity' as const, title: 'Đi bộ mẫu', note: null, times: ['07:00'], weekdays: [1, 2, 3, 4, 5, 6, 7], startsOn: '2090-01-01', endsOn: '2090-01-14', active: true };
function decision(intent: 'execute' | 'propose' = 'execute', status: 'ready' | 'clarification' | 'unsupported' = 'ready') {
  const plan: AssistantPlanResponse = { schemaVersion: 1, context: { today: localDateKey(new Date(), 'Asia/Ho_Chi_Minh'), timezone: 'Asia/Ho_Chi_Minh' }, provider: 'openai-compatible', model: 'fake', result: { schemaVersion: 1, status, message: status === 'clarification' ? 'Bạn chọn giờ nào?' : 'Hai nhóm lịch.', reminders: status === 'ready' ? [reminder, { ...reminder, times: ['08:30'] }] : [] } };
  return { intent, plan };
}
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((r) => { resolve = r; }); return { promise, resolve }; }

describe('Command tạo lịch — receipt, transaction và undo', () => {
  let ctx: TestContext;
  let owner: TestUser;
  let other: TestUser;
  let caregiver: TestUser;
  let subjectId: string;
  let planner: jest.SpyInstance;
  let reminders: RemindersService;
  beforeAll(async () => {
    ctx = await createModuleTestApp(AssistantModule);
    owner = await registerUser(ctx.app); other = await registerUser(ctx.app); caregiver = await registerUser(ctx.app);
    reminders = ctx.app.get(RemindersService);
    planner = jest.spyOn(ctx.app.get(AssistantPlannerService), 'commandPlan');
  });
  beforeEach(async () => {
    const [s] = await ctx.db.insert(subjects).values({ ownerUserId: owner.session.user.id, displayName: 'Hồ sơ tổng hợp', timezone: 'Asia/Ho_Chi_Minh' }).returning();
    subjectId = s!.id;
    planner.mockReset().mockResolvedValue(decision());
  });
  afterAll(async () => { jest.restoreAllMocks(); await ctx.close(); });
  const body = (text = 'Đặt hai lịch đi bộ'): AssistantCommandRequest => ({ schemaVersion: 1, requestKey: randomUUID(), text, history: [] });
  const post = (input: AssistantCommandRequest, user = owner, id = subjectId) => user.agent.post(`/api/v1/subjects/${id}/assistant/commands`).set('Origin', TEST_ORIGIN).send(input);
  const get = (key: string, user = owner, id = subjectId) => user.agent.get(`/api/v1/subjects/${id}/assistant/commands/${key}`);
  const undo = (key: string, user = owner) => user.agent.post(`/api/v1/subjects/${subjectId}/assistant/commands/${key}/undo`).set('Origin', TEST_ORIGIN).send({});
  const rows = () => ctx.db.select().from(careReminders).where(and(eq(careReminders.subjectId, subjectId), isNull(careReminders.archivedAt)));

  it('tạo nguyên batch, replay/GET đúng ID; không dùng lời model làm bằng chứng đã tạo', async () => {
    const input = body();
    const first = await post(input);
    expect(first.status).toBe(200);
    expect(first.body.status).toBe('created'); expect(first.body.reminders).toHaveLength(2);
    expect(first.body.message).toBe('Đã tạo 2 lịch nhắc.');
    expect((await post(input)).body).toEqual(first.body);
    expect((await get(input.requestKey)).body).toEqual(first.body);
    expect(await rows()).toHaveLength(2); expect(planner).toHaveBeenCalledTimes(1);
    const audit = await ctx.db.select().from(auditLogs).where(eq(auditLogs.action, 'assistant.command'));
    expect(JSON.stringify(audit)).not.toContain('Đi bộ mẫu');
  });

  it.each(['proposal', 'clarification', 'unsupported'] as const)('%s chưa ghi lịch', async (status) => {
    planner.mockResolvedValue(decision('propose', status === 'proposal' ? 'ready' : status));
    const response = await post(body());
    expect(response.status).toBe(200); expect(response.body.status).toBe(status);
    expect(response.body.reminders).toEqual([]); expect(await rows()).toHaveLength(0);
  });

  it('đề xuất giữ lý do của model và luôn nói rõ chưa tạo', async () => {
    planner.mockResolvedValue(decision('propose'));
    const response = await post(body());
    expect(response.body.message).toBe('Hai nhóm lịch. (Lịch này chưa được tạo.)');
  });

  it('lịch đang có đã nhắc đủ thì không tạo trùng, kể cả một phần của nhóm', async () => {
    await reminders.create(owner.session.user, subjectId, { ...reminder, title: 'ĐI BỘ MẪU', times: ['06:00', '07:00'], endsOn: null });
    const response = await post(body());
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'clarification', reminders: [], undoUntil: null });
    expect(response.body.message).toContain('Đã có lịch “ĐI BỘ MẪU” lúc 06:00, 07:00');
    expect(await rows()).toHaveLength(1);
  });

  it('câu nói rõ việc và giờ được tạo ngay cả khi AI hỏng; vẫn chặn trùng, đổi liều và người không có quyền', async () => {
    planner.mockRestore();
    const complete = jest
      .spyOn(ctx.app.get<AssistantAiAdapter>(ASSISTANT_AI_ADAPTER), 'complete')
      .mockRejectedValue(new Error('AI hỏng'));
    try {
      const sentence = 'Nhắc uống nước lúc 9 giờ sáng mỗi ngày nhé';
      const created = await post(body(sentence));
      expect(created.body).toMatchObject({ status: 'created', plan: { provider: 'rules', model: null } });
      expect((await rows()).map((row) => [row.title, row.times])).toEqual([['Uống nước', ['09:00']]]);
      expect((await post(body(sentence))).body.status).toBe('clarification');

      const proposal = await post(body('Nhắc đi bộ lúc 5 giờ chiều'));
      expect(proposal.body).toMatchObject({ status: 'proposal', plan: { provider: 'rules' } });
      expect(await rows()).toHaveLength(1);

      expect((await post(body('Nhắc tăng liều thuốc lúc 9 giờ sáng mỗi ngày'))).body.status).toBe('unsupported');
      expect((await post(body(sentence), other)).status).toBe(404);
      expect(complete).not.toHaveBeenCalled();
    } finally {
      complete.mockRestore();
      planner = jest.spyOn(ctx.app.get(AssistantPlannerService), 'commandPlan');
    }
  });

  it('accept tạo đúng đề xuất đang thấy, không gọi model; đề xuất đổi liều hoặc không có đề xuất thì không tạo', async () => {
    planner.mockRestore();
    const complete = jest.spyOn(ctx.app.get<AssistantAiAdapter>(ASSISTANT_AI_ADAPTER), 'complete');
    try {
      const proposal = (title: string) => ({ ...body('Đồng ý, tạo lịch này.'), mode: 'accept' as const, history: [{ text: 'Theo đơn', reply: { schemaVersion: 1 as const, status: 'ready' as const, message: 'Đề xuất.', reminders: [{ ...reminder, title }] } }] });
      const created = await post(proposal('Uống Amlodipin'));
      expect(created.body.status).toBe('created');
      expect((await rows()).map((row) => row.title)).toEqual(['Uống Amlodipin']);
      expect((await post(proposal('Tăng liều thuốc huyết áp'))).body.status).toBe('unsupported');
      expect((await post({ ...body(), mode: 'accept' })).status).toBe(422);
      expect(await rows()).toHaveLength(1);
      expect(complete).not.toHaveBeenCalled();
    } finally {
      complete.mockRestore();
      planner = jest.spyOn(ctx.app.get(AssistantPlannerService), 'commandPlan');
    }
  });

  it('photo chỉ đề xuất dù model muốn tạo ngay', async () => {
    planner.mockRestore();
    const adapter = ctx.app.get<AssistantAiAdapter>(ASSISTANT_AI_ADAPTER);
    const configured = jest.spyOn(adapter, 'isConfigured').mockReturnValue(true);
    const complete = jest.spyOn(adapter, 'complete').mockResolvedValue({ provider: 'openai-compatible', model: 'fake', content: JSON.stringify({ intent: 'execute', plan: { schemaVersion: 1, status: 'ready', message: 'Theo đơn.', reminders: [reminder] } }) });
    try {
      const response = await post({ ...body('Amlodipin 7 giờ sáng'), mode: 'photo' });
      expect(response.body.status).toBe('proposal');
      expect(await rows()).toHaveLength(0);
      expect(complete.mock.calls[0]?.[1]).toMatchObject({ reasoningEffort: 'low' });
    } finally {
      configured.mockRestore(); complete.mockRestore();
      planner = jest.spyOn(ctx.app.get(AssistantPlannerService), 'commandPlan');
    }
  });

  it('cùng key khác nội dung hoặc hồ sơ trả 409 trước model', async () => {
    const input = body(); await post(input);
    expect((await post({ ...input, text: 'Nội dung khác' })).status).toBe(409);
    const [s] = await ctx.db.insert(subjects).values({ ownerUserId: owner.session.user.id, displayName: 'Mẫu B' }).returning();
    expect((await post(input, owner, s!.id)).status).toBe(409);
    expect(planner).toHaveBeenCalledTimes(1);
  });

  it('caregiver 403, outsider 404 cho create/get/undo; không gọi model', async () => {
    await ctx.db.insert(careLinks).values({ subjectId, caregiverUserId: caregiver.session.user.id, invitedByUserId: owner.session.user.id, status: 'active', permissions: DEFAULT_CARE_PERMISSIONS });
    const input = body();
    expect((await post(input, caregiver)).status).toBe(403); expect((await post(input, other)).status).toBe(404);
    expect((await get(input.requestKey, caregiver)).status).toBe(403); expect((await get(input.requestKey, other)).status).toBe(404);
    expect((await undo(input.requestKey, caregiver)).status).toBe(403); expect((await undo(input.requestKey, other)).status).toBe(404);
    expect(planner).not.toHaveBeenCalled();
  });

  it('batch rollback khi lịch thứ hai lỗi; retry cùng key hoàn thành một batch', async () => {
    const original = reminders.createWithTx.bind(reminders);
    const writer = jest.spyOn(reminders, 'createWithTx').mockImplementationOnce(original).mockRejectedValueOnce(new Error('injected write failure'));
    const input = body(); expect((await post(input)).status).toBe(500);
    expect(await rows()).toHaveLength(0);
    expect((await get(input.requestKey)).body.status).toBe('processing');
    writer.mockRestore();
    expect((await post(input)).body.status).toBe('created'); expect(await rows()).toHaveLength(2);
  });

  it('pending chống gửi đôi, GET không gọi model; lease hết hạn được tiếp quản và worker cũ không ghi trùng', async () => {
    const gate = deferred<ReturnType<typeof decision>>(); const started = deferred<void>();
    planner.mockImplementationOnce(() => { started.resolve(); return gate.promise; });
    const input = body(); const first = post(input).then((r) => r);
    await started.promise;
    expect((await get(input.requestKey)).body.status).toBe('processing');
    expect((await post(input)).status).toBe(409);
    await ctx.db.update(assistantCommands).set({ leaseUntil: new Date(0) }).where(eq(assistantCommands.requestKey, input.requestKey));
    const recovered = await post(input); expect(recovered.body.status).toBe('created');
    gate.resolve(decision()); expect((await first).body).toEqual(recovered.body);
    expect(await rows()).toHaveLength(2);
  });

  it.each(['archive', 'timezone', 'disable', 'session'] as const)('%s thay đổi lúc model chạy không được ghi lịch', async (kind) => {
    const tempOwner = await registerUser(ctx.app);
    await ctx.db.update(subjects).set({ ownerUserId: tempOwner.session.user.id }).where(eq(subjects.id, subjectId));
    planner.mockImplementationOnce(async () => {
      if (kind === 'archive') await ctx.db.update(subjects).set({ archivedAt: new Date() }).where(eq(subjects.id, subjectId));
      if (kind === 'timezone') await ctx.db.update(subjects).set({ timezone: 'UTC' }).where(eq(subjects.id, subjectId));
      if (kind === 'disable') await ctx.db.update(users).set({ status: 'disabled' }).where(eq(users.id, tempOwner.session.user.id));
      if (kind === 'session') await ctx.db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.userId, tempOwner.session.user.id));
      return decision();
    });
    expect((await post(body(), tempOwner)).status).toBe(kind === 'archive' ? 404 : kind === 'timezone' ? 409 : 401);
    expect(await rows()).toHaveLength(0);
  });

  it('gỡ nguyên batch, lặp lại idempotent; retry create trả undone và không hồi sinh lịch', async () => {
    const input = body(); await post(input);
    const result = await undo(input.requestKey); expect(result.status).toBe(200); expect(result.body.status).toBe('undone');
    expect((await undo(input.requestKey)).body).toEqual(result.body);
    expect((await post(input)).body.status).toBe('undone'); expect(await rows()).toHaveLength(0);
  });

  it('hết hạn gỡ giữ nguyên nhóm lịch', async () => {
    const input = body(); const created = (await post(input)).body as AssistantCommandResponse;
    await ctx.db.update(assistantCommands).set({ result: { ...created, undoUntil: new Date(Date.now() - 1).toISOString() } }).where(eq(assistantCommands.requestKey, input.requestKey));
    expect((await undo(input.requestKey)).status).toBe(409);
    expect(await rows()).toHaveLength(2);
  });

  it('provider unavailable có receipt nhưng không ghi lịch', async () => {
    const failed = decision();
    failed.plan.result = { schemaVersion: 1, status: 'unavailable', reason: 'provider_error', message: 'Provider chưa phản hồi.', reminders: [] };
    planner.mockResolvedValue(failed);
    const input = body();
    expect((await post(input)).body.status).toBe('unavailable');
    expect((await post(input)).body.status).toBe('unavailable');
    expect(await rows()).toHaveLength(0); expect(planner).toHaveBeenCalledTimes(1);
  });

  it.each(['update', 'complete', 'uncomplete', 'archive'] as const)('%s sau tạo chặn undo cả nhóm', async (kind) => {
    const input = body(); const created = (await post(input)).body as AssistantCommandResponse;
    const id = created.reminders[0]!.id;
    if (kind === 'update') { await reminders.update(owner.session.user, subjectId, id, { title: 'Sửa mẫu' }); await reminders.update(owner.session.user, subjectId, id, { title: reminder.title }); }
    if (kind === 'complete' || kind === 'uncomplete') await reminders.complete(owner.session.user, subjectId, id, { date: reminder.startsOn, time: '07:00', status: 'done' });
    if (kind === 'uncomplete') await reminders.uncomplete(owner.session.user, subjectId, id, reminder.startsOn, '07:00');
    if (kind === 'archive') await reminders.remove(owner.session.user, subjectId, id);
    expect((await undo(input.requestKey)).status).toBe(409);
    expect(await rows()).toHaveLength(kind === 'archive' ? 1 : 2);
    expect((await get(input.requestKey)).body.status).toBe('created');
  });

  it('undo thắng trước thì update/complete không thể làm sống lại lịch', async () => {
    const input = body(); const created = (await post(input)).body as AssistantCommandResponse;
    await undo(input.requestKey);
    await expect(reminders.update(owner.session.user, subjectId, created.reminders[0]!.id, { active: true })).rejects.toMatchObject({ status: 404 });
    await expect(reminders.complete(owner.session.user, subjectId, created.reminders[0]!.id, { date: reminder.startsOn, time: '07:00', status: 'done' })).rejects.toMatchObject({ status: 404 });
  });
});
