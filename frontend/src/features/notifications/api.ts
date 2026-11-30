import {
  notificationListSchema,
  type NotificationList,
} from '@heart-iot/contracts/notifications';
import {
  notificationPreferencesSchema,
  pushSubscriptionListSchema,
  pushSubscriptionViewSchema,
  type NotificationPreferences,
  type NotificationPreferencesUpdate,
  type PushSubscriptionInput,
  type PushSubscriptionList,
  type PushSubscriptionView,
} from '@heart-iot/contracts/notification-preferences';
import { apiRequest, parseResponse } from '../../lib/api';

/** GET /notifications — hộp thư trong ứng dụng + số chưa đọc. */
export async function fetchNotifications(signal?: AbortSignal): Promise<NotificationList> {
  const data = await apiRequest<unknown>('/notifications', { signal });
  return parseResponse(notificationListSchema, data);
}

/** POST /notifications/:id/read — đánh dấu đã đọc (204). */
export async function markNotificationRead(id: string): Promise<void> {
  await apiRequest<void>(`/notifications/${id}/read`, { method: 'POST' });
}

/** GET /me/notification-preferences — tuỳ chọn kênh thông báo và khoá VAPID công khai. */
export async function fetchNotificationPreferences(
  signal?: AbortSignal,
): Promise<NotificationPreferences> {
  const data = await apiRequest<unknown>('/me/notification-preferences', { signal });
  return parseResponse(notificationPreferencesSchema, data);
}

/** PUT /me/notification-preferences — bật/tắt Web Push cảnh báo khẩn và/hoặc chăm sóc. */
export async function updateNotificationPreferences(
  input: NotificationPreferencesUpdate,
): Promise<NotificationPreferences> {
  const data = await apiRequest<unknown>('/me/notification-preferences', {
    method: 'PUT',
    body: input,
  });
  return parseResponse(notificationPreferencesSchema, data);
}

/** GET /me/push-subscriptions — danh sách thiết bị Web Push (chỉ id + host). */
export async function fetchPushSubscriptions(signal?: AbortSignal): Promise<PushSubscriptionList> {
  const data = await apiRequest<unknown>('/me/push-subscriptions', { signal });
  return parseResponse(pushSubscriptionListSchema, data);
}

/** POST /me/push-subscriptions — đăng ký trình duyệt hiện tại nhận Web Push. */
export async function registerPushSubscription(
  input: PushSubscriptionInput,
): Promise<PushSubscriptionView> {
  const data = await apiRequest<unknown>('/me/push-subscriptions', {
    method: 'POST',
    body: input,
  });
  return parseResponse(pushSubscriptionViewSchema, data);
}

/** DELETE /me/push-subscriptions/:id — xoá một thiết bị Web Push (204). */
export async function deletePushSubscription(id: string): Promise<void> {
  await apiRequest<void>(`/me/push-subscriptions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
