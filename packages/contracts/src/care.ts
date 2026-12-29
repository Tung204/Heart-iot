import { z } from 'zod';
import {
  carePermissionsSchema,
  idSchema,
  isoDateTimeSchema,
  userSummarySchema,
  type ResolvedCarePermissions,
} from './core';

/** Token lời mời dạng base64url; chỉ trả một lần khi tạo lời mời. */
export const invitationTokenSchema = z.string().min(20).max(256);
export type InvitationToken = z.infer<typeof invitationTokenSchema>;

/** Tạo lời mời chia sẻ: chỉ chủ hồ sơ. */
export const createInvitationSchema = z
  .object({
    email: z.email(),
    permissions: carePermissionsSchema,
    expiresInHours: z.int().min(1).max(720).default(72),
  })
  .strict();
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;

export const invitationStatusSchema = z.enum(['pending', 'accepted', 'expired', 'revoked']);
export type InvitationStatus = z.infer<typeof invitationStatusSchema>;

/**
 * Lời mời cho chủ hồ sơ quản lý. Email đầy đủ chỉ trả cho owner;
 * preview công khai dùng `publicInvitationSchema` (không có email).
 */
export const invitationSummarySchema = z.object({
  id: idSchema,
  subjectId: idSchema,
  email: z.email(),
  permissions: carePermissionsSchema,
  status: invitationStatusSchema,
  createdAt: isoDateTimeSchema,
  expiresAt: isoDateTimeSchema,
  acceptedAt: isoDateTimeSchema.nullable(),
  revokedAt: isoDateTimeSchema.nullable(),
});
export type InvitationSummary = z.infer<typeof invitationSummarySchema>;

export const invitationListSchema = z.object({ items: z.array(invitationSummarySchema) });
export type InvitationList = z.infer<typeof invitationListSchema>;

/** Kết quả tạo lời mời: `token` chỉ trả đúng một lần ở đây. */
export const invitationCreatedSchema = z.object({
  invitation: invitationSummarySchema,
  token: invitationTokenSchema,
  acceptUrl: z.string().min(1),
});
export type InvitationCreated = z.infer<typeof invitationCreatedSchema>;

/**
 * Preview công khai của lời mời: không có email người được mời,
 * không có dữ liệu sức khỏe. Chỉ trả khi lời mời còn pending.
 */
export const publicInvitationSchema = z.object({
  subjectName: z.string().min(1).max(120),
  inviterName: z.string().min(1).max(120),
  permissions: carePermissionsSchema,
  expiresAt: isoDateTimeSchema,
  status: z.literal('pending'),
});
export type PublicInvitation = z.infer<typeof publicInvitationSchema>;

/** Liên kết chăm sóc (active hoặc revoked) cho chủ hồ sơ quản lý. */
export const careLinkSummarySchema = z.object({
  id: idSchema,
  subjectId: idSchema,
  caregiver: userSummarySchema,
  permissions: carePermissionsSchema,
  status: z.enum(['active', 'revoked']),
  sharedFrom: isoDateTimeSchema,
  acceptedAt: isoDateTimeSchema.nullable(),
  revokedAt: isoDateTimeSchema.nullable(),
});
export type CareLinkSummary = z.infer<typeof careLinkSummarySchema>;

/**
 * Đổi quyền của một liên kết đang hiệu lực: gửi **đủ** bộ quyền, không gửi từng phần.
 * `canViewMeasurements` bắt buộc ở đây; mặc định `true` chỉ dành cho dữ liệu cũ, nếu áp
 * vào lệnh sửa thì quên gửi trường này sẽ âm thầm mở số đo.
 */
export const updateCareLinkSchema = z
  .object({
    permissions: carePermissionsSchema.extend({ canViewMeasurements: z.boolean() }).strict(),
  })
  .strict();
export type UpdateCareLinkInput = z.infer<typeof updateCareLinkSchema>;

/** Sửa quyền trong lời mời đang chờ: cùng luật; không đổi email, hạn hay đường dẫn. */
export const updateInvitationSchema = updateCareLinkSchema;
export type UpdateInvitationInput = UpdateCareLinkInput;

/**
 * Chấp nhận lời mời. `expectedPermissions` là bộ quyền người được mời đã đọc; chủ hồ sơ
 * sửa lời mời sau lúc đó thì trả 409 để họ xem lại, không âm thầm nhận quyền khác.
 */
export const acceptInvitationSchema = z
  .object({ expectedPermissions: carePermissionsSchema.optional() })
  .strict()
  .optional();
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;

export const careLinkListSchema = z.object({ items: z.array(careLinkSummarySchema) });
export type CareLinkList = z.infer<typeof careLinkListSchema>;

