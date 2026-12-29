import { z } from 'zod';
import { idSchema, isoDateTimeSchema, userSummarySchema } from './core';

export const registerSchema = z
  .object({
    email: z.email().max(254),
    password: z.string().min(10).max(200),
    displayName: z.string().trim().min(1).max(120),
  })
  .strict();
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z
  .object({
    email: z.email().max(254),
    password: z.string().min(1).max(200),
  })
  .strict();
export type LoginInput = z.infer<typeof loginSchema>;

export const authSessionSchema = z.object({
  user: userSummarySchema,
  sessionExpiresAt: isoDateTimeSchema,
});
export type AuthSession = z.infer<typeof authSessionSchema>;

export const meSchema = z.object({
  user: userSummarySchema,
});
export type Me = z.infer<typeof meSchema>;

export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(120),
  })
  .strict();
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(200),
    newPassword: z.string().min(10).max(200),
  })
  .strict();
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

/** Số chữ số của mã khôi phục: 10^20 ≈ 66 bit, vượt mức tối thiểu 64 bit của NIST SP 800-63B. */
export const RECOVERY_CODE_DIGITS = 20;

/** Người dùng gõ lại từ giấy nên chấp nhận khoảng trắng và gạch nối ở bất kỳ đâu. */
export function normalizeRecoveryCode(raw: string): string {
  return raw.replace(/[\s-]/g, '');
}

/** Nhóm bốn số một cho dễ chép và dễ dò lại. */
export function formatRecoveryCode(digits: string): string {
  return normalizeRecoveryCode(digits).replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** Tạo mã mới phải nhập lại mật khẩu: phiên bị chiếm không tự lấy được đường vào lâu dài. */
export const createRecoveryCodeSchema = z
  .object({ currentPassword: z.string().min(1).max(200) })
  .strict();
export type CreateRecoveryCodeInput = z.infer<typeof createRecoveryCodeSchema>;

/** `code` chỉ xuất hiện trong response lúc tạo; máy chủ chỉ giữ bản băm. */
export const recoveryCodeSchema = z.object({
  code: z.string().regex(/^\d{4}(?: \d{4}){4}$/),
  createdAt: isoDateTimeSchema,
});
export type RecoveryCode = z.infer<typeof recoveryCodeSchema>;

export const recoveryCodeStatusSchema = z.object({ createdAt: isoDateTimeSchema.nullable() });
export type RecoveryCodeStatus = z.infer<typeof recoveryCodeStatusSchema>;

export const recoverPasswordSchema = z
  .object({
    email: z.email().max(254),
    code: z
      .string()
      .max(60)
      .regex(/^[\s-]*(?:\d[\s-]*){20}$/),
    newPassword: z.string().min(10).max(200),
  })
  .strict();
export type RecoverPasswordInput = z.infer<typeof recoverPasswordSchema>;

/** Mã cũ dùng xong là hết hiệu lực nên trả luôn mã mới để cất lại. */
export const recoverPasswordResultSchema = z.object({
  user: userSummarySchema,
  sessionExpiresAt: isoDateTimeSchema,
  recoveryCode: recoveryCodeSchema,
});
export type RecoverPasswordResult = z.infer<typeof recoverPasswordResultSchema>;

export const sessionSummarySchema = z.object({
  id: idSchema,
  createdAt: isoDateTimeSchema,
  expiresAt: isoDateTimeSchema,
  current: z.boolean(),
  /** Tên máy dễ nhận, ví dụ “Chrome trên Windows”; null khi không nhận ra hoặc phiên cũ. */
  device: z.string().max(80).nullable(),
});
export type SessionSummary = z.infer<typeof sessionSummarySchema>;

export const sessionListSchema = z.object({
  items: z.array(sessionSummarySchema),
});
export type SessionList = z.infer<typeof sessionListSchema>;
