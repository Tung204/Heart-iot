import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { idSchema, type UserSummary } from '@heart-iot/contracts';
import {
  assistantAnswerSchema,
  assistantConversationListSchema,
  assistantConversationSchema,
  assistantCommandRequestSchema, assistantCommandResponseSchema, type AssistantCommandRequest,
  assistantPlanRequestSchema,
  assistantPlanResponseSchema,
  type AssistantPlanRequest,
  assistantAskSchema,
  assistantDraftFromTextSchema,
  assistantDraftListQuerySchema,
  assistantDraftSchema,
  assistantCapabilitiesSchema,
  createAssistantDraftSchema,
  confirmAssistantDraftSchema,
  updateAssistantDraftSchema,
  assistantSummaryQuerySchema,
  assistantSummarySchema,
  type AssistantAsk,
  type AssistantDraftFromTextInput,
  type AssistantDraftListQuery,
  type AssistantSummaryQuery,
  type CreateAssistantDraftInput,
  type ConfirmAssistantDraftInput,
  type UpdateAssistantDraftInput,
} from '@heart-iot/contracts/assistant';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { SessionGuard } from '../auth/session.guard';
import { CurrentUser } from '../auth/auth.decorators';
import { AssistantService } from './assistant.service';
import { AssistantActionsService } from './assistant-actions.service';
import { AssistantPlannerService } from './assistant-planner.service';
import { AssistantCommandsService } from './assistant-commands.service';
import { AssistantConversationsService } from './assistant-conversations.service';
import type { AuthenticatedRequest } from '../auth/session.guard';

const idPipe = new ZodValidationPipe(idSchema);

@Controller()
@UseGuards(SessionGuard)
export class AssistantController {
  constructor(
    private readonly assistant: AssistantService,
    private readonly actions: AssistantActionsService,
    private readonly planner: AssistantPlannerService,
    private readonly commands: AssistantCommandsService,
    private readonly conversations: AssistantConversationsService,
  ) {}

  @Post('subjects/:id/assistant/commands')
  @HttpCode(200)
  async executeCommand(
    @CurrentUser() user: UserSummary,
    @Param('id', idPipe) subjectId: string,
    @Body(new ZodValidationPipe(assistantCommandRequestSchema)) input: AssistantCommandRequest,
    @Req() request: AuthenticatedRequest,
  ) {
    // Mã cuộc trò chuyện không thuộc nội dung lệnh nên không được đổi dấu vân tay chống trùng.
    const { conversationId, ...command } = input;
    const response = assistantCommandResponseSchema.parse(await this.commands.execute(user, subjectId, command, request.sessionId!));
    if (conversationId) {
      await this.conversations.record(user.id, subjectId, conversationId, input.text, { requestKey: input.requestKey });
    }
    return response;
  }

  /** Chỉ cuộc trò chuyện của chính người đang đăng nhập với người được theo dõi này. */
  @Get('subjects/:id/assistant/conversations')
  async listConversations(@CurrentUser() user: UserSummary, @Param('id', idPipe) subjectId: string) {
    return assistantConversationListSchema.parse(await this.conversations.list(user.id, subjectId));
  }

  @Get('subjects/:id/assistant/conversations/:conversationId')
  async getConversation(
    @CurrentUser() user: UserSummary,
    @Param('id', idPipe) subjectId: string,
    @Param('conversationId', idPipe) conversationId: string,
  ) {
    return assistantConversationSchema.parse(await this.conversations.get(user.id, subjectId, conversationId));
  }

  /** Xóa hẳn các lượt đã lưu; lịch nhắc đã tạo từ cuộc này vẫn giữ. */
  @Delete('subjects/:id/assistant/conversations/:conversationId')
  @HttpCode(204)
  async removeConversation(
    @CurrentUser() user: UserSummary,
    @Param('id', idPipe) subjectId: string,
    @Param('conversationId', idPipe) conversationId: string,
  ): Promise<void> {
    await this.conversations.remove(user.id, subjectId, conversationId);
  }

  @Get('subjects/:id/assistant/commands/:requestKey')
  async getCommand(@CurrentUser() user: UserSummary, @Param('id', idPipe) subjectId: string, @Param('requestKey', idPipe) requestKey: string, @Req() request: AuthenticatedRequest) {
    return assistantCommandResponseSchema.parse(await this.commands.get(user, subjectId, requestKey, request.sessionId!));
  }

  @Post('subjects/:id/assistant/commands/:requestKey/undo')
  @HttpCode(200)
  async undoCommand(@CurrentUser() user: UserSummary, @Param('id', idPipe) subjectId: string, @Param('requestKey', idPipe) requestKey: string, @Req() request: AuthenticatedRequest) {
    return assistantCommandResponseSchema.parse(await this.commands.undo(user, subjectId, requestKey, request.sessionId!));
  }

