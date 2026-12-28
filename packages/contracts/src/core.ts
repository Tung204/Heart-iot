import { z } from 'zod';

/** Mã định danh dạng UUID v4 (server sinh). */
export const idSchema = z.uuid();
/** RFC 3339 có offset (ví dụ 2026-11-14T09:20:00Z). */
export const isoDateTimeSchema = z.iso.datetime({ offset: true });
export const isoDateSchema = z.iso.date();

export const SESSION_COOKIE = 'an_session';
export const API_PREFIX = '/api/v1';

export const ERROR_CODES = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'VALIDATION_FAILED',
  'RATE_LIMITED',
  'DEVICE_AUTH_FAILED',
  'DEVICE_NOT_CLAIMED',
  'TARGET_AMBIGUOUS',
  'APPROVAL_STALE',
  'CAPABILITY_DISABLED',
  'EFFECT_UNKNOWN',
  'AI_UNAVAILABLE',
  'INTERNAL',
] as const;
export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const apiErrorSchema = z.object({
  code: errorCodeSchema,
  message: z.string().min(1),
  requestId: z.string().min(1),
  details: z.unknown().optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const userRoleSchema = z.enum(['user', 'admin']);
export type UserRole = z.infer<typeof userRoleSchema>;
export const userStatusSchema = z.enum(['active', 'disabled']);
export type UserStatus = z.infer<typeof userStatusSchema>;

export const userSummarySchema = z.object({
  id: idSchema,
  email: z.email(),
  displayName: z.string().min(1).max(120),
  role: userRoleSchema,
  status: userStatusSchema,
  createdAt: isoDateTimeSchema,
});
export type UserSummary = z.infer<typeof userSummarySchema>;

export const subjectRoleSchema = z.enum(['owner', 'caregiver']);
export type SubjectRole = z.infer<typeof subjectRoleSchema>;

export const carePermissionsSchema = z
  .object({
    historyDays: z.number().int().min(1).max(3650),
    canReceiveAlerts: z.boolean(),
    canAcknowledge: z.boolean(),
    canResolve: z.boolean(),
    canViewAi: z.boolean(),
    /**
     * Quyền đọc số đo, lịch sử đo và tệp CSV của hồ sơ.
     * Bản ghi `care_links`/`invitations` cũ chưa có khóa này: schema điền `true`
     * để không thu hẹp quyền đã cấp; helper `canViewMeasurements` cũng coi thiếu = true.
     */
    canViewMeasurements: z.boolean().default(true),
  })
  .strict();
/**
 * Quyền lưu trong `care_links.permissions`/`invitations.permissions`.
 * Bản ghi cũ có thể thiếu `canViewMeasurements` (xem `z.input`); khi đọc qua
 * `normalizeCarePermissions`/`carePermissionsSchema` giá trị luôn được điền.
 * Dùng `ResolvedCarePermissions` cho giá trị đã chuẩn hóa.
 */
export type CarePermissions = z.input<typeof carePermissionsSchema>;
export type ResolvedCarePermissions = z.output<typeof carePermissionsSchema>;

/**
 * Chuẩn hóa quyền đọc từ jsonb (DB cũ có thể thiếu `canViewMeasurements`).
 * Dùng ở biên đọc/ghi để mọi giá trị trả ra hợp đồng đều có đủ trường.
 */
export function normalizeCarePermissions(input: unknown): ResolvedCarePermissions {
  return carePermissionsSchema.parse(input);
}

/**
 * Quyền xem số đo/lịch sử. Thiếu trường (link cũ) được hiểu là `true`
 * để tương thích; chỉ `false` tường minh mới chặn dữ liệu sức khỏe.
 */
export function canViewMeasurements(
  permissions: Pick<CarePermissions, 'canViewMeasurements'> | null | undefined,
): boolean {
  return permissions?.canViewMeasurements !== false;
}

export const DEFAULT_CARE_PERMISSIONS: ResolvedCarePermissions = {
  historyDays: 30,
  canReceiveAlerts: true,
  canAcknowledge: true,
  canResolve: false,
  canViewAi: false,
  canViewMeasurements: true,
};

export const OWNER_PERMISSIONS: ResolvedCarePermissions = {
  historyDays: 3650,
  canReceiveAlerts: true,
  canAcknowledge: true,
  canResolve: true,
  canViewAi: true,
  canViewMeasurements: true,
};

/**
 * Bỏ các quyền không dùng được một mình: trợ lý đọc từ số đo, còn xác nhận/đóng cảnh báo
 * cần thấy cảnh báo trước (API trả 403 nếu thiếu). Gọi trước khi lưu để quyền hiển thị
 * cho chủ hồ sơ khớp với quyền thật sự có tác dụng.
 */
export function dropUnusablePermissions(
  permissions: ResolvedCarePermissions,
): ResolvedCarePermissions {
  return {
    ...permissions,
    canViewAi: permissions.canViewAi && permissions.canViewMeasurements,
    canAcknowledge: permissions.canAcknowledge && permissions.canReceiveAlerts,
    canResolve: permissions.canResolve && permissions.canReceiveAlerts,
  };
}

export function hasCarePermission(
  permissions: CarePermissions,
  action: 'receive_alerts' | 'acknowledge' | 'resolve' | 'view_ai',
): boolean {
  switch (action) {
    case 'receive_alerts':
      return permissions.canReceiveAlerts;
    case 'acknowledge':
      return permissions.canAcknowledge;
    case 'resolve':
      return permissions.canResolve;
    case 'view_ai':
      return permissions.canViewAi;
  }
}

export const heartRateQualitySchema = z.enum(['valid', 'poor_signal', 'not_worn', 'sensor_error']);
export type HeartRateQuality = z.infer<typeof heartRateQualitySchema>;
export const motionQualitySchema = z.enum(['valid', 'sensor_error']);
export type MotionQuality = z.infer<typeof motionQualitySchema>;

export const incidentTypeSchema = z.enum(['fall', 'sos']);
export type IncidentType = z.infer<typeof incidentTypeSchema>;
export const incidentStateSchema = z.enum([
  'suspected',
  'open',
  'acknowledged',
  'resolved',
  'cancelled',
  'unconfirmed',
]);
export type IncidentState = z.infer<typeof incidentStateSchema>;
/**
 * Cảnh báo đang cần người để ý. `unconfirmed` nằm ở đây: thiết bị nghi có ngã rồi
 * không báo kết quả nữa (hết pin, mất mạng, hỏng vì va đập) nên phải có người gọi
 * kiểm tra. `suspected` không nằm ở đây vì người đeo còn trong thời gian tự hủy.
 */
export const INCIDENT_ACTIVE_STATES: readonly IncidentState[] = ['open', 'unconfirmed', 'acknowledged'];
/** Chưa ai nhận: được phép xác nhận hỗ trợ và được nhắc lại theo chính sách leo thang. */
export const INCIDENT_AWAITING_STATES: readonly IncidentState[] = ['open', 'unconfirmed'];

/**
 * Sự cố được tính vào thống kê. Bỏ `suspected` (chưa có kết quả) và `cancelled`
 * (người đeo đã tự hủy): đếm chúng là báo cho gia đình hoặc bác sĩ những lần ngã
 * không có thật.
 */
export const REPORTED_INCIDENT_STATES: readonly IncidentState[] = [
  'open',
  'unconfirmed',
  'acknowledged',
  'resolved',
];

/** Đã kiểm tra và biết là báo nhầm: vẫn là một cảnh báo, nhưng không phải một lần ngã. */
export function isFalseAlarmOutcome(resolutionOutcome: string | null): boolean {
  return resolutionOutcome === 'false_alarm' || resolutionOutcome === 'cancelled_by_user';
}

export function isActiveIncidentState(state: IncidentState): boolean {
  return INCIDENT_ACTIVE_STATES.includes(state);
}

export function isAwaitingIncidentState(state: IncidentState): boolean {
  return INCIDENT_AWAITING_STATES.includes(state);
}

export const pageQuerySchema = z.object({
  cursor: z.string().max(1024).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type PageQuery = z.infer<typeof pageQuerySchema>;

export function pageSchema<T extends z.ZodTypeAny>(item: T) {
  return z.object({
    items: z.array(item),
    nextCursor: z.string().nullable(),
  });
}

export function zodDetails(error: z.ZodError): Array<{ path: string; message: string }> {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
  }));
}

/** Nhãn nguồn dữ liệu hiển thị trên UI, tránh nhầm dữ liệu mô phỏng với dữ liệu đo. */
export function isSyntheticDataSource(value: string): boolean {
  return value === 'simulator' || value === 'synthetic';
}
