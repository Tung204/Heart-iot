import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NotificationsCard } from './NotificationsCard';
import {
  cleanupPushOnLogout,
  getLocalPushSubscriptionId,
  saveLocalPushSubscriptionId,
} from '../notifications/push';
import { errorEnvelope, mockResponse, renderPage, stubFetch, USER } from '../../test/utils';

const SUB_ID = '55555555-5555-4555-8555-555555555555';
const TEST_VAPID_KEY = 'BL7ELU24fJTAlH5Kyl8N6BDCac8u9li_U5PIwG963MOvdYs9s7LSzj8x_7v7RFdLZ9Eap50PiiyF5K0TDAis7t0';

const originalServiceWorker = navigator.serviceWorker;
const originalPushManager = (window as unknown as Record<string, unknown>).PushManager;
const originalNotification = (window as unknown as Record<string, unknown>).Notification;

function stubBrowserPush(options: {
  permission?: NotificationPermission;
  requestResult?: NotificationPermission;
  unsubscribe?: () => Promise<boolean>;
} = {}) {
  const unsubscribe = options.unsubscribe ?? vi.fn(async () => true);
  let activeSub: {
    endpoint: string;
    toJSON: () => {
      endpoint: string;
      expirationTime: null;
      keys: { p256dh: string; auth: string };
    };
    unsubscribe: typeof unsubscribe;
  } | null = null;

  const pushManager = {
    getSubscription: vi.fn(async () => activeSub),
    subscribe: vi.fn(async () => {
      activeSub = {
        endpoint: 'https://push.example.test/send/browser-1',
        toJSON: () => ({
          endpoint: 'https://push.example.test/send/browser-1',
          expirationTime: null,
          keys: {
            p256dh: TEST_VAPID_KEY,
            auth: 'juarI8x__VnHvsOgfeAPHg',
          },
        }),
        unsubscribe: vi.fn(async () => {
          activeSub = null;
          return unsubscribe();
        }),
      };
      return activeSub;
    }),
  };

  const registration = { pushManager };

  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      register: vi.fn(async () => registration),
      getRegistration: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
    },
  });
  Object.defineProperty(window, 'PushManager', {
    configurable: true,
    value: function PushManager() {},
  });
  let permission: NotificationPermission = options.permission ?? 'default';
  Object.defineProperty(window, 'Notification', {
    configurable: true,
    value: {
      get permission() {
        return permission;
      },
      requestPermission: vi.fn(async () => {
        permission = options.requestResult ?? 'granted';
        return permission;
      }),
    },
  });

  return { pushManager, unsubscribe, setSub: (value: typeof activeSub) => { activeSub = value; } };
}

afterEach(() => {
  window.localStorage.clear();
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: originalServiceWorker,
  });
  Object.defineProperty(window, 'PushManager', {
    configurable: true,
    value: originalPushManager,
  });
  Object.defineProperty(window, 'Notification', {
    configurable: true,
    value: originalNotification,
  });
});

