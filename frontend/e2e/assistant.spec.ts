import { expect, test, type Page } from '@playwright/test';

// E2E cho Hôm nay và Trợ lý — mock API bằng page.route, không cần API thật.
// `/app` là Hôm nay; `/app/assistant` là Trợ lý; `/app/overview` là Sức khỏe.

const USER = {
  id: '0f1d2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b',
  email: 'ba@example.com',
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

const SUMMARY = {
  subjectId: SUBJECT.id,
  periodStart: '2026-11-07T00:00:00.000Z',
  periodEnd: '2026-11-14T00:00:00.000Z',
  generatedAt: '2026-11-14T10:00:00.000Z',
  status: 'degraded',
  provider: 'template',
  model: null,
  headline: 'Dữ liệu theo dõi 2026-11-07–2026-11-14: 120 mẫu đo, nhịp tim trung bình 75 nhịp/phút.',
  sections: [
    {
      kind: 'measurements',
      title: 'Số đo',
      body: 'Có 120 mẫu đo. Nhịp tim hợp lệ: 118 mẫu, trung bình 75 nhịp/phút.',
      facts: [
        { label: 'Trung bình', value: 75, unit: 'bpm' },
        { label: 'Số lần đo', value: 120, unit: 'mẫu' },
        { label: 'Cảnh báo đang mở', value: 1, unit: 'cảnh báo' },
        { label: 'Pin gần nhất', value: 85, unit: '%' },
      ],
    },
  ],
  disclaimer: 'Thông tin tổng hợp từ dữ liệu thiết bị, không phải chẩn đoán y khoa.',
  sources: [{ type: 'measurements', label: 'Telemetry 7 ngày', at: '2026-11-14T09:00:00.000Z' }],
  dataQuality: {
    coveragePercent: 16.7,
    observedCount: 120,
    expectedCount: 720,
    gaps: { count: 3, reasons: ['no_data'] },
    lastSeenAt: '2026-11-14T09:00:00.000Z',
    synthetic: true,
    limitations: ['Nguồn dữ liệu là mô phỏng, không phải số đo thật của người dùng.'],
  },
  degradedReason: 'Chưa cấu hình AI (AI_BASE_URL trống) nên dùng mẫu tóm tắt xác định từ số liệu đo.',
};

const INCIDENT = {
  id: '2f3d4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b',
  subjectId: SUBJECT.id,
  device: { id: '3f4d5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b', label: 'Vòng tay', serial: 'SN-001' },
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

const STATUS = {
  devices: [
    {
      deviceId: '3f4d5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b',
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
    digest: 'demo-digest',
  },
  asOf: '2026-11-14T09:00:00.000Z',
};

async function mockApi(page: Page) {
  let answerCount = 0;
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === '/api/v1/me') return route.fulfill({ json: { user: USER } });
    if (path === '/api/v1/subjects') return route.fulfill({ json: { items: [SUBJECT] } });
    if (path.endsWith('/assistant/summary')) return route.fulfill({ json: SUMMARY });
    if (path.endsWith('/assistant/conversations')) return route.fulfill({ json: { items: [] } });
    if (path.endsWith('/assistant/ask')) {
      answerCount += 1;
      return route.fulfill({
        json: {
          answer: `Câu trả lời số ${answerCount}.`,
          status: 'degraded',
          provider: 'template',
          model: null,
          disclaimer: SUMMARY.disclaimer,
          sources: SUMMARY.sources,
          dataQuality: SUMMARY.dataQuality,
          degradedReason: SUMMARY.degradedReason,
        },
      });
    }
    if (path.endsWith('/status')) return route.fulfill({ json: STATUS });
    if (path.endsWith('/alerts')) {
      return route.fulfill({ json: { items: [INCIDENT], nextCursor: null } });
    }
    if (path.endsWith('/events')) {
      return route.fulfill({ contentType: 'text/event-stream', body: ': ping\n\n' });
    }
    return route.fulfill({
      status: 404,
      json: { code: 'NOT_FOUND', message: 'Không tìm thấy.', requestId: 'e2e-assistant' },
    });
  });
}

/** Nhịp tim đã gộp ô 5 phút, 00:00–00:25 hôm nay theo giờ Việt Nam. */
function todayPoints() {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  return [0, 5, 10, 15, 20].map((minute, index) => {
    const from = new Date(`${day}T00:00:00+07:00`).getTime() + minute * 60_000;
    return {
      from: new Date(from).toISOString(),
      to: new Date(from + 5 * 60_000).toISOString(),
      avgBpm: 60 + index,
      minBpm: 58 + index,
      maxBpm: 62 + index,
      validSamples: 1,
    };
  });
}

