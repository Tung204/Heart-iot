import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import {
  ASSISTANT_CONVERSATION_LIMIT,
  ASSISTANT_CONVERSATION_TITLE_MAX,
  assistantConversationMessageSchema,
  type AssistantAnswer,
  type AssistantConversation,
  type AssistantConversationMessage,
  type AssistantConversationSummary,
} from '@heart-iot/contracts/assistant';
import { AccessService } from '../access/access.service';
import { AppError } from '../common/app-error';
import { DB, type AppDb } from '../database/database';
import { assistantCommands, assistantConversations, assistantMessages } from '../database/schema';

const MESSAGE_LIMIT = 200;

function titleOf(question: string): string {
  const line = question.replace(/\s+/g, ' ').trim();
  return line.length <= ASSISTANT_CONVERSATION_TITLE_MAX
    ? line
    : `${line.slice(0, ASSISTANT_CONVERSATION_TITLE_MAX - 1).trimEnd()}…`;
}

/**
 * Lịch sử trò chuyện. Câu trả lời chứa số đo nên đọc lại cũng cần đúng quyền như lúc hỏi:
 * mất quyền xem số đo hoặc trợ lý thì không mở được cuộc cũ. Không ai xem được cuộc của người khác,
 * kể cả chủ hồ sơ.
 */
@Injectable()
export class AssistantConversationsService {
  private readonly logger = new Logger(AssistantConversationsService.name);

  constructor(
    @Inject(DB) private readonly db: AppDb,
    private readonly access: AccessService,
  ) {}

  private async authorize(userId: string, subjectId: string): Promise<void> {
    const { access } = await this.access.requireMeasurementsHistory(userId, subjectId, undefined);
    this.access.assertAction(access, 'view_ai');
  }

  private mine(userId: string, subjectId: string, conversationId: string) {
    return and(
      eq(assistantConversations.id, conversationId),
      eq(assistantConversations.actorUserId, userId),
      eq(assistantConversations.subjectId, subjectId),
    );
  }

  async list(userId: string, subjectId: string): Promise<{ items: AssistantConversationSummary[] }> {
    await this.authorize(userId, subjectId);
    const rows = await this.db
      .select()
      .from(assistantConversations)
      .where(and(eq(assistantConversations.actorUserId, userId), eq(assistantConversations.subjectId, subjectId)))
      .orderBy(desc(assistantConversations.updatedAt))
      .limit(ASSISTANT_CONVERSATION_LIMIT);
    return { items: rows.map((row) => ({ id: row.id, title: row.title, updatedAt: row.updatedAt.toISOString() })) };
  }

  async get(userId: string, subjectId: string, conversationId: string): Promise<AssistantConversation> {
    await this.authorize(userId, subjectId);
    const [row] = await this.db.select().from(assistantConversations).where(this.mine(userId, subjectId, conversationId));
    if (!row) throw AppError.notFound('Không tìm thấy cuộc trò chuyện.');
    const saved = await this.db
      .select({ message: assistantMessages, command: assistantCommands })
      .from(assistantMessages)
      .leftJoin(assistantCommands, eq(assistantCommands.id, assistantMessages.commandId))
      .where(eq(assistantMessages.conversationId, conversationId))
      .orderBy(desc(assistantMessages.createdAt))
      .limit(MESSAGE_LIMIT);

    const messages: AssistantConversationMessage[] = [];
    for (const { message, command } of saved.reverse()) {
      const base = { id: message.id, question: message.question, createdAt: message.createdAt.toISOString() };
      const parsed = assistantConversationMessageSchema.safeParse(
        command
          ? { ...base, kind: 'command', response: command.result }
          : { ...base, kind: 'answer', answer: message.answer },
      );
      // Lượt lưu theo dạng cũ không đọc được thì bỏ riêng lượt đó, không làm hỏng cả cuộc.
      if (parsed.success) messages.push(parsed.data);
      else this.logger.warn(`Bỏ qua một lượt trò chuyện không đọc được (${message.id}).`);
    }
    return { id: row.id, title: row.title, updatedAt: row.updatedAt.toISOString(), messages };
  }

  async remove(userId: string, subjectId: string, conversationId: string): Promise<void> {
    // Chỉ cần còn thấy hồ sơ: người bị rút quyền xem số đo vẫn xóa được nội dung của mình.
    await this.access.requireSubject(userId, subjectId);
    const removed = await this.db
      .delete(assistantConversations)
      .where(this.mine(userId, subjectId, conversationId))
      .returning({ id: assistantConversations.id });
    if (removed.length === 0) throw AppError.notFound('Không tìm thấy cuộc trò chuyện.');
  }

  /**
   * Ghi một lượt đã có kết quả. Lỗi ghi lịch sử không được làm mất câu trả lời hay lịch vừa tạo,
   * nên chỉ ghi log (không kèm nội dung).
   */
  async record(
    userId: string,
    subjectId: string,
    conversationId: string,
    question: string,
    result: { answer: AssistantAnswer } | { requestKey: string },
  ): Promise<void> {
    try {
      await this.db.transaction(async (tx) => {
        const now = new Date();
        const created = await tx
          .insert(assistantConversations)
          .values({ id: conversationId, actorUserId: userId, subjectId, title: titleOf(question), createdAt: now, updatedAt: now })
          .onConflictDoNothing()
          .returning({ id: assistantConversations.id });
        // Mã trùng cuộc của người khác hoặc hồ sơ khác: không ghi gì.
        const [mine] = await tx
          .update(assistantConversations)
          .set({ updatedAt: now })
          .where(this.mine(userId, subjectId, conversationId))
          .returning({ id: assistantConversations.id });
        if (!mine) {
          this.logger.warn('Không lưu lượt trò chuyện: mã cuộc không thuộc người hỏi.');
          return;
        }
        let commandId: string | null = null;
        if ('requestKey' in result) {
          const [command] = await tx
            .select({ id: assistantCommands.id })
            .from(assistantCommands)
            .where(and(eq(assistantCommands.actorUserId, userId), eq(assistantCommands.requestKey, result.requestKey)));
          if (!command) return;
          commandId = command.id;
        }
        // Gửi lại cùng một yêu cầu không tạo lượt thứ hai.
        await tx
          .insert(assistantMessages)
          .values({ conversationId, question, commandId, answer: 'answer' in result ? result.answer : null, createdAt: now })
          .onConflictDoNothing();
        if (created.length === 0) return;
        const extra = await tx
          .select({ id: assistantConversations.id })
          .from(assistantConversations)
          .where(and(eq(assistantConversations.actorUserId, userId), eq(assistantConversations.subjectId, subjectId)))
          .orderBy(desc(assistantConversations.updatedAt))
          .offset(ASSISTANT_CONVERSATION_LIMIT);
        if (extra.length > 0) {
          await tx.delete(assistantConversations).where(inArray(assistantConversations.id, extra.map((item) => item.id)));
        }
      });
    } catch (error) {
      this.logger.error('Không lưu được lượt trò chuyện.', error instanceof Error ? error.name : undefined);
    }
  }
}
