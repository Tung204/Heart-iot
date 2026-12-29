import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { UserSummary } from '@heart-iot/contracts';
import {
  assistantCommandRequestSchema, assistantCommandResponseSchema,
  type AssistantCommandRequest, type AssistantCommandResponse,
} from '@heart-iot/contracts/assistant';
import { AccessService } from '../access/access.service';
import { AuditService } from '../access/audit.service';
import { sha256 } from '../auth/password';
import { AppError } from '../common/app-error';
import { ENV, type AppEnv } from '../config/env';
import { DB, type AppDb } from '../database/database';
import { assistantCommands, careReminderCompletions, careReminders, sessions, subjects, users } from '../database/schema';
import { localDateKey } from '../measurements/insights';
import { RemindersService, type RemindersTx } from '../reminders/reminders.service';
import { AssistantPlannerService, assertFuturePlan } from './assistant-planner.service';
import { findCoveringReminder } from './planner-context';

type Receipt = typeof assistantCommands.$inferSelect;

@Injectable()
export class AssistantCommandsService {
  constructor(
    @Inject(DB) private readonly db: AppDb,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly planner: AssistantPlannerService,
    private readonly reminders: RemindersService,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  private async requireOwner(user: UserSummary, subjectId: string) {
    const access = await this.access.requireSubject(user.id, subjectId);
    if (access.role !== 'owner') throw AppError.forbidden('Chỉ người quản lý mới được tự động tạo lịch.');
  }

  /** Khóa cùng các hàng mà thu hồi phiên/khóa user/lưu trữ hồ sơ cập nhật. */
  private async lockAuthority(tx: RemindersTx, user: UserSummary, subjectId: string, sessionId: string) {
    const [actor] = await tx.select().from(users).where(and(eq(users.id, user.id), eq(users.status, 'active'))).for('share');
    if (!actor) throw AppError.unauthenticated();
    const [session] = await tx.select().from(sessions).where(and(
      eq(sessions.id, sessionId), eq(sessions.userId, user.id), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()),
    )).for('share');
    if (!session) throw AppError.unauthenticated('Phiên đăng nhập đã hết hạn.');
    const [subject] = await tx.select().from(subjects).where(and(eq(subjects.id, subjectId), eq(subjects.ownerUserId, user.id), isNull(subjects.archivedAt))).for('share');
    if (!subject) throw AppError.notFound();
    return subject;
  }

  private async lockReceipt(tx: RemindersTx, userId: string, requestKey: string) {
    const [row] = await tx.select().from(assistantCommands).where(and(eq(assistantCommands.actorUserId, userId), eq(assistantCommands.requestKey, requestKey))).for('update');
    if (!row) throw AppError.notFound();
    return row;
  }

  private response(row: Receipt): AssistantCommandResponse {
    return assistantCommandResponseSchema.parse(row.result ?? {
      schemaVersion: 1, requestKey: row.requestKey, subjectId: row.subjectId,
      status: 'processing', message: 'Yêu cầu chưa có kết quả. Thử lại cùng yêu cầu để kiểm tra hoặc tiếp tục.',
      plan: null, reminders: [], createdAt: row.createdAt.toISOString(), undoUntil: null,
    });
  }

  async get(user: UserSummary, subjectId: string, requestKey: string, sessionId: string) {
    await this.requireOwner(user, subjectId);
    return this.db.transaction(async (tx) => {
      await this.lockAuthority(tx, user, subjectId, sessionId);
      const row = await this.lockReceipt(tx, user.id, requestKey);
      if (row.subjectId !== subjectId) throw AppError.notFound();
      return this.response(row);
    });
  }

