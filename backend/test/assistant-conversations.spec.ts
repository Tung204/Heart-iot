import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { DEFAULT_CARE_PERMISSIONS } from '@heart-iot/contracts';
import { ASSISTANT_CONVERSATION_LIMIT, assistantConversationSchema } from '@heart-iot/contracts/assistant';
import { AssistantModule } from '../src/assistant/assistant.module';
import { ASSISTANT_AI_ADAPTER, type AssistantAiAdapter } from '../src/assistant/assistant-adapter';
import { assistantConversations, assistantMessages, careLinks, careReminders, subjects } from '../src/database/schema';
import { createModuleTestApp, registerUser, TEST_ORIGIN, type TestContext, type TestUser } from './test-app';

describe('Lịch sử trò chuyện với trợ lý', () => {
  let ctx: TestContext;
  let owner: TestUser;
  let caregiver: TestUser;
  let stranger: TestUser;
  let subjectId: string;

  beforeAll(async () => {
    ctx = await createModuleTestApp(AssistantModule);
    [owner, caregiver, stranger] = [await registerUser(ctx.app), await registerUser(ctx.app), await registerUser(ctx.app)];
    // Không gọi model: câu hỏi trong bài dùng hướng dẫn soạn sẵn hoặc bản theo mẫu.
    const adapter = ctx.app.get<AssistantAiAdapter>(ASSISTANT_AI_ADAPTER);
    jest.spyOn(adapter, 'isConfigured').mockReturnValue(false);
  });
  beforeEach(async () => {
    const [row] = await ctx.db
      .insert(subjects)
      .values({ ownerUserId: owner.session.user.id, displayName: 'Hồ sơ tổng hợp', timezone: 'Asia/Ho_Chi_Minh' })
      .returning();
    subjectId = row!.id;
  });
  afterAll(async () => { jest.restoreAllMocks(); await ctx.close(); });

  const base = (id = subjectId) => `/api/v1/subjects/${id}/assistant`;
  const ask = (question: string, conversationId?: string, user = owner) =>
    user.agent.post(`${base()}/ask`).set('Origin', TEST_ORIGIN).send({ question, ...(conversationId ? { conversationId } : {}) });
  const command = (text: string, conversationId: string, requestKey = randomUUID()) =>
    owner.agent.post(`${base()}/commands`).set('Origin', TEST_ORIGIN).send({ schemaVersion: 1, requestKey, text, history: [], conversationId });
  const list = (user = owner) => user.agent.get(`${base()}/conversations`);
  const open = (id: string, user = owner, subject = subjectId) => user.agent.get(`${base(subject)}/conversations/${id}`);
  const remove = (id: string, user = owner) => user.agent.delete(`${base()}/conversations/${id}`).set('Origin', TEST_ORIGIN);
  const share = (permissions = {}) =>
    ctx.db.insert(careLinks).values({
      subjectId, caregiverUserId: caregiver.session.user.id, invitedByUserId: owner.session.user.id, status: 'active', acceptedAt: new Date(),
      permissions: { ...DEFAULT_CARE_PERMISSIONS, canViewMeasurements: true, canViewAi: true, ...permissions },
    } as typeof careLinks.$inferInsert);

  it('giữ đúng thứ tự hỏi và đặt lịch trong cùng cuộc; tên là câu đầu tiên', async () => {
    const id = randomUUID();
    const answer = await ask('Cách phòng ngã trong nhà', id);
    expect(answer.status).toBe(200);
    expect((await command('Nhắc uống nước lúc 9 giờ sáng mỗi ngày', id)).body.status).toBe('created');

    expect((await list()).body.items).toEqual([{ id, title: 'Cách phòng ngã trong nhà', updatedAt: expect.any(String) }]);
    const saved = assistantConversationSchema.parse((await open(id)).body);
    expect(saved.messages.map((item) => [item.kind, item.question])).toEqual([
      ['answer', 'Cách phòng ngã trong nhà'],
      ['command', 'Nhắc uống nước lúc 9 giờ sáng mỗi ngày'],
    ]);
    expect(saved.messages[0]).toMatchObject({ answer: answer.body });
  });

  it('không gửi mã cuộc thì không lưu gì', async () => {
    expect((await ask('Cách phòng ngã trong nhà')).status).toBe(200);
    expect((await list()).body.items).toEqual([]);
  });

  it('gửi lại cùng yêu cầu không tạo lượt thứ hai; gỡ lịch thì cuộc cũ cũng thấy đã gỡ', async () => {
    const id = randomUUID();
    const requestKey = randomUUID();
    await command('Nhắc uống nước lúc 9 giờ sáng mỗi ngày', id, requestKey);
    await command('Nhắc uống nước lúc 9 giờ sáng mỗi ngày', id, requestKey);
    expect((await open(id)).body.messages).toHaveLength(1);

    await owner.agent.post(`${base()}/commands/${requestKey}/undo`).set('Origin', TEST_ORIGIN).send({}).expect(200);
    expect((await open(id)).body.messages[0].response.status).toBe('undone');
  });

  it('không ai xem, ghi tiếp hay xóa được cuộc của người khác, kể cả chủ hồ sơ', async () => {
    await share();
    const id = randomUUID();
    await ask('Cách phòng ngã trong nhà', id, caregiver).expect(200);

    expect((await list()).body.items).toEqual([]);
    await open(id).expect(404);
    await remove(id).expect(404);
    // Dùng lại mã đó: vẫn trả lời, nhưng không ghi vào cuộc của người kia.
    await ask('Cách ngủ ngon hơn', id).expect(200);
    expect((await open(id, caregiver)).body.messages).toHaveLength(1);
    await list(stranger).expect(404);
  });

  it('mã cuộc của hồ sơ này không mở được qua hồ sơ khác', async () => {
    const id = randomUUID();
    await ask('Cách phòng ngã trong nhà', id);
    const [other] = await ctx.db.insert(subjects)
      .values({ ownerUserId: owner.session.user.id, displayName: 'Hồ sơ khác', timezone: 'Asia/Ho_Chi_Minh' }).returning();
    await open(id, owner, other!.id).expect(404);
  });

  it.each([{ canViewMeasurements: false }, { canViewAi: false }])('mất quyền %o thì không đọc lại được, vẫn xóa được', async (lost) => {
    await share();
    const id = randomUUID();
    await ask('Cách phòng ngã trong nhà', id, caregiver);
    await ctx.db.update(careLinks)
      .set({ permissions: { ...DEFAULT_CARE_PERMISSIONS, canViewMeasurements: true, canViewAi: true, ...lost } })
      .where(eq(careLinks.subjectId, subjectId));
    await list(caregiver).expect(403);
    await open(id, caregiver).expect(403);
    await remove(id, caregiver).expect(204);
  });

  it('xóa cuộc thì mất các lượt nhưng giữ lịch đã tạo', async () => {
    const id = randomUUID();
    await command('Nhắc uống nước lúc 9 giờ sáng mỗi ngày', id);
    await remove(id).expect(204);
    await open(id).expect(404);
    await remove(id).expect(404);
    expect(await ctx.db.select().from(assistantMessages).where(eq(assistantMessages.conversationId, id))).toHaveLength(0);
    const reminders = await ctx.db.select().from(careReminders).where(eq(careReminders.subjectId, subjectId));
    expect(reminders).toHaveLength(1);
    expect(reminders[0]!.archivedAt).toBeNull();
  });

  it('quá giới hạn thì bỏ cuộc cũ nhất của đúng hồ sơ này', async () => {
    await ctx.db.insert(assistantConversations).values(
      Array.from({ length: ASSISTANT_CONVERSATION_LIMIT }, (_, index) => ({
        id: randomUUID(), actorUserId: owner.session.user.id, subjectId, title: `Cuộc ${index}`,
        updatedAt: new Date(Date.now() - (index + 1) * 60_000),
      })),
    );
    await ask('Cách phòng ngã trong nhà', randomUUID());
    const titles = (await list()).body.items.map((item: { title: string }) => item.title);
    expect(titles).toHaveLength(ASSISTANT_CONVERSATION_LIMIT);
    expect(titles[0]).toBe('Cách phòng ngã trong nhà');
    expect(titles).not.toContain(`Cuộc ${ASSISTANT_CONVERSATION_LIMIT - 1}`);
  });

  it('lưu lịch sử hỏng thì vẫn trả câu trả lời', async () => {
    const broken = jest.spyOn(ctx.db, 'transaction').mockRejectedValueOnce(new Error('hỏng'));
    expect((await ask('Cách phòng ngã trong nhà', randomUUID())).status).toBe(200);
    expect(broken).toHaveBeenCalled();
    broken.mockRestore();
    expect((await list()).body.items).toEqual([]);
  });
});
