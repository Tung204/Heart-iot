import { idSchema } from '@heart-iot/contracts';
import { assistantCommandRequestSchema, type AssistantCommandRequest } from '@heart-iot/contracts/assistant';

export type Recovery = { pending?: AssistantCommandRequest; receiptKey: string };

export const commandRecoveryKey = (userId: string, subjectId: string, timezone: string) =>
  `assistant-command-v1:${userId}:${subjectId}:${timezone}`;

export function removeRecovery(key: string) {
  try { sessionStorage.removeItem(key); } catch { /* Trình duyệt đã chặn storage; vẫn phải ẩn dữ liệu khi mất quyền. */ }
}

/** Ném lỗi khi dữ liệu hỏng: không đoán, vì yêu cầu trước có thể đã tạo lịch. */
export function readRecovery(key: string): Recovery | null {
  const raw = sessionStorage.getItem(key);
  if (!raw) return null;
  const value = JSON.parse(raw) as Recovery;
  const receiptKey = idSchema.parse(value.receiptKey);
  const pending = value.pending ? assistantCommandRequestSchema.parse(value.pending) : undefined;
  if (pending && pending.requestKey !== receiptKey) throw new Error('Mã yêu cầu khôi phục không khớp.');
  return { receiptKey, ...(pending ? { pending } : {}) };
}
