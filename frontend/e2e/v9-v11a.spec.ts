import { expect, test, type Page } from '@playwright/test';

const USER = {
  id: '0f1d2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b',
  email: 'ba-an@demo.heart-iot.local',
  displayName: 'Bà An',
  role: 'user',
  status: 'active',
  createdAt: '2026-11-14T09:00:00.000Z',
};

const SUBJECT = {
  id: '1f2d3a4b-5c6d-4e7f-8a9b-0c1d2e3f4a5b',
  ownerUserId: USER.id,
  displayName: 'Bà Năm',
  timezone: 'Asia/Ho_Chi_Minh',
  role: 'owner',
  permissions: {
    historyDays: 30,
    canReceiveAlerts: true,
    canAcknowledge: true,
    canResolve: true,
    canViewAi: true,
    canViewMeasurements: true,
  },
  sharedFrom: null,
  createdAt: '2026-11-01T00:00:00.000Z',
};

const INCIDENT_ID = '2f3d4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b';
const DEVICE_ID = '3f4d5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b';
const DRAFT_ID = 'd1111111-1111-4111-8111-111111111111';

const INCIDENT_DETAIL = {
  id: INCIDENT_ID,
  subjectId: SUBJECT.id,
  device: { id: DEVICE_ID, label: 'Vòng tay', serial: 'SN-001' },
  type: 'fall',
  state: 'open',
  lastRevision: 1,
  detectedAt: '2026-11-30T02:00:00.000Z',
  lastEventAt: '2026-11-30T02:00:20.000Z',
  createdAt: '2026-11-30T02:00:20.000Z',
  cancelledAt: null,
  resolvedAt: null,
  resolutionReason: null,
  resolutionOutcome: null,
  version: 2,
  late: false,
  acknowledgedBy: null,
  events: [
    {
      eventRevision: 1,
      eventType: 'fall.confirmed',
      measuredAt: '2026-11-30T02:00:00.000Z',
      receivedAt: '2026-11-30T02:00:20.000Z',
      applied: true,
      conflictReason: null,
    },
  ],
  actions: [],
  recipients: [
    {
      userId: USER.id,
      displayName: USER.displayName,
      permissions: SUBJECT.permissions,
      deliveries: [
        {
          id: '9a9a9a9a-1111-4111-8111-111111111111',
          kind: 'alert',
          channel: 'in_app',
          status: 'sent',
          attempts: 1,
          createdAt: '2026-11-30T02:00:20.000Z',
          nextAttemptAt: '2026-11-30T02:00:20.000Z',
          sentAt: '2026-11-30T02:00:21.000Z',
          readAt: '2026-11-30T02:01:00.000Z',
          supersededAt: null,
        },
        {
          id: '9b9b9b9b-2222-4222-8222-222222222222',
          kind: 'escalation',
          channel: 'web_push',
          status: 'failed',
          attempts: 5,
          createdAt: '2026-11-30T02:10:20.000Z',
          nextAttemptAt: '2026-11-30T02:10:20.000Z',
          sentAt: null,
          readAt: null,
          supersededAt: null,
        },
      ],
    },
  ],
};

