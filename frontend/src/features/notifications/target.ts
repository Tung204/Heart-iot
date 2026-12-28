import type { NotificationItem } from '@heart-iot/contracts/notifications';

/** Nơi xử lý một thông báo. Bản tin và nhắc giờ đọc ngay trong hộp thông báo. */
export function notificationPath(
  item: Pick<NotificationItem, 'incidentId' | 'kind' | 'subjectId'>,
): string {
  if (item.incidentId) return `/app/alerts/${item.incidentId}`;
  if (item.kind === 'sharing') return `/app/subjects/${item.subjectId}/share`;
  return '/app/alerts?view=notifications';
}
