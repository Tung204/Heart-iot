import {
  notificationPreferencesSchema,
  pushSubscriptionListSchema,
  pushSubscriptionViewSchema,
  pushTestResultSchema,
} from '@heart-iot/contracts/notification-preferences';
import { apiRequest, parseResponse } from '../../lib/api';

/**
 * Nhận cảnh báo khi đã đóng ứng dụng, tính theo từng trình duyệt.
 * Máy chủ giữ danh sách máy nhận và gắn với phiên đăng nhập; ở đây chỉ nối trình
 * duyệt với danh sách đó.
 */

/** Tài khoản đã bật thông báo trên trình duyệt này; người khác đăng nhập thì không tự bật. */
const OWNER_KEY = 'push-owner-v1';

export type PushState =
  | { kind: 'unsupported' }
  /** Máy chủ chưa cấu hình khóa gửi. */
  | { kind: 'unavailable' }
  /** Người dùng đã chặn trong trình duyệt; chỉ họ mở lại được. */
  | { kind: 'blocked' }
  /** `care`: có nhận cả nhắc chăm sóc không. Lựa chọn theo tài khoản, dùng chung mọi máy. */
  | { kind: 'off'; publicKey: string; care: boolean }
  | { kind: 'on'; publicKey: string; subscriptionId: string; otherDevices: number; care: boolean };

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function readOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

function writeOwner(userId: string | null): void {
  try {
    if (userId) localStorage.setItem(OWNER_KEY, userId);
    else localStorage.removeItem(OWNER_KEY);
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ mất khả năng tự nối lại sau khi tải trang.
  }
}

function toKeyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

function sameKey(subscription: PushSubscription, publicKey: string): boolean {
  const current = subscription.options.applicationServerKey;
  if (!current) return true;
  const left = new Uint8Array(current);
  const right = toKeyBytes(publicKey);
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}

async function localSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration('/');
  return registration ? registration.pushManager.getSubscription() : null;
}

async function saveSubscription(subscription: PushSubscription): Promise<string> {
  const { endpoint, keys } = subscription.toJSON();
  const view = parseResponse(
    pushSubscriptionViewSchema,
    await apiRequest('/me/push-subscriptions', { method: 'POST', body: { endpoint, keys } }),
  );
  return view.id;
}

/** Trạng thái của trình duyệt này; đăng ký còn dùng được thì nối lại với phiên hiện tại. */
export async function readPushState(userId: string, signal?: AbortSignal): Promise<PushState> {
  if (!isPushSupported()) return { kind: 'unsupported' };
  const preferences = parseResponse(
    notificationPreferencesSchema,
    await apiRequest('/me/notification-preferences', { signal }),
  );
  const publicKey = preferences.webPushPublicKey;
  if (!preferences.webPushAvailable || !publicKey) return { kind: 'unavailable' };
  if (Notification.permission === 'denied') return { kind: 'blocked' };
  const subscription = await localSubscription();
  if (
    !subscription ||
    !preferences.webPush ||
    readOwner() !== userId ||
    !sameKey(subscription, publicKey)
  ) {
    // Lần đầu bật thì nhận cả hai; đã từng tắt nhắc chăm sóc thì giữ nguyên lựa chọn đó.
    return { kind: 'off', publicKey, care: preferences.webPush ? preferences.webPushCare : true };
  }
  const subscriptionId = await saveSubscription(subscription);
  const list = parseResponse(
    pushSubscriptionListSchema,
    await apiRequest('/me/push-subscriptions', { signal }),
  );
  return {
    kind: 'on',
    publicKey,
    subscriptionId,
    otherDevices: Math.max(0, list.items.length - 1),
    care: preferences.webPushCare,
  };
}

/** Bật/tắt riêng nhắc chăm sóc; cảnh báo ngã và SOS không bị ảnh hưởng. */
export async function setCarePush(webPushCare: boolean): Promise<void> {
  await apiRequest('/me/notification-preferences', { method: 'PUT', body: { webPushCare } });
}

/** Lần đầu trình duyệt phải tự đăng ký với dịch vụ đẩy; đo trên Chrome mới cài mất ~30 giây. */
const SUBSCRIBE_TIMEOUT_MS = 60_000;

/** Không để nút quay mãi khi mạng chặn dịch vụ đẩy; đăng ký xong muộn thì gỡ đi. */
async function subscribeWithTimeout(
  manager: PushManager,
  options: PushSubscriptionOptionsInit,
): Promise<PushSubscription> {
  const pending = manager.subscribe(options);
  let timer: number | undefined;
  let expired = false;
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => {
      expired = true;
      reject(new Error('push_subscribe_timeout'));
    }, SUBSCRIBE_TIMEOUT_MS);
  });
  void pending.then((late) => (expired ? late.unsubscribe() : undefined)).catch(() => undefined);
  try {
    return await Promise.race([pending, timeout]);
  } finally {
    window.clearTimeout(timer);
  }
}

/** Phải gọi ngay trong lúc người dùng bấm nút, nếu không trình duyệt từ chối hỏi quyền. */
export async function enablePush(
  userId: string,
  { publicKey, care }: { publicKey: string; care: boolean },
): Promise<'on' | 'blocked'> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'blocked';
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  const registration = await navigator.serviceWorker.ready;
  // Đăng ký còn sót của tài khoản trước hoặc của khóa cũ không dùng lại được.
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  const subscription = await subscribeWithTimeout(registration.pushManager, {
    userVisibleOnly: true,
    applicationServerKey: toKeyBytes(publicKey),
  });
  try {
    await saveSubscription(subscription);
    await apiRequest('/me/notification-preferences', { method: 'PUT', body: { webPush: true, webPushCare: care } });
  } catch (error) {
    // Máy chủ chưa lưu thì không để trình duyệt tưởng là đã bật.
    await subscription.unsubscribe();
    throw error;
  }
  writeOwner(userId);
  return 'on';
}

export async function disablePush(subscriptionId: string): Promise<void> {
  await apiRequest(`/me/push-subscriptions/${subscriptionId}`, { method: 'DELETE' });
  await forgetPushOnThisBrowser();
}

export async function sendTestPush(subscriptionId: string): Promise<'sent' | 'gone' | 'failed'> {
  const result = parseResponse(
    pushTestResultSchema,
    await apiRequest(`/me/push-subscriptions/${subscriptionId}/test`, { method: 'POST' }),
  );
  return result.status;
}

/** Sau khi đăng xuất: máy chủ đã ngừng gửi theo phiên, trình duyệt cũng bỏ đăng ký. */
export async function forgetPushOnThisBrowser(): Promise<void> {
  writeOwner(null);
  if (!isPushSupported()) return;
  try {
    await (await localSubscription())?.unsubscribe();
  } catch {
    // Không chặn đăng xuất vì trình duyệt không gỡ được.
  }
}
