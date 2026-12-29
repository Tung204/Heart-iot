import { afterEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TodayPage } from './TodayPage';
import { setActiveSubjectId } from '../subjects/selection';
import { formatDateTime, formatMoment, formatTime, todayInTimeZone } from '../../lib/format';
import {
  errorEnvelope,
  INCIDENT,
  mockResponse,
  REMINDER,
  REMINDER_DAY,
  renderPage,
  SESSION,
  SUBJECT,
  SUBJECT_STATUS,
  type FetchHandler,
} from '../../test/utils';

const OWNER_SUBJECT = {
  id: '1f2d3a4b-5c6d-4e7f-8a9b-0c1d2e3f4a5b',
  ownerUserId: '0f1d2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b',
  displayName: 'Bà Năm',
  timezone: 'Asia/Ho_Chi_Minh',
  role: 'owner',
  permissions: {
    historyDays: 30,
    canReceiveAlerts: true,
    canAcknowledge: true,
    canResolve: true,
    canViewAi: true,
  },
  sharedFrom: null,
  createdAt: '2026-11-01T00:00:00.000Z',
};

const LAST_SEEN_TEXT = formatDateTime(SUBJECT_STATUS.devices[0]!.lastSeenAt);
const NO_ALERTS = { items: [], nextCursor: null };

