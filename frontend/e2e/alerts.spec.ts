import { expect, test, type Page } from '@playwright/test';

// E2E cho khu vực cảnh báo — mock API bằng page.route nên KHÔNG cần API thật chạy.
// Dữ liệu mẫu khớp hợp đồng @heart-iot/contracts (uuid v4, ISO-8601).

const USER = {
  id: '0f1d2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b',
  email: 'con@example.com',
  displayName: 'Ngọc',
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
    canViewAi: false,
  },
  sharedFrom: null,
  createdAt: '2026-11-01T00:00:00.000Z',
};

const INCIDENT = {
  id: '2f3d4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b',
  subjectId: SUBJECT.id,
  device: {
    id: '3f4d5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b',
    label: 'Vòng tay',
    serial: 'SN-001',
  },
  type: 'fall',
  state: 'open',
  lastRevision: 1,
  detectedAt: '2026-11-14T08:00:00.000Z',
  lastEventAt: '2026-11-14T08:00:30.000Z',
  createdAt: '2026-11-14T08:00:30.000Z',
  cancelledAt: null,
  resolvedAt: null,
  resolutionReason: null,
  resolutionOutcome: null,
  version: 3,
  late: false,
  acknowledgedBy: null,
};

async function mockApi(page: Page) {
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === '/api/v1/me') {
      return route.fulfill({ json: { user: USER } });
    }
    if (path === '/api/v1/subjects') {
      return route.fulfill({ json: { items: [SUBJECT] } });
    }
    if (path === `/api/v1/subjects/${SUBJECT.id}/alerts`) {
      return route.fulfill({ json: { items: [INCIDENT], nextCursor: null } });
    }
    if (path === `/api/v1/subjects/${SUBJECT.id}/status`) {
      return route.fulfill({
        json: {
          devices: [
            {
              deviceId: INCIDENT.device.id,
              subjectId: SUBJECT.id,
              serial: 'SN-001',
              label: 'Vòng tay',
              online: true,
              lastSeenAt: '2026-11-14T09:00:00.000Z',
              freshness: 'live',
              lastHeartRateBpm: 72,
              lastHeartRateQuality: 'valid',
              lastMeasuredAt: '2026-11-14T08:59:45.000Z',
              batteryPercent: 85,
              firmwareVersion: '0.9.0',
              clockStatus: 'synced',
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
            digest: 'e2e-digest',
          },
          asOf: '2026-11-14T09:00:00.000Z',
        },
      });
    }
    if (path.includes('/daily-summary')) {
      return route.fulfill({
        json: {
          date: '2026-11-14',
          timezone: 'Asia/Ho_Chi_Minh',
          heartRate: { avg: 72.5, min: 64, max: 96, validSamples: 40, invalidSamples: 2 },
          steps: { total: 3210, completeness: 'partial', notes: [] },
          coverage: {
            from: '2026-11-13T17:00:00.000Z',
            to: '2026-11-14T17:00:00.000Z',
            expectedIntervalSeconds: 15,
            observedCount: 40,
            expectedCount: 5760,
            percent: 1,
          },
          gaps: [],
          incidents: { total: 1, resolved: 0 },
          lastSeenAt: '2026-11-14T09:00:00.000Z',
          batteryPercent: 85,
          source: 'synthetic',
        },
      });
    }
    if (path.endsWith('/events')) {
      // SSE: trả stream "rỗng" — browser tự mở lại theo backoff, không ảnh hưởng test.
      return route.fulfill({
        contentType: 'text/event-stream',
        body: ': ping\n\n',
      });
    }
    if (path === `/api/v1/alerts/${INCIDENT.id}`) {
      return route.fulfill({
        json: {
          ...INCIDENT,
          events: [
            {
              eventRevision: 1,
              eventType: 'fall.confirmed',
              measuredAt: '2026-11-14T08:00:00.000Z',
              receivedAt: '2026-11-14T08:00:02.000Z',
              applied: true,
              conflictReason: null,
            },
          ],
          actions: [],
          recipients: [],
        },
      });
    }
    return route.fulfill({
      status: 404,
      json: { code: 'NOT_FOUND', message: 'Không tìm thấy.', requestId: 'e2e-1' },
    });
  });
}

