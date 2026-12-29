import {
  notificationListSchema,
  type NotificationList,
} from '@heart-iot/contracts/notifications';
import { apiRequest, parseResponse } from '../../lib/api';

/** GET /notifications — hộp thư trong ứng dụng + số chưa đọc. */
export async function fetchNotifications(signal?: AbortSignal): Promise<NotificationList> {
  const data = await apiRequest<unknown>('/notifications', { signal });
  return parseResponse(notificationListSchema, data);
}

/** POST /notifications/read — đánh dấu các thông báo đang hiện là đã đọc (204). */
export async function markNotificationsRead(ids: string[]): Promise<void> {
  await apiRequest<void>('/notifications/read', { method: 'POST', body: { ids } });
}