async function setupMockApi(page: Page) {
  let alertPolicy = {
    subjectId: SUBJECT.id,
    version: 0,
    source: 'default',
    updatedAt: null as string | null,
    config: {
      enabled: false,
      steps: [{ afterMinutes: 10 }, { afterMinutes: 20 }, { afterMinutes: 30 }],
    },
  };
  let drafts: unknown[] = [];

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();

    if (path === '/api/v1/me') return route.fulfill({ json: { user: USER } });
    if (path === '/api/v1/me/sessions') {
      return route.fulfill({
        json: {
          items: [
            {
              id: '1f4d2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b',
              createdAt: '2026-11-30T01:00:00.000Z',
              expiresAt: '2026-12-07T01:00:00.000Z',
              current: true,
            },
          ],
        },
      });
    }
    if (path === '/api/v1/me/notification-preferences') {
      return route.fulfill({
        json: {
          inApp: true,
          webPush: false,
          webPushCare: false,
          webPushAvailable: false,
          webPushPublicKey: null,
        },
      });
    }
    if (path === '/api/v1/me/push-subscriptions') {
      return route.fulfill({ json: { available: false, items: [] } });
    }
    if (path === '/api/v1/subjects') return route.fulfill({ json: { items: [SUBJECT] } });
    if (path.endsWith('/status')) {
      return route.fulfill({
        json: {
          devices: [
            {
              deviceId: DEVICE_ID,
              subjectId: SUBJECT.id,
              serial: 'SN-001',
              label: 'Vòng tay',
              online: true,
              lastSeenAt: '2026-11-30T02:30:00.000Z',
              freshness: 'live',
              lastHeartRateBpm: 72,
              lastHeartRateQuality: 'valid',
              lastMeasuredAt: '2026-11-30T02:29:45.000Z',
              batteryPercent: 85,
              firmwareVersion: '0.9.0',
              clockStatus: 'synced',
              healthDataVisible: true,
            },
          ],
          policy: {
            key: 'device_runtime',
            version: 1,
            source: 'default',
            value: {
              heartbeatIntervalSeconds: 15,
              offlineAfterSeconds: 45,
              dataFreshAfterSeconds: 30,
              lateEventMinutes: 5,
              maxTelemetryPerMinute: 240,
            },
            digest: 'demo',
          },
          asOf: '2026-11-30T02:30:00.000Z',
        },
      });
    }
    if (path.endsWith('/events')) {
      return route.fulfill({ contentType: 'text/event-stream', body: ': ping\n\n' });
    }
    if (path.endsWith('/reminders')) return route.fulfill({ json: { items: [] } });
    if (path.endsWith('/reminders/today')) {
      return route.fulfill({ json: { date: '2026-11-30', timezone: SUBJECT.timezone, items: [] } });
    }
    if (path.endsWith('/care/adherence')) {
      return route.fulfill({
        json: {
          subjectId: SUBJECT.id,
          timezone: SUBJECT.timezone,
          from: '2026-11-24',
          to: '2026-11-30',
          days: 7,
          totals: {
            scheduled: 0,
            done: 0,
            skipped: 0,
            pending: 0,
            recordedPercent: null,
            completionPercent: null,
          },
          series: Array.from({ length: 7 }, (_, i) => ({
            date: `2026-11-${String(24 + i).padStart(2, '0')}`,
            scheduled: 0,
            done: 0,
            skipped: 0,
            pending: 0,
          })),
          reminders: [],
        },
      });
    }
    if (path.includes('/care-rules/')) {
      const kind = path.includes('/inactivity') ? 'inactivity' : 'care_digest';
      if (path.endsWith('/previews') && method === 'POST') {
        const draftBody = req.postDataJSON() as { enabled?: boolean; time?: string } | null;
        const time = draftBody?.time ?? '20:00';
        return route.fulfill({
          json: {
            kind,
            generatedAt: '2026-11-30T02:30:00.000Z',
            days: Array.from({ length: 7 }, (_, i) => ({
              date: `2026-11-${String(24 + i).padStart(2, '0')}`,
              time,
              applies: Boolean(draftBody?.enabled),
              note: draftBody?.enabled ? 'Sẽ kiểm tra theo cấu hình nháp.' : 'Đang tắt.',
            })),
            disclaimer:
              'Đây chỉ là lịch kiểm tra theo cài đặt của bạn; không phải dự đoán sức khỏe hay cảnh báo khẩn.',
          },
        });
      }
      return route.fulfill({
        json:
          kind === 'inactivity'
            ? {
                kind: 'inactivity',
                subjectId: SUBJECT.id,
                version: 0,
                source: 'default',
                updatedAt: null,
                config: {
                  enabled: false,
                  weekdays: [1, 2, 3, 4, 5, 6, 7],
                  windowStart: '09:00',
                  windowEnd: '18:00',
                  minSteps: 50,
                  graceMinutes: 30,
                },
              }
            : {
                kind: 'care_digest',
                subjectId: SUBJECT.id,
                version: 0,
                source: 'default',
                updatedAt: null,
                config: { enabled: false, time: '20:00' },
              },
      });
    }
    if (path.endsWith('/alert-policy/previews') && method === 'POST') {
      const body = req.postDataJSON() as { enabled: boolean; steps: Array<{ afterMinutes: number }> };
      return route.fulfill({
        json: {
          generatedAt: '2026-11-30T02:30:00.000Z',
          enabled: body.enabled,
          steps: body.steps.map((step, i) => ({
            level: i + 1,
            afterMinutes: step.afterMinutes,
            channel: 'in_app',
            note: `Nếu cảnh báo vẫn mở sau ${step.afterMinutes} phút, gửi nhắc lại lần ${i + 1} trong ứng dụng.`,
          })),
          recipients: [{ userId: USER.id, displayName: USER.displayName }],
          recipientCount: 1,
          warnings: [],
          disclaimer:
            'Chỉ gửi trong ứng dụng; không tự gọi cấp cứu, không gửi SMS và không thay thế cấp cứu.',
        },
      });
    }
    if (path.endsWith('/alert-policy') && method === 'GET') {
      return route.fulfill({ json: alertPolicy });
    }
    if (path.endsWith('/alert-policy') && method === 'PUT') {
      const body = req.postDataJSON() as typeof alertPolicy.config;
      alertPolicy = {
        ...alertPolicy,
        version: alertPolicy.version + 1,
        source: 'database',
        updatedAt: '2026-11-30T02:35:00.000Z',
        config: body,
      };
      return route.fulfill({ json: alertPolicy });
    }
    if (path.endsWith(`/alerts/${INCIDENT_ID}`)) {
      return route.fulfill({ json: INCIDENT_DETAIL });
    }
    if (path.endsWith('/alerts')) {
      return route.fulfill({ json: { items: [], nextCursor: null } });
    }
    if (path.endsWith('/emergency-contacts')) {
      return route.fulfill({ json: { items: [] } });
    }
    if (path === '/api/v1/notifications') {
      return route.fulfill({
        json: {
          items: [
            {
              id: '7f7d8a9b-0c1d-4e2f-9a3b-4c5d6e7f8a9b',
              incidentId: INCIDENT_ID,
              subjectId: SUBJECT.id,
              subjectName: SUBJECT.displayName,
              incidentType: 'fall',
              state: 'open',
              revision: 1,
              kind: 'escalation',
              title: null,
              body: 'Cảnh báo vẫn mở sau 10 phút.',
              sentAt: '2026-11-30T02:10:00.000Z',
              readAt: null,
              createdAt: '2026-11-30T02:10:00.000Z',
            },
            {
              id: '8f7d8a9b-0c1d-4e2f-9a3b-4c5d6e7f8a9b',
              incidentId: null,
              subjectId: SUBJECT.id,
              subjectName: SUBJECT.displayName,
              incidentType: null,
              state: null,
              revision: null,
              kind: 'care_digest',
              title: 'Bản tin chăm sóc cuối ngày',
              body: 'Đã thực hiện 2/2 lịch nhắc.',
              sentAt: '2026-11-30T02:15:00.000Z',
              readAt: null,
              createdAt: '2026-11-30T02:15:00.000Z',
            },
          ],
          unreadCount: 2,
        },
      });
    }
    if (path.endsWith('/assistant/drafts') && method === 'GET') {
      return route.fulfill({ json: drafts });
    }
    if (path.endsWith('/assistant/drafts/from-text') && method === 'POST') {
      const created = {
        id: DRAFT_ID,
        subjectId: SUBJECT.id,
        capability: 'care_reminder.create',
        status: 'draft',
        preview: {
          kind: 'medication',
          title: 'Uống thuốc sáng',
          note: null,
          times: ['08:00'],
          weekdays: [1, 2, 3, 4, 5, 6, 7],
          startsOn: '2026-11-30',
          endsOn: null,
          active: true,
        },
        previewDigest: 'a'.repeat(64),
        expiresAt: '2026-11-30T04:15:00.000Z',
        createdAt: '2026-11-30T04:00:00.000Z',
        confirmedAt: null,
        result: null,
      };
      drafts = [created];
      return route.fulfill({ status: 201, json: created });
    }
    if (path.endsWith(`/assistant/drafts/${DRAFT_ID}/confirm`) && method === 'POST') {
      const confirmed = {
        ...(drafts[0] as Record<string, unknown>),
        status: 'confirmed',
        confirmedAt: '2026-11-30T04:02:00.000Z',
        result: { type: 'care_reminder', id: 'a1a1a1a1-1111-4111-8111-111111111111' },
      };
      drafts = [];
      return route.fulfill({ json: confirmed });
    }
    if (path.endsWith('/assistant/capabilities')) {
      return route.fulfill({
        json: {
          subjectId: SUBJECT.id,
          can: [
            {
              id: 'care_reminder.create',
              label: 'Tạo nháp lịch nhắc chăm sóc',
              description: 'Soạn lịch nhắc để xem trước trước khi lưu.',
              requiresConfirmation: true,
              available: true,
              unavailableReason: null,
            },
          ],
          cannot: [
            {
              id: 'alert.acknowledge',
              label: 'Tự xác nhận cảnh báo',
              reason: 'Trợ lý không thay người trực cảnh báo.',
            },
          ],
        },
      });
    }

    return route.fulfill({
      status: 404,
      json: { code: 'NOT_FOUND', message: 'Không tìm thấy.', requestId: 'e2e-v9-v11a' },
    });
  });
}