test('danh sách cảnh báo hiển thị cảnh báo đang mở và đi tới chi tiết', async ({ page }) => {
  await mockApi(page);
  await page.goto('/app/alerts');

  await expect(page.getByRole('heading', { level: 1, name: 'Cảnh báo' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nghi ngã' })).toBeVisible();
  await expect(page.getByText('Chưa ai nhận', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Nghi ngã' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Nghi ngã/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Diễn biến' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tôi đang hỗ trợ' })).toBeVisible();
});

test('Sức khỏe là một trang: ô số, biểu đồ và phiếu đi khám; đường dẫn lịch sử cũ vẫn mở đúng', async ({ page }) => {
  await mockApi(page);
  await page.goto('/app/history?days=7');

  await expect(page).toHaveURL(/\/app\/overview\?days=7$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Sức khỏe' })).toBeVisible();
  await expect(page.getByRole('button', { name: '7 ngày' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: 'Phiếu đi khám' })).toHaveAttribute('href', /\/app\/history\/report\?/);

  // Nav đầu tiên của khung là Hôm nay và trỏ về /app.
  await expect(
    page
      .getByRole('navigation', { name: 'Điều hướng ứng dụng' })
      .first()
      .getByRole('link', { name: 'Hôm nay' }),
  ).toHaveAttribute('href', '/app');
});

test('chạm đúp “Đã làm” chỉ đánh dấu một việc và không tự hoàn tác', async ({ page }) => {
  await mockApi(page);
  const done = new Set<string>();
  let writes = 0;
  const reminder = (index: number, time: string) => ({
    id: `a${index}a1a1a1-1111-4111-8111-111111111111`,
    subjectId: SUBJECT.id,
    kind: 'medication',
    title: `Việc ${index}`,
    note: null,
    times: [time],
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    startsOn: '2026-11-01',
    endsOn: null,
    active: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  });
  await page.route(`**/api/v1/subjects/${SUBJECT.id}/reminders/**`, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/reminders/today')) {
      return route.fulfill({
        json: {
          date: '2026-11-14',
          timezone: SUBJECT.timezone,
          items: ['08:00', '09:00', '10:00'].map((time, index) => ({
            reminder: reminder(index + 1, time),
            time,
            status: done.has(time) ? 'done' : 'pending',
            completion: done.has(time)
              ? { status: 'done', completedAt: '2026-11-14T09:00:00.000Z', completedBy: null }
              : null,
          })),
        },
      });
    }
    writes += 1;
    if (route.request().method() === 'DELETE') {
      done.delete(url.searchParams.get('time') ?? '');
      return route.fulfill({ status: 204 });
    }
    const body = route.request().postDataJSON() as { date: string; time: string; status: string };
    done.add(body.time);
    return route.fulfill({
      json: {
        reminderId: url.pathname.split('/').at(-2),
        ...body,
        completedAt: '2026-11-14T09:00:00.000Z',
        completedBy: null,
      },
    });
  });

  await page.goto('/app');
  const card = page.getByRole('region', { name: 'Việc hôm nay' });
  const button = card.getByRole('button', { name: 'Đã làm Việc 1 lúc 08:00' });
  // Biểu đồ báo lỗi xong thì bố cục mới đứng yên; đo sớm hơn là chạm trượt.
  await expect(page.getByText('Chưa tải được biểu đồ ngày.')).toBeVisible();
  await button.scrollIntoViewIfNeeded();
  const box = (await button.boundingBox())!;
  // Một thao tác chạm đúp liền mạch: máy chậm cũng không kéo giãn khoảng cách giữa hai lần chạm.
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 120 });

  await expect(card.getByText('1/3 đã làm')).toBeVisible();
  const undo = card.getByRole('button', { name: 'Hoàn tác Việc 1 lúc 08:00' });
  await expect(undo).toBeVisible();
  expect(writes).toBe(1);

  await undo.click();
  await expect(card.getByText('0/3 đã làm')).toBeVisible();
  expect(writes).toBe(2);
});

for (const phone of [
  { name: 'máy nhỏ', width: 375, height: 553, large: false },
  { name: 'máy vừa bật chữ lớn', width: 390, height: 664, large: true },
  { name: 'máy rất nhỏ bật chữ lớn', width: 320, height: 568, large: true },
]) {
test(`${phone.name}: nút Gọi nằm trong màn đầu, không bị thanh dưới che`, async ({ page }) => {
  await page.setViewportSize({ width: phone.width, height: phone.height });
  await mockApi(page);
  // Chữ lớn: đo lúc bình thường, không có dải "Mất kết nối" do luồng sự kiện giả bị đóng.
  await page.addInitScript((large) => {
    if (!large) return;
    localStorage.setItem('an:text-size', 'large');
    Reflect.deleteProperty(window, 'EventSource');
  }, phone.large);
  await page.route(`**/api/v1/subjects/${SUBJECT.id}/emergency-contacts`, (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: '6f7d8a9b-0c1d-4e2f-8a3b-4c5d6e7f8a9b',
            subjectId: SUBJECT.id,
            name: 'Anh Hai',
            relationship: 'Con trai',
            phone: '0900000000',
            isPrimary: true,
            createdAt: '2026-11-14T08:00:00.000Z',
            updatedAt: '2026-11-14T08:00:00.000Z',
          },
        ],
      },
    }),
  );
  for (const path of ['/app', '/app/alerts', `/app/alerts/${INCIDENT.id}`]) {
    await page.goto(path);
    const call = page.getByRole('main').getByRole('link', { name: 'Gọi Anh Hai' }).first();
    await expect(call).toHaveAttribute('href', 'tel:0900000000');
    const nav = (await page.locator('.shell__bottomnav').boundingBox())!;
    const box = (await call.boundingBox())!;
    expect(box.y + box.height, path).toBeLessThanOrEqual(nav.y);
    const iconTops = await page
      .locator('.shell__bottomnav .shell__nav-icon')
      .evaluateAll((icons) => icons.map((icon) => Math.round(icon.getBoundingClientRect().top)));
    expect(new Set(iconTops).size, `${path}: biểu tượng thanh dưới thẳng hàng`).toBe(1);
  }
});
}
