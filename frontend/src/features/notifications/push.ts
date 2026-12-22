import type { PushSubscriptionInput } from '@heart-iot/contracts/notification-preferences';
import { deletePushSubscription } from './api';

const STORAGE_PREFIX = 'an:web-push-subscription-id:';
const SW_PATH = '/sw.js';

export type BrowserPushPermission = NotificationPermission | 'unsupported';

/** Chuyển khóa công khai VAPID (base64url) sang mảng byte cho `pushManager.subscribe`. */
export function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index);
  }
  return output;
}

export function isWebPushSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    window.isSecureContext !== false &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function getBrowserPushPermission(): BrowserPushPermission {
  if (!isWebPushSupported()) return 'unsupported';
  return Notification.permission;
}

export function getLocalPushSubscriptionId(userId: string): string | null {
  try {
    return window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

export function saveLocalPushSubscriptionId(userId: string, subscriptionId: string): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, subscriptionId);
  } catch {
    // Không ghi được localStorage không chặn đăng ký push.
  }
}

export function clearLocalPushSubscriptionId(userId: string): void {
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${userId}`);
  } catch {
    // Bỏ qua khi storage bị hạn chế.
  }
}

async function getSwRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!isWebPushSupported()) return null;
  const existing = await navigator.serviceWorker.getRegistration(SW_PATH);
  if (existing) return existing;
  return (await navigator.serviceWorker.getRegistration('/')) ?? null;
}

export async function hasActiveBrowserPushSubscription(): Promise<boolean> {
  const registration = await getSwRegistration();
  if (!registration?.pushManager) return false;
  const sub = await registration.pushManager.getSubscription();
  return sub !== null;
}

/**
 * Xin quyền thông báo (nếu chưa hỏi), đăng ký Service Worker `/sw.js` và lấy
 * `PushSubscriptionInput` hợp lệ để gửi lên backend.
 */
export async function subscribeBrowserPush(
  vapidPublicKey: string,
): Promise<{ status: 'subscribed'; input: PushSubscriptionInput } | { status: 'denied' | 'dismissed' }> {
  if (!isWebPushSupported()) {
    throw new Error('Trình duyệt hiện tại không hỗ trợ Web Push.');
  }
  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission === 'denied') return { status: 'denied' };
  if (permission !== 'granted') return { status: 'dismissed' };

  const registration = await navigator.serviceWorker.register(SW_PATH, { scope: '/' });
  const ready = navigator.serviceWorker.ready ? await navigator.serviceWorker.ready : registration;
  const manager = ready.pushManager ?? registration.pushManager;
  const existing = await manager.getSubscription();
  const subscription =
    existing ??
    (await manager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    }));

  const json = subscription.toJSON();
  const endpoint = json.endpoint ?? subscription.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) {
    throw new Error('Trình duyệt không trả đủ khóa đăng ký Web Push.');
  }
  return {
    status: 'subscribed',
    input: {
      endpoint,
      expirationTime: json.expirationTime ?? null,
      keys: { p256dh, auth },
    },
  };
}

export async function unsubscribeBrowserPush(): Promise<boolean> {
  const registration = await getSwRegistration();
  if (!registration?.pushManager) return false;
  const sub = await registration.pushManager.getSubscription();
  if (!sub) return false;
  return sub.unsubscribe();
}

/**
 * Gọi best-effort trước khi POST /auth/logout để tránh lộ cảnh báo và tránh lỗi
 * 409 khi tài khoản khác đăng nhập trên cùng trình duyệt. Mọi lỗi đều được nuốt
 * để không bao giờ chặn thao tác đăng xuất.
 */
export async function cleanupPushOnLogout(userId?: string): Promise<void> {
  if (userId) {
    const localId = getLocalPushSubscriptionId(userId);
    if (localId) {
      try {
        await deletePushSubscription(localId);
      } catch {
        // Phiên có thể đã hết hạn hoặc bản ghi đã xoá; tiếp tục dọn phía trình duyệt.
      }
      clearLocalPushSubscriptionId(userId);
    }
  }
  try {
    await unsubscribeBrowserPush();
  } catch {
    // Không chặn đăng xuất khi Service Worker không sẵn sàng.
  }
}
