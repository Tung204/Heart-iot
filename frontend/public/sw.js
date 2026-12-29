/*
 * Service worker chỉ để nhận thông báo đẩy khi ứng dụng đã đóng.
 * Không chặn `fetch` và không lưu cache: dữ liệu sức khỏe không nằm lại trên máy,
 * và trang luôn lấy bản mới nhất từ máy chủ.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

function readPayload(event) {
  try {
    const data = event.data ? event.data.json() : null;
    if (data && typeof data.title === 'string') return data;
  } catch {
    // Nội dung hỏng vẫn phải hiện: thà báo chung chung còn hơn bỏ qua một cảnh báo.
  }
  return { title: 'Có thông báo mới', body: 'Mở ứng dụng để xem.', url: '/app/alerts', tag: 'notice' };
}

/** Chỉ mở trang trong ứng dụng, kể cả khi nội dung thông báo bị sửa. */
function safeUrl(value) {
  const url = new URL(typeof value === 'string' ? value : '/app/alerts', self.location.origin);
  return url.origin === self.location.origin && url.pathname.startsWith('/app')
    ? url.href
    : new URL('/app/alerts', self.location.origin).href;
}

self.addEventListener('push', (event) => {
  const data = readPayload(event);
  const isAlert = typeof data.tag === 'string' && data.tag.startsWith('alert:');
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      // Cùng cảnh báo thì thay nội dung cũ nhưng vẫn rung/kêu lại.
      renotify: Boolean(data.tag),
      requireInteraction: isAlert,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      lang: 'vi',
      data: { url: safeUrl(data.url) },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = safeUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if (!new URL(client.url).pathname.startsWith('/app')) continue;
        try {
          await client.focus();
          await client.navigate(url);
          return;
        } catch {
          // Tab không cho điều hướng: mở cửa sổ mới bên dưới.
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});

/** Trình duyệt tự đổi đăng ký: báo lại cho máy chủ, nếu không máy này sẽ im lặng. */
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const options = event.oldSubscription && event.oldSubscription.options;
      const next =
        event.newSubscription ||
        (options ? await self.registration.pushManager.subscribe(options) : null);
      if (!next) return;
      const { endpoint, keys } = next.toJSON();
      await fetch('/api/v1/me/push-subscriptions', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint, keys }),
      });
    })(),
  );
});
