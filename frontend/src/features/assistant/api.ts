import {
  assistantAnswerSchema,
  assistantAskSchema,
  assistantCapabilitiesSchema,
  assistantConversationListSchema,
  assistantConversationSchema,
  assistantDraftSchema,
  assistantCommandResponseSchema, type AssistantCommandRequest,
  type AssistantDraftFromTextInput,
  type AssistantAnswer,
  type AssistantAsk,
} from '@heart-iot/contracts/assistant';
import type { CreateReminderInput } from '@heart-iot/contracts/reminders';
import { apiRequest, parseResponse } from '../../lib/api';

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

export { assistantAskSchema };

// Nằm dưới subjects để purgeSubjectData dọn nháp khi quyền bị thu hồi.
export const assistantActionKeys = {
  capabilities: (id: string) => ['subjects', id, 'assistant', 'capabilities'] as const,
  drafts: (id: string) => ['subjects', id, 'assistant', 'drafts'] as const,
  conversations: (id: string) => ['subjects', id, 'assistant', 'conversations'] as const,
  conversation: (id: string, conversationId: string) =>
    ['subjects', id, 'assistant', 'conversations', conversationId] as const,
};

export async function fetchAssistantCapabilities(id: string, signal?: AbortSignal) {
  return parseResponse(assistantCapabilitiesSchema,
    await apiRequest(`/subjects/${id}/assistant/capabilities`, { signal }));
}

export async function fetchAssistantDrafts(id: string, signal?: AbortSignal) {
  return parseResponse(assistantDraftSchema.array(),
    await apiRequest(`/subjects/${id}/assistant/drafts?limit=50`, { signal }));
}

export async function fetchConversations(id: string, signal?: AbortSignal) {
  return parseResponse(assistantConversationListSchema,
    await apiRequest(`/subjects/${id}/assistant/conversations`, { signal }));
}

export async function fetchConversation(id: string, conversationId: string, signal?: AbortSignal) {
  return parseResponse(assistantConversationSchema,
    await apiRequest(`/subjects/${id}/assistant/conversations/${conversationId}`, { signal }));
}

export async function deleteConversation(id: string, conversationId: string): Promise<void> {
  await apiRequest(`/subjects/${id}/assistant/conversations/${conversationId}`, { method: 'DELETE' });
}

export async function createReminderDraft(id: string, input: AssistantDraftFromTextInput) {
  return parseResponse(assistantDraftSchema,
    await apiRequest(`/subjects/${id}/assistant/drafts/from-text`, { method: 'POST', body: input }));
}

export async function updateReminderDraft(id: string, input: CreateReminderInput) {
  return parseResponse(assistantDraftSchema,
    await apiRequest(`/assistant/drafts/${id}`, { method: 'PATCH', body: { input } }));
}

export async function fetchAssistantDraft(id: string) {
  return parseResponse(assistantDraftSchema, await apiRequest(`/assistant/drafts/${id}`));
}

export async function confirmAssistantDraft(id: string, previewDigest: string) {
  return parseResponse(assistantDraftSchema,
    await apiRequest(`/assistant/drafts/${id}/confirm`, { method: 'POST', body: { previewDigest } }));
}

export async function cancelAssistantDraft(id: string) {
  return parseResponse(assistantDraftSchema,
    await apiRequest(`/assistant/drafts/${id}/cancel`, { method: 'POST' }));
}

export async function executeReminderCommand(id: string, input: AssistantCommandRequest, signal?: AbortSignal) {
  return parseResponse(assistantCommandResponseSchema,
    await apiRequest(`/subjects/${id}/assistant/commands`, { method: 'POST', body: input, signal }));
}
export async function fetchReminderCommand(id: string, requestKey: string, signal?: AbortSignal) {
  return parseResponse(assistantCommandResponseSchema,
    await apiRequest(`/subjects/${id}/assistant/commands/${requestKey}`, { signal }));
}
export async function undoReminderCommand(id: string, requestKey: string, signal?: AbortSignal) {
  return parseResponse(assistantCommandResponseSchema,
    await apiRequest(`/subjects/${id}/assistant/commands/${requestKey}/undo`, { method: 'POST', signal }));
}
