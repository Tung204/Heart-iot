import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { errorEnvelope, mockResponse, renderPage, USER, type FetchHandler } from '../../test/utils';
import { PushCard } from './PushCard';
import { forgetPushOnThisBrowser } from './push';

const PUBLIC_KEY = 'BL7ELU24fJTAlH5Kyl8N6BDCac8u9li_U5PIwG963MOvdYs9s7LSzj8x_7v7RFdLZ9Eap50PiiyF5K0TDAis7t0';
const SUBSCRIPTION_ID = 'c1c1c1c1-1111-4111-8111-111111111111';

/** Trình duyệt giả: chỉ các API đẩy mà trang dùng. */
function installBrowser(permission: NotificationPermission = 'default') {
  let current: ReturnType<typeof makeSubscription> | null = null;
  function makeSubscription(key: Uint8Array) {
    return {
      options: { applicationServerKey: key.slice().buffer },
      toJSON: () => ({
        endpoint: 'https://push.example.test/send/browser',
        expirationTime: null,
        keys: { p256dh: 'p'.repeat(40), auth: 'a'.repeat(20) },
      }),
      unsubscribe: vi.fn(async () => {
        current = null;
        return true;
      }),
    };
  }
  const registration = {
    pushManager: {
      getSubscription: async () => current,
      subscribe: vi.fn(async (options: { applicationServerKey: Uint8Array }) => {
        current = makeSubscription(options.applicationServerKey);
        return current;
      }),
    },
  };
  const notification = { permission, requestPermission: vi.fn(async () => 'granted') };
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', notification);
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      ready: Promise.resolve(registration),
      register: vi.fn(async () => registration),
      getRegistration: async () => registration,
    },
  });
  return { notification, registration, subscribed: () => current !== null };
}

function api(options: { available?: boolean; saveFails?: boolean } = {}) {
  const calls: Array<{ path: string; method: string; body: unknown }> = [];
  let webPush = false;
  let webPushCare = false;
  let saved = false;
  const handler: FetchHandler = (url, init) => {
    const path = url.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ path, method, body });
    const view = {
      id: SUBSCRIPTION_ID,
      endpointHost: 'push.example.test',
      createdAt: '2026-12-27T09:00:00.000Z',
      lastUsedAt: null,
    };
    if (path === '/me') return mockResponse({ user: USER });
    if (path === '/me/notification-preferences') {
      if (method === 'PUT') {
        webPush = body.webPush ?? webPush;
        webPushCare = body.webPushCare ?? webPushCare;
      }
      const available = options.available !== false;
      return mockResponse({
        inApp: true,
        webPush,
        webPushCare,
        webPushAvailable: available,
        webPushPublicKey: available ? PUBLIC_KEY : null,
      });
    }
    if (path === '/me/push-subscriptions' && method === 'POST') {
      if (options.saveFails) return mockResponse(errorEnvelope('Máy chủ bận.', 'INTERNAL'), 500);
      saved = true;
      return mockResponse(view, 201);
    }
    if (path === '/me/push-subscriptions') {
      return mockResponse({ available: true, items: saved ? [view] : [] });
    }
    if (path.endsWith('/test')) return mockResponse({ status: 'sent' });
    if (method === 'DELETE') {
      saved = false;
      return mockResponse(undefined, 204);
    }
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
  return { handler, calls };
}

