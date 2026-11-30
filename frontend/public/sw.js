/* eslint-disable no-restricted-globals */
/**
 * Service Worker cho Web Push của Heart-IoT (V10b).
 *
 * - Chỉ hiển thị thông báo từ payload máy chủ gửi; nhóm chăm sóc không chứa số đo.
 * - Khi người dùng bấm thông báo, chỉ điều hướng tới đường dẫn nội bộ `/app/...`
 *   cùng origin để tránh open redirect.
 */

function sanitizeAppUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/app/alerts';
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/app') || trimmed.startsWith('//')) {
    return '/app/alerts';
  }
  try {
    const resolved = new URL(trimmed, self.location.origin);
    if (resolved.origin !== self.location.origin) return '/app/alerts';
    if (!resolved.pathname.startsWith('/app')) return '/app/alerts';
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return '/app/alerts';
  }
}

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title =
    typeof payload.title === 'string' && payload.title.trim().length > 0
      ? payload.title.trim()
      : 'Thông báo từ An Nhiên';
  const body =
    typeof payload.body === 'string' && payload.body.trim().length > 0
      ? payload.body.trim()
      : 'Mở ứng dụng để xem chi tiết.';
  const url = sanitizeAppUrl(payload.url);
  const tag =
    typeof payload.tag === 'string' && payload.tag.trim().length > 0
      ? payload.tag.trim()
      : 'heart-iot-notification';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      data: { url, target: payload.target ?? null },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = sanitizeAppUrl(event.notification.data && event.notification.data.url);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) {
            return client.navigate(targetUrl).then(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