// ---------------------------------------------------------------------------
// Người thân xin thêm quyền
// ---------------------------------------------------------------------------

/** Chính sách demo: đủ để sửa một yêu cầu gửi nhầm, không đủ để làm phiền chủ hồ sơ. */
export const PERMISSION_REQUESTS_PER_DAY = 3;

/** Chỉ xin **thêm**: mỗi quyền là `true`, hoặc số ngày lịch sử lớn hơn hiện tại. */
export const permissionAskSchema = z
  .object({
    canViewMeasurements: z.literal(true).optional(),
    historyDays: z.int().min(1).max(3650).optional(),
    canViewAi: z.literal(true).optional(),
    canReceiveAlerts: z.literal(true).optional(),
    canAcknowledge: z.literal(true).optional(),
    canResolve: z.literal(true).optional(),
  })
  .strict();
export type PermissionAsk = z.infer<typeof permissionAskSchema>;

export const createPermissionRequestSchema = z
  .object({
    ask: permissionAskSchema.refine((ask) => Object.keys(ask).length > 0, {
      message: 'Chọn ít nhất một quyền muốn xin.',
    }),
    note: z.string().trim().max(200).optional(),
  })
  .strict();
export type CreatePermissionRequestInput = z.infer<typeof createPermissionRequestSchema>;

/** Đồng ý thì gửi đủ bộ quyền chủ hồ sơ đã xem trên form, có thể ít hơn điều được xin. */
export const decidePermissionRequestSchema = z.discriminatedUnion('decision', [
  updateCareLinkSchema.extend({ decision: z.literal('approve') }).strict(),
  z.object({ decision: z.literal('decline') }).strict(),
]);
export type DecidePermissionRequestInput = z.infer<typeof decidePermissionRequestSchema>;

export const permissionRequestSchema = z.object({
  id: idSchema,
  subjectId: idSchema,
  careLinkId: idSchema,
  caregiverName: z.string().min(1),
  ask: permissionAskSchema,
  note: z.string().max(200).nullable(),
  status: z.enum(['pending', 'approved', 'declined', 'withdrawn']),
  createdAt: isoDateTimeSchema,
  decidedAt: isoDateTimeSchema.nullable(),
});
export type PermissionRequest = z.infer<typeof permissionRequestSchema>;

export const permissionRequestListSchema = z.object({ items: z.array(permissionRequestSchema) });
export type PermissionRequestList = z.infer<typeof permissionRequestListSchema>;

/** Thêm quyền gốc mà quyền được xin cần tới, để chủ hồ sơ thấy đúng thứ mình sẽ mở. */
export function withRequiredPermissions(ask: PermissionAsk): PermissionAsk {
  return {
    ...ask,
    ...(ask.canViewAi || ask.historyDays ? { canViewMeasurements: true as const } : {}),
    ...(ask.canAcknowledge || ask.canResolve ? { canReceiveAlerts: true as const } : {}),
  };
}

/** Phần của yêu cầu mà bộ quyền này chưa đáp ứng; rỗng nghĩa là đã đủ. */
export function missingFromAsk(
  permissions: ResolvedCarePermissions,
  ask: PermissionAsk,
): PermissionAsk {
  const missing = { ...ask };
  if (permissions.canViewMeasurements) delete missing.canViewMeasurements;
  if (permissions.canViewAi) delete missing.canViewAi;
  if (permissions.canReceiveAlerts) delete missing.canReceiveAlerts;
  if (permissions.canAcknowledge) delete missing.canAcknowledge;
  if (permissions.canResolve) delete missing.canResolve;
  if (
    missing.historyDays !== undefined &&
    permissions.canViewMeasurements &&
    permissions.historyDays >= missing.historyDays
  ) {
    delete missing.historyDays;
  }
  return missing;
}

/** Bộ quyền nếu chủ hồ sơ đồng ý hết; dùng để điền sẵn form, chưa có hiệu lực. */
export function grantAsk(
  permissions: ResolvedCarePermissions,
  ask: PermissionAsk,
): ResolvedCarePermissions {
  return {
    ...permissions,
    ...ask,
    historyDays: Math.max(permissions.historyDays, ask.historyDays ?? 0),
  };
}

export function describePermissionAsk(ask: PermissionAsk): string[] {
  const parts: string[] = [];
  if (ask.canViewMeasurements) parts.push('xem số đo và lịch sử');
  if (ask.historyDays) parts.push(`xem lại ${ask.historyDays} ngày`);
  if (ask.canViewAi) parts.push('xem tóm tắt AI');
  if (ask.canReceiveAlerts) parts.push('nhận cảnh báo');
  if (ask.canAcknowledge) parts.push('xác nhận đang hỗ trợ');
  if (ask.canResolve) parts.push('đóng cảnh báo');
  return parts;
}
