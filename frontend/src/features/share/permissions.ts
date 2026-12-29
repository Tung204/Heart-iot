import type { CarePermissions } from '@heart-iot/contracts';

/** Câu tóm tắt quyền của người thân, dùng ở trang Chia sẻ và khi báo quyền vừa đổi. */
export function describePermissions(permissions: CarePermissions): string {
  const parts: string[] = [];
  parts.push(
    permissions.canViewMeasurements === false
      ? 'không xem số đo'
      : `xem số đo ${permissions.historyDays} ngày`,
  );
  if (permissions.canReceiveAlerts) {
    parts.push('nhận cảnh báo');
    if (permissions.canAcknowledge) parts.push('nhận hỗ trợ');
    if (permissions.canResolve) parts.push('đóng cảnh báo');
  } else {
    parts.push('không nhận cảnh báo');
  }
  if (permissions.canViewAi) parts.push('hỏi trợ lý');
  return parts.join(' · ');
}