  /** Diễn giải nhiều lượt; không tạo nháp và không ghi lịch. */
  @Post('subjects/:id/assistant/plan')
  @HttpCode(200)
  async plan(
    @CurrentUser() user: UserSummary,
    @Param('id', idPipe) subjectId: string,
    @Body(new ZodValidationPipe(assistantPlanRequestSchema)) input: AssistantPlanRequest,
  ) {
    return assistantPlanResponseSchema.parse(await this.planner.plan(user.id, subjectId, input));
  }

  @Get('subjects/:id/assistant/summary')
  async summary(
    @CurrentUser() user: UserSummary,
    @Param('id', idPipe) subjectId: string,
    @Query(new ZodValidationPipe(assistantSummaryQuerySchema)) query: AssistantSummaryQuery,
  ) {
    const result = await this.assistant.getSummary(user.id, subjectId, query);
    return assistantSummarySchema.parse(result);
  }

  @Post('subjects/:id/assistant/ask')
  @HttpCode(200)
  async ask(
    @CurrentUser() user: UserSummary,
    @Param('id', idPipe) subjectId: string,
    @Body(new ZodValidationPipe(assistantAskSchema)) input: AssistantAsk,
  ) {
    const answer = assistantAnswerSchema.parse(await this.assistant.ask(user.id, subjectId, input));
    if (input.conversationId) {
      await this.conversations.record(user.id, subjectId, input.conversationId, input.question, { answer });
    }
    return answer;
  }

  /** Việc trợ lý được/không được làm — chỉ trả sau khi kiểm quyền hồ sơ. */
  @Get('subjects/:id/assistant/capabilities')
  async capabilities(
    @CurrentUser() user: UserSummary,
    @Param('id', idPipe) subjectId: string,
  ) {
    const result = await this.actions.capabilities(user, subjectId);
    return assistantCapabilitiesSchema.parse(result);
  }

  /** Tạo nháp lịch nhắc — KHÔNG ghi care_reminders. */
  @Post('subjects/:id/assistant/drafts')
  @HttpCode(201)
  async createDraft(
    @CurrentUser() user: UserSummary,
    @Param('id', idPipe) subjectId: string,
    @Body(new ZodValidationPipe(createAssistantDraftSchema)) input: CreateAssistantDraftInput,
  ) {
    const result = await this.actions.createDraft(user, subjectId, input);
    return assistantDraftSchema.parse(result);
  }

  /** Nháp từ câu lệnh đơn giản — parser rule-based, vẫn phải confirm mới ghi. */
  @Post('subjects/:id/assistant/drafts/from-text')
  @HttpCode(201)
  async createDraftFromText(
    @CurrentUser() user: UserSummary,
    @Param('id', idPipe) subjectId: string,
    @Body(new ZodValidationPipe(assistantDraftFromTextSchema)) input: AssistantDraftFromTextInput,
  ) {
    const result = await this.actions.createDraftFromText(user, subjectId, input);
    return assistantDraftSchema.parse(result);
  }

  /** Nháp đang chờ để UI khôi phục sau khi tải lại — chỉ chủ hồ sơ. */
  @Get('subjects/:id/assistant/drafts')
  async listDrafts(
    @CurrentUser() user: UserSummary,
    @Param('id', idPipe) subjectId: string,
    @Query(new ZodValidationPipe(assistantDraftListQuerySchema)) query: AssistantDraftListQuery,
  ) {
    const result = await this.actions.listActiveDrafts(user, subjectId, query.limit);
    return assistantDraftSchema.array().parse(result);
  }

  /** Sửa nội dung nháp trước khi xác nhận — vẫn không ghi nghiệp vụ. */
  @Patch('assistant/drafts/:id')
  async updateDraft(
    @CurrentUser() user: UserSummary,
    @Param('id', idPipe) draftId: string,
    @Body(new ZodValidationPipe(updateAssistantDraftSchema)) input: UpdateAssistantDraftInput,
  ) {
    const result = await this.actions.updateDraft(user, draftId, input);
    return assistantDraftSchema.parse(result);
  }

  @Get('assistant/drafts/:id')
  async getDraft(@CurrentUser() user: UserSummary, @Param('id', idPipe) draftId: string) {
    const result = await this.actions.getDraft(user, draftId);
    return assistantDraftSchema.parse(result);
  }

  /** Xác nhận nháp = lưu lịch nhắc; lặp lại không tạo bản ghi trùng. */
  @Post('assistant/drafts/:id/confirm')
  @HttpCode(200)
  async confirmDraft(
    @CurrentUser() user: UserSummary,
    @Param('id', idPipe) draftId: string,
    @Body(new ZodValidationPipe(confirmAssistantDraftSchema)) input: ConfirmAssistantDraftInput,
  ) {
    const result = await this.actions.confirm(user, draftId, input.previewDigest);
    return assistantDraftSchema.parse(result);
  }

  /** Hủy nháp — không tác động dữ liệu nghiệp vụ. */
  @Post('assistant/drafts/:id/cancel')
  @HttpCode(200)
  async cancelDraft(@CurrentUser() user: UserSummary, @Param('id', idPipe) draftId: string) {
    const result = await this.actions.cancel(user, draftId);
    return assistantDraftSchema.parse(result);
  }
}