  async execute(user: UserSummary, subjectId: string, raw: AssistantCommandRequest, sessionId: string): Promise<AssistantCommandResponse> {
    await this.requireOwner(user, subjectId);
    const input = assistantCommandRequestSchema.parse(raw);
    const fingerprint = sha256(JSON.stringify({ subjectId, ...input }));
    const leaseId = randomUUID();
    const reservation = await this.db.transaction(async (tx) => {
      const subject = await this.lockAuthority(tx, user, subjectId, sessionId);
      const leaseUntil = new Date(Date.now() + this.env.AI_PLANNER_TIMEOUT_MS + 30_000);
      const inserted = await tx.insert(assistantCommands).values({ actorUserId: user.id, subjectId, requestKey: input.requestKey, fingerprint, leaseId, leaseUntil })
        .onConflictDoNothing({ target: [assistantCommands.actorUserId, assistantCommands.requestKey] }).returning();
      const row = inserted[0] ?? await this.lockReceipt(tx, user.id, input.requestKey);
      if (row.fingerprint !== fingerprint || row.subjectId !== subjectId) throw AppError.conflict('Mã yêu cầu đã dùng cho nội dung khác.');
      if (row.result) return { row, subject, replay: true };
      if (!inserted[0]) {
        if (row.leaseUntil.getTime() > Date.now()) throw AppError.conflict('Yêu cầu đang xử lý. Hãy kiểm tra lại sau.', { reason: 'command_processing' });
        await tx.update(assistantCommands).set({ leaseId, leaseUntil }).where(eq(assistantCommands.id, row.id));
      }
      return { row, subject, replay: false };
    });
    if (reservation.replay) return this.response(reservation.row);
    try {
      const decision = await this.planner.commandPlan(user.id, subjectId, { text: input.text, history: input.history }, input.mode);
      return await this.db.transaction(async (tx) => {
        const subject = await this.lockAuthority(tx, user, subjectId, sessionId);
        const row = await this.lockReceipt(tx, user.id, input.requestKey);
        if (row.result) return this.response(row);
        if (row.leaseId !== leaseId) throw AppError.conflict('Yêu cầu đang được xử lý lại. Kiểm tra kết quả trước khi gửi mới.');
        const today = localDateKey(new Date(), subject.timezone);
        if (subject.timezone !== reservation.subject.timezone || subject.timezone !== decision.plan.context.timezone || today !== decision.plan.context.today) {
          throw AppError.conflict('Ngày hoặc múi giờ đã đổi. Thử lại cùng yêu cầu để tính lịch theo thời gian mới.');
        }
        const content = decision.plan.result;
        // Lịch đang có đã nhắc đủ: không tạo trùng, kể cả khi model không biết lịch đó.
        const existing = content.status === 'ready' && decision.intent === 'execute'
          ? await tx.select().from(careReminders).where(and(eq(careReminders.subjectId, subjectId), isNull(careReminders.archivedAt))) : [];
        const duplicate = content.reminders.map((r) => findCoveringReminder(existing, r)).find((r) => r !== null) ?? null;
        const status = duplicate ? 'clarification' : content.status === 'ready' ? decision.intent === 'execute' ? 'created' : 'proposal' : content.status;
        const created: AssistantCommandResponse['reminders'] = [];
        if (status === 'created') {
          const time = new Intl.DateTimeFormat('en-GB', { timeZone: subject.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
          assertFuturePlan(content, today, time);
          for (const reminder of content.reminders) created.push(await this.reminders.createWithTx(tx, user, subjectId, reminder));
        }
        const result = assistantCommandResponseSchema.parse({
          schemaVersion: 1, requestKey: input.requestKey, subjectId, status,
          message: duplicate ? `Đã có lịch “${duplicate.title}” lúc ${duplicate.times.join(', ')} nên chưa tạo gì để tránh nhắc trùng. Muốn đổi giờ, hãy sửa lịch đó trong mục Chăm sóc.`
            : status === 'created' ? `Đã tạo ${created.length} lịch nhắc.`
              // Giữ lời giải thích căn cứ của đề xuất; server luôn nói rõ là chưa tạo.
              : status === 'proposal' ? `${content.message.slice(0, 900)} (Lịch này chưa được tạo.)` : content.message,
          plan: decision.plan, reminders: created, createdAt: row.createdAt.toISOString(),
          undoUntil: status === 'created' ? new Date(Date.now() + 15 * 60_000).toISOString() : null,
        });
        await tx.update(assistantCommands).set({ result }).where(eq(assistantCommands.id, row.id));
        await this.audit.record({ actorUserId: user.id, actorKind: 'user', action: 'assistant.command', targetType: 'assistant_command', targetId: row.id, outcome: 'success', metadata: { subjectId, status, reminderCount: created.length, schemaVersion: 1 } }, tx);
        return result;
      });
    } catch (error) {
      // Cho phép retry cùng key sau lỗi; worker cũ không được giải phóng lease mới.
      await this.db.update(assistantCommands).set({ leaseUntil: new Date(0) }).where(and(eq(assistantCommands.actorUserId, user.id), eq(assistantCommands.requestKey, input.requestKey), eq(assistantCommands.leaseId, leaseId), isNull(assistantCommands.result)));
      throw error;
    }
  }

  async undo(user: UserSummary, subjectId: string, requestKey: string, sessionId: string) {
    await this.requireOwner(user, subjectId);
    return this.db.transaction(async (tx) => {
      const subject = await this.lockAuthority(tx, user, subjectId, sessionId);
      const row = await this.lockReceipt(tx, user.id, requestKey);
      if (row.subjectId !== subjectId) throw AppError.notFound();
      const result = this.response(row);
      if (result.status === 'undone') return result;
      if (result.status !== 'created' || !result.undoUntil || Date.parse(result.undoUntil) <= Date.now()) throw AppError.conflict('Không còn gỡ được lần tạo này. Bạn có thể quản lý từng lịch trong mục Chăm sóc.');
      // Lock thứ tự cố định, kiểm toàn bộ trước khi archive bất kỳ lịch nào.
      for (const reminder of [...result.reminders].sort((a, b) => a.id.localeCompare(b.id))) {
        let current;
        try { current = await this.reminders.lockReminder(tx, subjectId, reminder.id); }
        catch (error) { if (error instanceof AppError && error.status === 404) throw AppError.conflict('Một lịch đã được lưu trữ. Không gỡ nhóm lịch này.'); throw error; }
        const [completion] = await tx.select({ id: careReminderCompletions.id }).from(careReminderCompletions).where(eq(careReminderCompletions.reminderId, reminder.id)).limit(1);
        if (current.revision !== 0 || completion) throw AppError.conflict('Một lịch đã được sửa hoặc đánh dấu thực hiện. Không gỡ nhóm lịch này.');
      }
      const today = localDateKey(new Date(), subject.timezone);
      for (const reminder of result.reminders) await this.reminders.archiveWithTx(tx, user, subjectId, reminder.id, today);
      const undone = assistantCommandResponseSchema.parse({ ...result, status: 'undone', message: `Đã gỡ ${result.reminders.length} lịch vừa tạo.`, undoUntil: null });
      await tx.update(assistantCommands).set({ result: undone }).where(eq(assistantCommands.id, row.id));
      await this.audit.record({ actorUserId: user.id, actorKind: 'user', action: 'assistant.command.undo', targetType: 'assistant_command', targetId: row.id, outcome: 'success', metadata: { subjectId, reminderCount: result.reminders.length } }, tx);
      return undone;
    });
  }
}