test('/app là Hôm nay: cảnh báo đứng đầu, nhịp tim và trục 24 giờ', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/v1/subjects/*/measurements/series?**', (route) =>
    route.fulfill({
      json: {
        bucketSeconds: 300,
        points: todayPoints(),
        source: 'device',
        coverage: {
          from: '2026-11-14T00:00:00.000Z',
          to: '2026-11-14T01:00:00.000Z',
          expectedIntervalSeconds: 300,
          observedCount: 5,
          expectedCount: 5,
          percent: 100,
        },
        gaps: [],
        excludedUnsyncedCount: 0,
      },
    }),
  );
  await page.goto('/app');

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Hôm nay' })).toBeVisible();

  const status = page.getByRole('region', { name: 'Trạng thái hôm nay' });
  await expect(status).toContainText('Nghi ngã lúc');
  await expect(status).toContainText('Chưa ai nhận. Hãy gọi kiểm tra ngay.');
  await expect(status.getByRole('link', { name: 'Xem cảnh báo' })).toHaveAttribute(
    'href',
    '/app/alerts',
  );

  const heart = page.getByRole('region', { name: 'Nhịp tim' });
  const chart = heart.getByRole('img', { name: 'Nhịp tim từ 00:00 đến 00:20, 5 lần đo hợp lệ.' });
  await expect(chart).toBeVisible();
  // Rê chuột gần mốc 00:00 hiện đúng giá trị của lần đo gần nhất.
  await chart.hover({ position: { x: 1, y: 40 } });
  await expect(heart.getByText('60 nhịp/phút · 00:00')).toBeVisible();

  await expect(heart.getByRole('link', { name: 'Xem 7 ngày' })).toHaveAttribute(
    'href',
    '/app/overview',
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
});

test('Hôm nay → chạm câu hỏi gợi ý thì Trợ lý trả lời luôn; mở bằng đường dẫn thì chỉ điền sẵn', async ({ page }) => {
  await mockApi(page);
  const asked: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/assistant/ask')) asked.push(request.postData() ?? '');
  });
  await page.goto('/app');

  await page.getByRole('link', { name: 'Nhịp tim 7 ngày qua thế nào?' }).click();
  // Câu hỏi rời khỏi địa chỉ, chỉ còn mã cuộc trò chuyện để tải lại trang vẫn đúng chỗ.
  await expect(page).toHaveURL(/\/app\/assistant\?c=[0-9a-f-]{36}$/);
  await expect(page.getByText('Câu trả lời số 1.')).toBeVisible();
  // Địa chỉ đổi sang ?c= không được làm khung dựng lại rồi gửi thêm lần nữa.
  await expect(page.getByRole('button', { name: '+ Cuộc trò chuyện mới' })).toBeVisible();
  expect(asked).toHaveLength(1);

  await page.goto(`/app/assistant?q=${encodeURIComponent('Nhịp tim tuần này thế nào?')}`);
  await expect(page.getByLabel('Nói với trợ lý')).toHaveValue('Nhịp tim tuần này thế nào?');
  await expect(page.getByRole('log')).toHaveCount(0);

  // Ô nhập luôn nằm trong màn, không phải cuộn tìm.
  await expect(page.getByLabel('Nói với trợ lý')).toBeInViewport({ ratio: 1 });
});

test('hỏi hai câu → hai câu trả lời nối tiếp, câu đầu vẫn còn', async ({ page }) => {
  await mockApi(page);
  await page.goto('/app/assistant');

  const composer = page.getByLabel('Nói với trợ lý');
  await composer.fill('Nhịp tim tuần này thế nào?');
  await page.getByRole('button', { name: 'Gửi' }).click();
  await expect(page.getByText('Câu trả lời số 1.')).toBeVisible();

  await composer.fill('Pin thiết bị còn bao nhiêu?');
  await page.getByRole('button', { name: 'Gửi' }).click();
  await expect(page.getByText('Câu trả lời số 2.')).toBeVisible();

  const thread = page.getByRole('log', { name: 'Hội thoại' });
  await expect(thread.getByText('Câu trả lời số 1.')).toBeVisible();
  await expect(thread.getByText('Nhịp tim tuần này thế nào?')).toBeVisible();
  await expect(thread.getByText('Pin thiết bị còn bao nhiêu?')).toBeVisible();
});

test('lịch sử: mở cuộc cũ thấy lại tin nhắn, trên điện thoại mở bằng nút Lịch sử', async ({ page }) => {
  await mockApi(page);
  const id = 'c1c1c1c1-1111-4111-8111-111111111111';
  const summary = { id, title: 'Hôm qua thế nào?', updatedAt: '2026-12-20T02:00:00.000Z' };
  await page.route('**/assistant/conversations', (route) => route.fulfill({ json: { items: [summary] } }));
  await page.route(`**/assistant/conversations/${id}`, (route) =>
    route.fulfill({
      json: {
        ...summary,
        messages: [
          {
            kind: 'answer',
            id: 'e1e1e1e1-1111-4111-8111-111111111111',
            question: 'Hôm qua thế nào?',
            createdAt: '2026-12-20T02:00:00.000Z',
            answer: {
              answer: 'Hôm qua đi được 5.000 bước.',
              status: 'ready',
              provider: 'template',
              model: null,
              disclaimer: 'Thông tin tổng hợp từ dữ liệu thiết bị, không phải chẩn đoán y khoa.',
              sources: [],
            },
          },
        ],
      },
    }),
  );

  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto('/app/assistant');
  await expect(page.getByRole('button', { name: 'Lịch sử', exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Hôm qua thế nào?', exact: true }).click();
  await expect(page.getByText('Hôm qua đi được 5.000 bước.')).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app/assistant');
  await page.getByRole('button', { name: 'Lịch sử', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Lịch sử trò chuyện' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Hôm qua thế nào?', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Hôm qua đi được 5.000 bước.')).toBeVisible();
});

test('có thanh cảnh báo của người khác: ô nhập vẫn nằm trọn trong màn', async ({ page }) => {
  await mockApi(page);
  const other = { ...SUBJECT, id: '9f2d3a4b-5c6d-4e7f-8a9b-0c1d2e3f4a5b', displayName: 'Ông Tư' };
  await page.route('**/api/v1/subjects', (route) => route.fulfill({ json: { items: [SUBJECT, other] } }));
  for (const size of [
    { width: 1400, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await page.goto('/app/assistant');
    await expect(page.locator('.shell__banner--danger')).toContainText('Ông Tư');
    await expect(page.getByLabel('Nói với trợ lý')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const bottom = document.querySelector('.composer')!.getBoundingClientRect().bottom;
          const nav = document.querySelector('.shell__bottomnav')!.getBoundingClientRect();
          const limit = nav.height > 0 ? nav.top : window.innerHeight;
          return bottom <= limit;
        }),
      )
      .toBe(true);
  }
});

test('thanh ngang: đủ sáu mục, tên người và tài khoản trên một hàng, không tràn ở các cỡ máy tính', async ({ page }) => {
  await mockApi(page);
  for (const width of [1024, 1280, 1400, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/app');
    const nav = page.getByRole('navigation', { name: 'Điều hướng ứng dụng' }).first();
    await expect(nav.getByRole('link')).toHaveText([/Hôm nay/, /Cảnh báo/, /Sức khỏe/, /Lịch nhắc/, /Trợ lý/, /Gia đình/]);
    await expect(page.getByRole('group', { name: 'Người được theo dõi' })).toContainText('Bà Năm');
    const bar = page.locator('.shell__sidebar');
    expect(await bar.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
    expect((await bar.boundingBox())!.height).toBeLessThan(90);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test('từ /app/overview quay về Hôm nay bằng nav đầu tiên', async ({ page }) => {
  await mockApi(page);
  await page.goto('/app/overview');

  await expect(page.getByRole('heading', { level: 1, name: 'Sức khỏe' })).toBeVisible();

  const nav = page.getByRole('navigation', { name: 'Điều hướng ứng dụng' }).first();
  const today = nav.getByRole('link', { name: 'Hôm nay' });
  await expect(today).toHaveAttribute('href', '/app');
  await today.click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Hôm nay' })).toBeVisible();
});

test('điện thoại: hướng dẫn dài vẫn đọc từ đầu, câu và nút Gọi 115 nằm trong màn', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page);
  await page.route('**/assistant/ask', (route) =>
    route.fulfill({
      json: {
        answer: 'Người thân vừa bị ngã',
        status: 'ready',
        provider: 'template',
        model: null,
        disclaimer: 'Thông tin tổng hợp từ dữ liệu thiết bị, không phải chẩn đoán y khoa.',
        sources: [],
        guide: {
          id: 'sau-nga',
          title: 'Người thân vừa bị ngã',
          urgent: 'Gọi 115 nếu không đứng dậy được.',
          steps: Array.from({ length: 8 }, (_, i) => `Bước ${i + 1}: một câu hướng dẫn đủ dài để chiếm hai dòng trên điện thoại.`),
          avoid: ['Đừng tự nhấc người bị ngã lên.'],
          sources: [{ publisher: 'NHS', title: 'Falls', url: 'https://www.nhs.uk/conditions/falls/', reviewed: '2025-03-06' }],
        },
      },
    }),
  );
  await page.goto('/app/assistant');
  await page.getByRole('button', { name: 'Cách phòng ngã trong nhà' }).click();
  await expect(page.getByText('Gọi 115 nếu không đứng dậy được.')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('link', { name: 'Gọi 115' })).toBeInViewport({ ratio: 1 });
});