test('V9.2 + V10a: preview trước khi lưu cho quy tắc chăm sóc, leo thang cảnh báo, deliveries và hộp thông báo', async ({
  page,
}) => {
  await setupMockApi(page);

  // V9.2: xem trước cấu hình bản tin đang chỉnh chưa lưu
  await page.goto('/app/care');
  const digestToggle = page.getByRole('checkbox', { name: 'Bật bản tin cuối ngày' });
  await expect(digestToggle).toBeVisible();
  await digestToggle.click();
  await page.locator('article', { hasText: 'Bản tin cuối ngày' }).getByRole('button', { name: 'Xem trước 7 ngày' }).click();
  await expect(page.getByText('Bản xem trước chưa lưu')).toBeVisible();

  // V10a: tab Nhắc lại cảnh báo bắt buộc preview trước khi bật/lưu
  await page.goto('/app/alerts?view=policy');
  await expect(page.getByRole('heading', { level: 2, name: /Nhắc lại cảnh báo của Bà Năm/ })).toBeVisible();
  await page.getByRole('checkbox', { name: /Bật nhắc lại/ }).click();
  const savePolicy = page.getByRole('button', { name: 'Lưu chính sách' });
  await expect(savePolicy).toBeDisabled();
  await page.getByRole('button', { name: 'Xem trước chính sách' }).click();
  await expect(page.getByRole('region', { name: 'Xem trước chính sách nhắc lại' })).toBeVisible();
  await expect(savePolicy).toBeEnabled();
  await savePolicy.click();
  await expect(page.getByText(/Đã lưu chính sách nhắc lại \(phiên bản 1\)/)).toBeVisible();

  // V10a: deliveries trong chi tiết cảnh báo
  await page.goto(`/app/alerts/${INCIDENT_ID}`);
  await expect(page.getByText('Xem chi tiết 2 lần gửi')).toBeVisible();
  await page.getByText('Xem chi tiết 2 lần gửi').click();
  await expect(page.getByText('Nhắc lại cảnh báo')).toBeVisible();
  await expect(page.getByText(/Gửi lỗi \(5 lần\)/)).toBeVisible();

  // V10a + V9.2: hộp thông báo hiển thị escalation & link chăm sóc
  await page.goto('/app/alerts?view=notifications');
  await expect(page.getByText('Nhắc lại: Nghi ngã — Bà Năm')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mở nhắc chăm sóc của Bà Năm' })).toHaveAttribute(
    'href',
    `/app/care?subjectId=${SUBJECT.id}`,
  );
});

