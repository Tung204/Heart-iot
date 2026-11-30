import {
  assistantAnswerSchema,
  assistantAskSchema,
  assistantCapabilitiesSchema,
  assistantDraftSchema,
  assistantSummarySchema,
  assistantTaskDraftInputSchema,
  type AssistantAnswer,
  type AssistantAsk,
  type AssistantCapabilities,
  type AssistantDraft,
  type AssistantDraftFromTextInput,
  type AssistantSummary,
  type CreateAssistantDraftInput,
  type UpdateAssistantDraftInput,
} from '@heart-iot/contracts/assistant';
import { apiRequest, parseResponse } from '../../lib/api';

/**
 * API client trợ lý AI — hỏi đáp trên aggregate đã kiểm quyền và nháp hành động (FR-21).
 * Trợ lý chỉ tổng hợp số liệu đo hoặc tạo nháp chờ xác nhận — không tự ghi nghiệp vụ,
 * không chẩn đoán/kê đơn và không thay người trực cảnh báo.
 */
export const assistantQueryKeys = {
  summary: (subjectId: string) => ['assistant', subjectId, 'summary'] as const,
};

const REMINDER_COMMAND_PREFIX_RE =
  /^\s*(?:hãy\s+)?(?:nhắc(?:\s+(?:tôi|mình|em|cháu|bạn|anh|chị))?|tạo\s+lịch|đặt\s+lịch|lên\s+lịch)\b/iu;

/** Kiểm tra nhanh xem câu gõ có mở đầu giống câu lệnh đặt lịch nhắc (parser rule-based). */
export function looksLikeReminderCommand(text: string): boolean {
  return REMINDER_COMMAND_PREFIX_RE.test(text);
}

/** Sinh requestKey UUID v4 chống tạo trùng nháp khi retry. */
export function createDraftRequestKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const hex = (n: number) => Math.floor(Math.random() * n).toString(16);
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => hex(16));
}

/** GET /subjects/:id/assistant/summary — mặc định 7 ngày, tối đa 31 ngày. */
export async function fetchAssistantSummary(
  subjectId: string,
  signal?: AbortSignal,
): Promise<AssistantSummary> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/assistant/summary`, { signal });
  return parseResponse(assistantSummarySchema, data);
}

/** POST /subjects/:id/assistant/ask — câu hỏi 3..500 ký tự; 429 khi vượt giới hạn. */
export async function askAssistant(
  subjectId: string,
  input: AssistantAsk,
): Promise<AssistantAnswer> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/assistant/ask`, {
    method: 'POST',
    body: input,
  });
  return parseResponse(assistantAnswerSchema, data);
}

/** GET /subjects/:id/assistant/capabilities — việc trợ lý được/không được làm trên hồ sơ. */
export async function fetchAssistantCapabilities(
  subjectId: string,
  signal?: AbortSignal,
): Promise<AssistantCapabilities> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/assistant/capabilities`, {
    signal,
  });
  return parseResponse(assistantCapabilitiesSchema, data);
}

/** GET /subjects/:id/assistant/drafts — danh sách nháp còn hiệu lực của chủ hồ sơ. */
export async function fetchAssistantDrafts(
  subjectId: string,
  signal?: AbortSignal,
): Promise<AssistantDraft[]> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/assistant/drafts`, { signal });
  return parseResponse(assistantDraftSchema.array(), data);
}

/** POST /subjects/:id/assistant/drafts — tạo nháp có cấu trúc (chưa ghi nghiệp vụ). */
export async function createAssistantDraft(
  subjectId: string,
  input: CreateAssistantDraftInput,
): Promise<AssistantDraft> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/assistant/drafts`, {
    method: 'POST',
    body: input,
  });
  return parseResponse(assistantDraftSchema, data);
}

/** POST /subjects/:id/assistant/drafts/from-text — tạo nháp lịch nhắc bằng parser rule-based. */
export async function createAssistantDraftFromText(
  subjectId: string,
  input: AssistantDraftFromTextInput,
): Promise<AssistantDraft> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/assistant/drafts/from-text`, {
    method: 'POST',
    body: input,
  });
  return parseResponse(assistantDraftSchema, data);
}

/** PATCH /assistant/drafts/:id — sửa nội dung nháp trước khi xác nhận. */
export async function updateAssistantDraft(
  draftId: string,
  input: UpdateAssistantDraftInput,
): Promise<AssistantDraft> {
  const data = await apiRequest<unknown>(`/assistant/drafts/${encodeURIComponent(draftId)}`, {
    method: 'PATCH',
    body: input,
  });
  return parseResponse(assistantDraftSchema, data);
}

/** POST /assistant/drafts/:id/confirm — xác nhận nháp, lưu lịch nhắc/việc bảo trì. */
export async function confirmAssistantDraft(draftId: string): Promise<AssistantDraft> {
  const data = await apiRequest<unknown>(
    `/assistant/drafts/${encodeURIComponent(draftId)}/confirm`,
    { method: 'POST' },
  );
  return parseResponse(assistantDraftSchema, data);
}

/** POST /assistant/drafts/:id/cancel — hủy nháp chưa xác nhận. */
export async function cancelAssistantDraft(draftId: string): Promise<AssistantDraft> {
  const data = await apiRequest<unknown>(
    `/assistant/drafts/${encodeURIComponent(draftId)}/cancel`,
    { method: 'POST' },
  );
  return parseResponse(assistantDraftSchema, data);
}

export { assistantAskSchema, assistantTaskDraftInputSchema };