describe('Cài đặt › Thông báo (FR-12)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  });

  it('bật → đăng ký với máy chủ, gửi thử, rồi tắt trên máy này', async () => {
    const browser = installBrowser();
    const { handler, calls } = api();
    const user = userEvent.setup();
    renderPage(<PushCard />, handler);

    const enable = await screen.findByRole('button', { name: 'Bật trên máy này' });
    // Chưa bấm thì không hỏi quyền.
    expect(browser.notification.requestPermission).not.toHaveBeenCalled();
    await user.click(enable);
    expect(await screen.findByText('Máy này đang nhận cảnh báo')).toBeInTheDocument();
    expect(browser.registration.pushManager.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true }),
    );
    const posted = calls.find((call) => call.path === '/me/push-subscriptions' && call.method === 'POST')!;
    expect(Object.keys(posted.body as object).sort()).toEqual(['endpoint', 'keys']);

    await user.click(screen.getByRole('button', { name: 'Gửi thử' }));
    expect(await screen.findByText(/^Đã gửi\./)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tắt trên máy này' }));
    expect(await screen.findByRole('button', { name: 'Bật trên máy này' })).toBeInTheDocument();
    expect(browser.subscribed()).toBe(false);
  });

  it('tắt riêng nhắc chăm sóc, cảnh báo vẫn bật; bật lại máy này vẫn nhớ lựa chọn', async () => {
    installBrowser();
    const { handler, calls } = api();
    const user = userEvent.setup();
    renderPage(<PushCard />, handler);
    await user.click(await screen.findByRole('button', { name: 'Bật trên máy này' }));
    const care = await screen.findByRole('switch', { name: 'Báo cả giờ nhắc và bản tin' });
    expect(care).toBeChecked();
    await user.click(care);
    await waitFor(() => expect(care).not.toBeChecked());
    const puts = () => calls.filter((call) => call.method === 'PUT').map((call) => call.body);
    expect(puts()).toEqual([{ webPush: true, webPushCare: true }, { webPushCare: false }]);
    expect(screen.getByText('Máy này đang nhận cảnh báo')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tắt trên máy này' }));
    await user.click(await screen.findByRole('button', { name: 'Bật trên máy này' }));
    expect(await screen.findByRole('switch', { name: 'Báo cả giờ nhắc và bản tin' })).not.toBeChecked();
    expect(puts().at(-1)).toEqual({ webPush: true, webPushCare: false });
  });

  it('máy chủ không lưu được → trình duyệt cũng bỏ đăng ký, không báo nhầm là đã bật', async () => {
    const browser = installBrowser();
    const { handler } = api({ saveFails: true });
    const user = userEvent.setup();
    renderPage(<PushCard />, handler);
    await user.click(await screen.findByRole('button', { name: 'Bật trên máy này' }));
    expect(await screen.findByText('Chưa thực hiện được')).toBeInTheDocument();
    expect(browser.subscribed()).toBe(false);
    expect(screen.queryByText('Máy này đang nhận cảnh báo')).not.toBeInTheDocument();
  });

  it('đăng xuất bỏ đăng ký của trình duyệt', async () => {
    const browser = installBrowser();
    const { handler } = api();
    const user = userEvent.setup();
    renderPage(<PushCard />, handler);
    await user.click(await screen.findByRole('button', { name: 'Bật trên máy này' }));
    await screen.findByText('Máy này đang nhận cảnh báo');
    await forgetPushOnThisBrowser();
    expect(browser.subscribed()).toBe(false);
  });

  it('nói đúng lý do khi bị chặn, máy chủ chưa bật hoặc trình duyệt không hỗ trợ', async () => {
    installBrowser('denied');
    const blocked = renderPage(<PushCard />, api().handler);
    expect(await screen.findByText(/Bạn đã chặn thông báo/)).toBeInTheDocument();
    blocked.unmount();

    installBrowser();
    const off = renderPage(<PushCard />, api({ available: false }).handler);
    // Không bật được thì ẩn cả thẻ, không để một câu không bấm được gì.
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Thông báo' })).not.toBeInTheDocument());
    off.unmount();

    vi.stubGlobal('isSecureContext', false);
    const { handler, calls } = api();
    renderPage(<PushCard />, handler);
    expect(screen.getByText(/không nhận được thông báo khi đóng ứng dụng/)).toBeInTheDocument();
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(calls.some((call) => call.path.includes('push'))).toBe(false);
  });
});