const CONTACT = {
  id: '4f5d6a7b-8c9d-4e0f-8a1b-2c3d4e5f6a7b',
  subjectId: OWNER_SUBJECT.id,
  name: 'Trần Thị An',
  relationship: 'Con gái',
  phone: '0900000000',
  isPrimary: true,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

type Calls = { alerts: string[]; status: string[]; measurements: string[]; assistant: string[] };

function emptyCalls(): Calls {
  return { alerts: [], status: [], measurements: [], assistant: [] };
}

const TODAY = todayInTimeZone('Asia/Ho_Chi_Minh');

/** Một ô 5 phút của biểu đồ đã gộp ở máy chủ. */
function point(clock: string, bpm: number) {
  const from = new Date(`${TODAY}T${clock}:00+07:00`);
  return {
    from: from.toISOString(),
    to: new Date(from.getTime() + 5 * 60_000).toISOString(),
    avgBpm: bpm,
    minBpm: bpm - 2,
    maxBpm: bpm + 2,
    validSamples: 20,
  };
}

const COVERAGE = {
  from: `${TODAY}T00:00:00.000Z`,
  to: `${TODAY}T01:00:00.000Z`,
  expectedIntervalSeconds: 300,
  observedCount: 4,
  expectedCount: 4,
  percent: 100,
};

const MEASUREMENTS = {
  bucketSeconds: 300,
  points: [point('00:05', 60), point('00:10', 62), point('02:00', 71)],
  source: 'device',
  coverage: COVERAGE,
  gaps: [],
  excludedUnsyncedCount: 0,
};

const SUMMARY = {
  date: TODAY,
  timezone: 'Asia/Ho_Chi_Minh',
  heartRate: { avg: 64.3, min: 60, max: 71, validSamples: 3, invalidSamples: 1 },
  steps: { total: 1234, completeness: 'complete', notes: [] },
  coverage: COVERAGE,
  gaps: [],
  incidents: { total: 0, resolved: 0 },
  lastSeenAt: null,
  batteryPercent: 80,
  source: 'synthetic',
};

/** API tối thiểu cho Hôm nay. Mặc định: có thiết bị và số đo, không cảnh báo mở. */
function todayHandler(options: {
  subjects?: unknown[];
  status?: () => Response;
  alerts?: () => Response;
  contacts?: () => Response;
  measurements?: (url: string) => Response;
  summary?: (url: string) => Response;
  calls?: Calls;
} = {}): FetchHandler {
  const { calls } = options;
  return (url) => {
    const u = String(url);
    if (u.endsWith('/subjects')) return mockResponse({ items: options.subjects ?? [OWNER_SUBJECT] });
    if (u.endsWith('/status')) {
      calls?.status.push(u);
      return (options.status ?? (() => mockResponse(SUBJECT_STATUS)))();
    }
    if (u.includes('/alerts')) {
      calls?.alerts.push(u);
      return (options.alerts ?? (() => mockResponse(NO_ALERTS)))();
    }
    if (u.includes('/emergency-contacts')) return (options.contacts ?? (() => mockResponse({ items: [] })))();
    if (u.includes('/measurements') || u.includes('/daily-summary')) calls?.measurements.push(u);
    if (u.includes('/measurements')) return (options.measurements ?? (() => mockResponse(MEASUREMENTS)))(u);
    if (u.includes('/daily-summary')) return (options.summary ?? (() => mockResponse(SUMMARY)))(u);
    if (u.includes('/assistant/')) calls?.assistant.push(u);
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
}

function statusWithoutData() {
  return {
    ...SUBJECT_STATUS,
    devices: SUBJECT_STATUS.devices.map((device) => ({
      ...device,
      lastSeenAt: null,
      freshness: 'never' as const,
    })),
  };
}

describe('Hôm nay (/app) — tình trạng', () => {
  afterEach(() => {
    setActiveSubjectId(null);
  });

  it('có cảnh báo mở → nêu loại + giờ phát hiện và giữ link Xem cảnh báo', async () => {
    renderPage(
      <TodayPage />,
      todayHandler({ alerts: () => mockResponse({ items: [INCIDENT], nextCursor: null }) }),
    );

    expect(
      await screen.findByText(
        `Nghi ngã lúc ${formatMoment(INCIDENT.detectedAt, 'Asia/Ho_Chi_Minh')}`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem cảnh báo' })).toHaveAttribute(
      'href',
      '/app/alerts',
    );
    expect(screen.queryByText(/Dữ liệu cập nhật/)).not.toBeInTheDocument();
    // Không có liên hệ khẩn cấp thì không bịa nút Gọi.
    expect(screen.queryByRole('link', { name: /^Gọi/ })).not.toBeInTheDocument();
  });

  it('đã có người nhận hỗ trợ → nói rõ là ai, không báo động như chưa ai xử lý', async () => {
    renderPage(
      <TodayPage />,
      todayHandler({
        alerts: () =>
          mockResponse({
            items: [
              {
                ...INCIDENT,
                state: 'acknowledged',
                acknowledgedBy: { userId: OWNER_SUBJECT.id, displayName: 'Trần Thị An' },
              },
            ],
            nextCursor: null,
          }),
      }),
    );
    expect(
      await screen.findByText(`Nghi ngã lúc ${formatMoment(INCIDENT.detectedAt, 'Asia/Ho_Chi_Minh')}`),
    ).toBeInTheDocument();
    expect(screen.getByText('Trần Thị An đang hỗ trợ.')).toBeInTheDocument();
    const signal = screen.getByRole('region', { name: 'Trạng thái hôm nay' });
    expect(signal).toHaveClass('today-signal--helping');
    expect(signal).not.toHaveTextContent('Hãy gọi kiểm tra');
  });

  it('nghi ngã rồi mất liên lạc → đứng trước ca đã có người nhận, nói rõ phải gọi kiểm tra', async () => {
    const silent = {
      ...INCIDENT,
      id: '2f3d4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a99',
      state: 'unconfirmed',
      detectedAt: '2026-11-14T06:00:00.000Z',
    };
    renderPage(
      <TodayPage />,
      todayHandler({
        alerts: () =>
          mockResponse({
            items: [
              {
                ...INCIDENT,
                state: 'acknowledged',
                acknowledgedBy: { userId: OWNER_SUBJECT.id, displayName: 'Trần Thị An' },
              },
              silent,
            ],
            nextCursor: null,
          }),
      }),
    );
    expect(await screen.findByText(`Nghi ngã lúc ${formatMoment(silent.detectedAt, 'Asia/Ho_Chi_Minh')}`)).toBeInTheDocument();
    const signal = screen.getByRole('region', { name: 'Trạng thái hôm nay' });
    expect(signal).toHaveClass('today-signal--alert');
    expect(signal).toHaveTextContent('mất liên lạc');
    expect(signal).toHaveTextContent('Hãy gọi kiểm tra ngay.');
    expect(signal).toHaveTextContent('Còn 1 cảnh báo khác đang mở.');
  });

  it('có cảnh báo mở + liên hệ khẩn cấp → nút Gọi dùng đúng số đã lưu', async () => {
    renderPage(
      <TodayPage />,
      todayHandler({
        alerts: () => mockResponse({ items: [INCIDENT], nextCursor: null }),
        contacts: () => mockResponse({ items: [CONTACT] }),
      }),
    );

    const call = await screen.findByRole('link', { name: 'Gọi Trần Thị An' });
    expect(call).toHaveAttribute('href', 'tel:0900000000');
    expect(screen.getByRole('link', { name: 'Xem cảnh báo' })).toBeInTheDocument();
  });

  it('thiết bị ngoại tuyến → cảnh báo độ tươi, không nói "Không có cảnh báo mở"', async () => {
    const asOf = '2026-11-15T12:15:00.000Z';
    const lastSeenAt = '2026-11-15T08:12:00.000Z';
    renderPage(
      <TodayPage />,
      todayHandler({
        status: () =>
          mockResponse({
            ...SUBJECT_STATUS,
            asOf,
            devices: [
              {
                ...SUBJECT_STATUS.devices[0],
                online: false,
                freshness: 'offline',
                lastSeenAt,
              },
            ],
          }),
      }),
    );

    expect(
      await screen.findByText(`Vòng đeo mất kết nối từ ${formatMoment(lastSeenAt, 'Asia/Ho_Chi_Minh')}.`),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Không có cảnh báo/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kiểm tra vòng đeo' })).toHaveAttribute(
      'href',
      '/app/devices',
    );
  });

  it('freshness=stale (thiết bị vẫn online) → "Chưa có số đo mới" với lastMeasuredAt, không gọi ngoại tuyến', async () => {
    const asOf = '2026-11-15T12:15:00.000Z';
    const lastSeenAt = '2026-11-15T12:14:30.000Z';
    const lastMeasuredAt = '2026-11-15T11:20:00.000Z';
    renderPage(
      <TodayPage />,
      todayHandler({
        status: () =>
          mockResponse({
            ...SUBJECT_STATUS,
            asOf,
            devices: [
              {
                ...SUBJECT_STATUS.devices[0],
                online: true,
                freshness: 'stale',
                lastSeenAt,
                lastMeasuredAt,
              },
            ],
          }),
      }),
    );

    expect(
      await screen.findByText(
        `Chưa có số đo mới từ ${formatMoment(lastMeasuredAt, 'Asia/Ho_Chi_Minh')}.`,
      ),
    ).toBeInTheDocument();
    // Heartbeat 12:14 không được dùng làm mốc "dữ liệu cuối" và không được
    // gọi thiết bị đang online là ngoại tuyến.
    expect(screen.queryByText(/mất kết nối/)).not.toBeInTheDocument();
    expect(screen.queryByText(formatTime(lastSeenAt))).not.toBeInTheDocument();
  });

  it('nhiều thiết bị: cảnh báo ngoại tuyến dùng mốc của chính thiết bị offline, không lấy mốc thiết bị online', async () => {
    const asOf = '2026-11-15T12:15:00.000Z';
    const offlineSeen = '2026-11-15T10:00:00.000Z';
    const onlineSeen = '2026-11-15T12:14:30.000Z';
    renderPage(
      <TodayPage />,
      todayHandler({
        status: () =>
          mockResponse({
            ...SUBJECT_STATUS,
            asOf,
            devices: [
              {
                ...SUBJECT_STATUS.devices[0],
                deviceId: '3f4d5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7c',
                online: false,
                freshness: 'offline',
                lastSeenAt: offlineSeen,
                lastMeasuredAt: '2026-11-15T09:59:00.000Z',
              },
              {
                ...SUBJECT_STATUS.devices[0],
                online: true,
                freshness: 'live',
                lastSeenAt: onlineSeen,
                lastMeasuredAt: '2026-11-15T12:13:00.000Z',
              },
            ],
          }),
      }),
    );

    expect(
      await screen.findByText(`Vòng đeo mất kết nối từ ${formatMoment(offlineSeen, 'Asia/Ho_Chi_Minh')}.`),
    ).toBeInTheDocument();
    expect(screen.queryByText(formatTime(onlineSeen))).not.toBeInTheDocument();
  });

  it('không cảnh báo mở → một câu có thời gian cập nhật, không nút cảnh báo', async () => {
    renderPage(<TodayPage />, todayHandler());

    expect(
      await screen.findByText('Không có cảnh báo'),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Vòng đeo gửi dữ liệu .+\.$/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Xem cảnh báo' })).not.toBeInTheDocument();
  });

  it('chưa nhận dữ liệu → nói rõ và mở đường kiểm tra thiết bị', async () => {
    renderPage(
      <TodayPage />,
      todayHandler({ status: () => mockResponse(statusWithoutData()) }),
    );

    expect(await screen.findByText('Vòng đeo chưa gửi dữ liệu')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kiểm tra vòng đeo' })).toHaveAttribute(
      'href',
      '/app/devices',
    );
  });

  it('403 số đo → trạng thái quyền, không phải lỗi tải, không gọi status, không có Thử lại', async () => {
    const calls = emptyCalls();
    const noMeasurements = {
      ...OWNER_SUBJECT,
      permissions: { ...OWNER_SUBJECT.permissions, canViewMeasurements: false },
    };
    renderPage(<TodayPage />, todayHandler({ subjects: [noMeasurements], calls }));

    expect(
      await screen.findByText('Bạn chưa được xem số đo của người này.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
    expect(calls.status).toHaveLength(0);
    expect(calls.measurements).toHaveLength(0);
    expect(screen.queryByRole('region', { name: 'Nhịp tim' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Vận động' })).not.toBeInTheDocument();
  });

  it('API trạng thái lỗi → trạng thái lỗi ngắn, không bịa số/thời gian', async () => {
    renderPage(
      <TodayPage />,
      todayHandler({
        status: () => mockResponse(errorEnvelope('Máy chủ đang bận.', 'INTERNAL'), 500),
      }),
    );

    expect(await screen.findByText('Chưa tải được tình trạng.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    expect(screen.queryByText(/Dữ liệu cập nhật/)).not.toBeInTheDocument();
  });

  it('cảnh báo 403 → câu quyền ngắn, không mời thử lại vô ích', async () => {
    renderPage(
      <TodayPage />,
      todayHandler({
        alerts: () =>
          mockResponse(errorEnvelope('Bạn không có quyền xem cảnh báo.', 'FORBIDDEN'), 403),
      }),
    );

    expect(
      await screen.findByText('Bạn chưa được nhận cảnh báo của người này.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
  });

  it('caregiver thiếu canReceiveAlerts → nói rõ thiếu quyền, không gọi API cảnh báo', async () => {
    const calls = emptyCalls();
    const noAlerts = {
      ...OWNER_SUBJECT,
      role: 'caregiver',
      permissions: { ...OWNER_SUBJECT.permissions, canReceiveAlerts: false },
    };
    renderPage(<TodayPage />, todayHandler({ subjects: [noAlerts], calls }));

    expect(
      await screen.findByText('Bạn chưa được nhận cảnh báo của người này.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Không có cảnh báo/)).not.toBeInTheDocument();
    expect(calls.alerts).toHaveLength(0);
  });
});

describe('Hôm nay (/app) — số đo trong ngày', () => {
  afterEach(() => {
    setActiveSubjectId(null);
  });

  it('một H1; nhịp tim mới nhất, thấp/trung bình/cao, bước và pin; không gọi trợ lý', async () => {
    const calls = emptyCalls();
    renderPage(<TodayPage />, todayHandler({ calls }));

    const heart = within(await screen.findByRole('region', { name: 'Nhịp tim' }));
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(await heart.findByText('72')).toBeInTheDocument();
    expect((await heart.findByText('Thấp nhất')).closest('div')).toHaveTextContent('60');
    expect(heart.getByText('Cao nhất').closest('div')).toHaveTextContent('71');
    expect(heart.getByRole('link', { name: 'Xem 7 ngày' })).toHaveAttribute('href', '/app/overview');
    expect(await within(screen.getByRole('region', { name: 'Vận động' })).findByText('1.234')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Vòng đeo' })).getByText(/Pin 85%/)).toBeInTheDocument();
    expect(screen.getAllByText('Dữ liệu mô phỏng')).toHaveLength(1);
    expect(calls.assistant).toHaveLength(0);
  });

  it('trục 24 giờ chỉ vẽ lần đo hợp lệ và ngắt đường ở khoảng trống', async () => {
    renderPage(<TodayPage />, todayHandler());

    expect(
      await screen.findByRole('img', { name: 'Nhịp tim từ 00:05 đến 02:00, 60 lần đo hợp lệ.' }),
    ).toBeInTheDocument();
    // 00:10 → 02:00 cách nhau hơn 30 phút nên là hai đoạn, không nối qua.
    expect(document.querySelectorAll('.day-line__line')).toHaveLength(2);
  });

  it('thiết bị gửi mỗi 15 giây vẫn chỉ cần một lần tải cho cả ngày', async () => {
    const calls = emptyCalls();
    renderPage(<TodayPage />, todayHandler({ calls }));
    await screen.findByRole('img', { name: /lần đo hợp lệ/ });
    const chart = calls.measurements.filter((url) => url.includes('/measurements'));
    expect(chart).toHaveLength(1);
    expect(chart[0]).toContain('/measurements/series?');
  });

  it('biểu đồ lỗi → báo tại chỗ, dải tình trạng vẫn đúng', async () => {
    renderPage(
      <TodayPage />,
      todayHandler({ measurements: () => mockResponse(errorEnvelope('Máy chủ đang bận.'), 500) }),
    );

    expect(await screen.findByRole('button', { name: 'Tải lại biểu đồ' })).toBeInTheDocument();
    expect(screen.getByText(/Không có cảnh báo/)).toBeInTheDocument();
  });

  it('chưa đủ dữ liệu bước → không hiện số 0 giả', async () => {
    renderPage(
      <TodayPage />,
      todayHandler({
        summary: () =>
          mockResponse({ ...SUMMARY, heartRate: null, steps: { total: 0, completeness: 'unavailable', notes: [] } }),
      }),
    );

    expect(await screen.findByText('Hôm nay chưa có số bước.')).toBeInTheDocument();
    expect(screen.queryByText('Thấp nhất')).not.toBeInTheDocument();
  });

  it('chưa từng có số đo → các bước bắt đầu thay cho biểu đồ trống, bước xong được đánh dấu', async () => {
    const nothing = { ...SUMMARY, heartRate: null, steps: { total: 0, completeness: 'unavailable', notes: [] } };
    const base = todayHandler({
      status: () => mockResponse({ ...SUBJECT_STATUS, devices: [] }),
      summary: () => mockResponse(nothing),
      contacts: () => mockResponse({ items: [CONTACT] }),
    });
    renderPage(<TodayPage />, (url, init) =>
      String(url).endsWith('/reminders') || String(url).endsWith('/care-links') ? mockResponse({ items: [] }) : base(url, init));

    const start = within(await screen.findByRole('region', { name: 'Bắt đầu với Bà Năm' }));
    expect(await start.findByText('1/4 xong')).toBeInTheDocument();
    expect(start.getByRole('link', { name: /Kết nối vòng đeo/ })).toHaveAttribute('href', '/app/devices');
    expect(start.getByRole('link', { name: /Đặt lịch nhắc/ })).toHaveAttribute('href', '/app/care');
    expect(screen.queryByRole('region', { name: 'Nhịp tim' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Vận động' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cách phòng ngã trong nhà' })).toBeInTheDocument();
  });

  it('sáng sớm chưa có số đo → xem hôm qua và ghi rõ là hôm qua', async () => {
    const seriesUrls: string[] = [];
    renderPage(
      <TodayPage />,
      todayHandler({
        summary: (url) =>
          url.includes(TODAY)
            ? mockResponse({ ...SUMMARY, heartRate: null, steps: { total: 0, completeness: 'unavailable', notes: [] } })
            : mockResponse(SUMMARY),
        measurements: (url) => {
          seriesUrls.push(url);
          return mockResponse({ ...MEASUREMENTS, points: [] });
        },
      }),
    );

    expect(await screen.findByRole('heading', { name: 'Nhịp tim hôm qua' })).toBeInTheDocument();
    expect(await screen.findByText(/bước hôm qua/)).toHaveTextContent('1.234 bước hôm qua');
    expect(screen.getByText('Thấp nhất')).toBeInTheDocument();
    // Trọn ngày hôm qua theo giờ hồ sơ: kết thúc đúng 00:00 hôm nay.
    await waitFor(() => {
      const to = new URL(seriesUrls.at(-1)!, 'http://x').searchParams.get('to');
      expect(to).toBe(new Date(`${TODAY}T00:00:00+07:00`).toISOString());
    });
  });
});

const DAY_WITH_FOUR = {
  ...REMINDER_DAY,
  items: ['08:00', '09:00', '10:00', '11:00'].map((time, index) => ({
    reminder: {
      ...REMINDER,
      id: `a${index + 1}a1a1a1-1111-4111-8111-111111111111`,
      title: `Nhắc việc ${index + 1}`,
      times: [time],
    },
    time,
    status: 'pending' as const,
    completion: null,
  })),
};

interface ReminderCalls {
  reminders: string[];
  completions: Array<Record<string, unknown>>;
}

function reminderHandler(
  subject: Record<string, unknown>,
  day: unknown,
  calls: ReminderCalls,
): FetchHandler {
  return (url, init) => {
    const u = String(url);
    if (u.endsWith('/me')) return mockResponse(SESSION);
    if (u.endsWith('/subjects')) return mockResponse({ items: [subject] });
    if (u.endsWith('/status')) return mockResponse(SUBJECT_STATUS);
    if (u.endsWith('/alerts')) return mockResponse({ items: [], nextCursor: null });
    if (u.endsWith('/reminders/today')) {
      calls.reminders.push(u);
      return mockResponse(day);
    }
    if (u.includes('/completions')) {
      calls.completions.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
      const match = /\/reminders\/([^/]+)\/completions/.exec(u);
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        date: string;
        time: string;
        status: 'done' | 'skipped';
      };
      return mockResponse({
        reminderId: match?.[1] ?? REMINDER.id,
        date: body.date,
        time: body.time,
        status: body.status,
        completedAt: '2026-11-19T01:00:00.000Z',
        completedBy: { userId: SESSION.user.id, displayName: SESSION.user.displayName },
      });
    }
    return mockResponse({ code: 'NOT_FOUND', message: 'Không tìm thấy.', requestId: 't' }, 404);
  };
}

describe('Hôm nay — thẻ Nhắc hôm nay', () => {
  it('có occurrence → thẻ hiện tối đa 3 việc và đánh dấu tại chỗ gửi đúng body', async () => {
    const user = userEvent.setup();
    const calls: ReminderCalls = { reminders: [], completions: [] };
    renderPage(
      <TodayPage />,
      reminderHandler(SUBJECT, DAY_WITH_FOUR, calls),
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Hôm nay' })).toBeInTheDocument();
    const card = await screen.findByRole('region', { name: 'Việc hôm nay' });
    expect(within(card).getAllByRole('listitem')).toHaveLength(3);
    expect(within(card).getByText('Nhắc việc 1')).toBeInTheDocument();
    expect(within(card).queryByText('Nhắc việc 4')).not.toBeInTheDocument();
    // Ngày mẫu đã qua nên cả bốn việc đều quá giờ, kể cả việc chưa hiện.
    expect(within(card).getAllByText('Quá giờ')).toHaveLength(3);
    expect(within(card).getByText('Còn 1 việc khác, 1 việc quá giờ.')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Mở lịch nhắc' })).toHaveAttribute(
      'href',
      '/app/care',
    );

    await user.click(
      within(card).getByRole('button', { name: 'Đã làm Nhắc việc 1 lúc 08:00' }),
    );
    await waitFor(() => expect(calls.completions).toHaveLength(1));
    expect(calls.completions[0]).toMatchObject({
      date: REMINDER_DAY.date,
      time: '08:00',
      status: 'done',
    });
  });

  it('đánh dấu xong → việc đứng yên kèm Hoàn tác, việc kế tiếp không trồi lên chỗ vừa chạm', async () => {
    const user = userEvent.setup();
    const calls: ReminderCalls = { reminders: [], completions: [] };
    const removed: string[] = [];
    const done = new Set<string>();
    const base = reminderHandler(SUBJECT, null, calls);
    renderPage(<TodayPage />, (url, init) => {
      const u = String(url);
      if (u.endsWith('/reminders/today')) {
        return mockResponse({
          ...DAY_WITH_FOUR,
          items: DAY_WITH_FOUR.items.map((item) =>
            done.has(item.time)
              ? {
                  ...item,
                  status: 'done',
                  completion: { status: 'done', completedAt: '2026-11-19T01:00:00.000Z', completedBy: null },
                }
              : item,
          ),
        });
      }
      if (u.includes('/completions') && init?.method === 'DELETE') {
        removed.push(u);
        done.delete('08:00');
        return mockResponse(undefined, 204);
      }
      if (u.includes('/completions')) done.add('08:00');
      return base(url, init);
    });

    const card = await screen.findByRole('region', { name: 'Việc hôm nay' });
    await user.click(
      await within(card).findByRole('button', { name: 'Đã làm Nhắc việc 1 lúc 08:00' }),
    );

    const undo = await within(card).findByRole('button', { name: 'Hoàn tác Nhắc việc 1 lúc 08:00' });
    const rows = within(card).getAllByRole('listitem');
    expect(rows[0]).toContainElement(undo);
    expect(rows[0]).toHaveTextContent('Nhắc việc 1');
    expect(rows[1]).toHaveTextContent('Nhắc việc 2');
    // Việc thứ tư nối vào cuối, không chen lên trên.
    expect(rows).toHaveLength(4);
    expect(within(card).getByText('1/4 đã làm')).toBeInTheDocument();

    await waitFor(() => expect(undo).toBeEnabled());
    await user.click(undo);
    expect(
      await within(card).findByRole('button', { name: 'Đã làm Nhắc việc 1 lúc 08:00' }),
    ).toBeInTheDocument();
    expect(removed).toHaveLength(1);
    expect(within(card).getByText('0/4 đã làm')).toBeInTheDocument();
  });

  it('không có quyền xem số đo → không gọi API nhắc và không render thẻ', async () => {
    const calls: ReminderCalls = { reminders: [], completions: [] };
    const caregiverNoAccess = {
      ...SUBJECT,
      role: 'caregiver' as const,
      permissions: { ...SUBJECT.permissions, canViewMeasurements: false },
    };
    renderPage(
      <TodayPage />,
      reminderHandler(caregiverNoAccess, DAY_WITH_FOUR, calls),
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Hôm nay' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Việc hôm nay' })).toBeNull());
    expect(calls.reminders).toHaveLength(0);
  });

  it('không có occurrence → không render thẻ, không lỗi', async () => {
    const calls: ReminderCalls = { reminders: [], completions: [] };
    renderPage(
      <TodayPage />,
      reminderHandler(SUBJECT, { ...REMINDER_DAY, items: [] }, calls),
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Hôm nay' })).toBeInTheDocument();
    await waitFor(() => expect(calls.reminders).toHaveLength(1));
    expect(screen.queryByRole('heading', { name: 'Việc hôm nay' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Chưa đánh dấu/)).not.toBeInTheDocument();
  });
});