test('V10b + V11a: cài đặt Web Push, /sw.js khả dụng, và trợ lý tạo nháp → xác nhận lưu', async ({
  page,
  request,
}) => {
  await setupMockApi(page);

  // V10b: Service Worker tĩnh /sw.js phục vụ 200 OK
  const swResponse = await request.get('/sw.js');
  expect(swResponse.status()).toBe(200);
  expect(await swResponse.text()).toContain("addEventListener('push'");

  // V10b: thẻ Thông báo trình duyệt trong /app/settings
  await page.goto('/app/settings#notifications');
  await expect(page.getByRole('heading', { name: 'Thông báo trình duyệt' })).toBeVisible();
  await expect(page.getByText('Web Push chưa được bật trên máy chủ')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Cảnh báo khẩn và nhắc lại/ })).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: /Nhắc vận động và bản tin cuối ngày/ })).toBeDisabled();

  // V11a: tạo nháp lịch nhắc từ ô hỏi → xem trước → xác nhận lưu + xem ranh giới can/cannot
  await page.goto('/app');
  await page.getByLabel(/^Câu hỏi/).fill('Nhắc tôi uống thuốc sáng lúc 8h hằng ngày');
  await page.getByRole('button', { name: 'Tạo nháp lịch nhắc từ câu này' }).click();
  await expect(page.getByText('Nháp đang chờ xác nhận (1)')).toBeVisible();
  await expect(page.getByText('Uống thuốc sáng')).toBeVisible();
  await page.getByRole('button', { name: 'Xác nhận lưu' }).click();
  await expect(page.getByText('Đã lưu lịch nhắc chăm sóc')).toBeVisible();

  await page.getByText('Trợ lý có thể và không thể làm gì').click();
  await expect(page.getByText(/Tự xác nhận cảnh báo/)).toBeVisible();
});