describe('NotificationsCard — cài đặt Web Push (V10b)', () => {
  it('cờ máy chủ tắt → hiển thị trung thực trạng thái và khóa hai công tắc push', async () => {
    renderPage(<NotificationsCard userId={USER.id} />, (url) => {
      if (url.endsWith('/me/notification-preferences')) {
        return mockResponse({
          inApp: true,
          webPush: false,
          webPushCare: false,
          webPushAvailable: false,
          webPushPublicKey: null,
        });
      }
      if (url.endsWith('/me/push-subscriptions')) {
        return mockResponse({ available: false, items: [] });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    expect(await screen.findByText('Web Push chưa được bật trên máy chủ')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Cảnh báo khẩn và nhắc lại/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /Nhắc vận động và bản tin cuối ngày/ })).toBeDisabled();
  });

  it('cờ bật + trình duyệt hỗ trợ → bật từng loại riêng biệt, đăng ký và xóa thiết bị', async () => {
    stubBrowserPush({ permission: 'default', requestResult: 'granted' });
    const user = userEvent.setup();
    const putBodies: unknown[] = [];
    let state = {
      inApp: true as const,
      webPush: false,
      webPushCare: false,
      webPushAvailable: true,
      webPushPublicKey: TEST_VAPID_KEY,
    };
    let devices: Array<{
      id: string;
      endpointHost: string;
      createdAt: string;
      lastUsedAt: string | null;
    }> = [];

    renderPage(<NotificationsCard userId={USER.id} />, (url, init) => {
      const method = init?.method ?? 'GET';
      if (url.endsWith('/me/notification-preferences') && method === 'GET') {
        return mockResponse(state);
      }
      if (url.endsWith('/me/notification-preferences') && method === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          webPush?: boolean;
          webPushCare?: boolean;
        };
        putBodies.push(body);
        state = {
          ...state,
          webPush: body.webPush ?? state.webPush,
          webPushCare: body.webPushCare ?? state.webPushCare,
        };
        return mockResponse(state);
      }
      if (url.endsWith('/me/push-subscriptions') && method === 'GET') {
        return mockResponse({ available: true, items: devices });
      }
      if (url.endsWith('/me/push-subscriptions') && method === 'POST') {
        const created = {
          id: SUB_ID,
          endpointHost: 'push.example.test',
          createdAt: '2026-11-30T03:30:00.000Z',
          lastUsedAt: null,
        };
        devices = [created];
        return mockResponse(created, 201);
      }
      if (url.endsWith(`/me/push-subscriptions/${SUB_ID}`) && method === 'DELETE') {
        devices = [];
        return mockResponse(undefined, 204);
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    const alertToggle = await screen.findByRole('checkbox', { name: /Cảnh báo khẩn và nhắc lại/ });
    const careToggle = screen.getByRole('checkbox', { name: /Nhắc vận động và bản tin cuối ngày/ });
    await user.click(alertToggle);
    await user.click(careToggle);
    expect(putBodies).toEqual([{ webPush: true }, { webPushCare: true }]);

    await user.click(screen.getByRole('button', { name: 'Đăng ký trình duyệt này' }));
    expect(await screen.findByText('Đã đăng ký trình duyệt này nhận Web Push.')).toBeInTheDocument();
    expect(getLocalPushSubscriptionId(USER.id)).toBe(SUB_ID);
    expect(await screen.findByText('Trình duyệt này')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Xoá thiết bị push\.example\.test/ }));
    await waitFor(() =>
      expect(screen.getByText('Chưa có trình duyệt nào đăng ký nhận Web Push.')).toBeInTheDocument(),
    );
    expect(getLocalPushSubscriptionId(USER.id)).toBeNull();
  });

  it('cleanupPushOnLogout xoá subscription phía server + trình duyệt và xóa khóa cục bộ', async () => {
    const unsubscribe = vi.fn(async () => true);
    const { setSub } = stubBrowserPush({ permission: 'granted', unsubscribe });
    setSub({
      endpoint: 'https://push.example.test/send/logout-1',
      toJSON: () => ({
        endpoint: 'https://push.example.test/send/logout-1',
        expirationTime: null,
        keys: { p256dh: TEST_VAPID_KEY, auth: 'juarI8x__VnHvsOgfeAPHg' },
      }),
      unsubscribe,
    });
    saveLocalPushSubscriptionId(USER.id, SUB_ID);

    const deleted: string[] = [];
    stubFetch((url, init) => {
      if (init?.method === 'DELETE') deleted.push(url);
      return mockResponse(undefined, 204);
    });

    await cleanupPushOnLogout(USER.id);
    expect(deleted).toEqual([`/api/v1/me/push-subscriptions/${SUB_ID}`]);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(getLocalPushSubscriptionId(USER.id)).toBeNull();
  });
});
