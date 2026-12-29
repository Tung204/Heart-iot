import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HistoryPage } from './HistoryPage';
import {
  errorEnvelope,
  mockResponse,
  renderApp,
  renderPage,
  stubFetch,
  SUBJECT,
  SUBJECT_STATUS,
} from '../../test/utils';

/** Biểu đồ dùng API gộp ô riêng, tách khỏi bảng phân trang. */
function seriesResponse(
  points: unknown[] = [],
  source: 'synthetic' | 'device' = 'device',
  gaps: unknown[] = [],
) {
  return mockResponse({
    bucketSeconds: 240,
    points,
    coverage: {
      from: '2026-11-13T09:00:00.000Z',
      to: '2026-11-14T09:00:00.000Z',
      expectedIntervalSeconds: 15,
      observedCount: 40,
      expectedCount: 5760,
      percent: 50,
    },
    gaps,
    excludedUnsyncedCount: 0,
    source,
  });
}

// FR-05 / lịch sử đo — chưa có dữ liệu phải ghi rõ bằng chữ, không hiện số 0 giả.
describe('HistoryPage — chưa có dữ liệu', () => {
  it('khoảng không có mẫu hợp lệ → hiển thị "Chưa có dữ liệu" kèm hướng dẫn', async () => {
    renderPage(<HistoryPage />, (url) => {
      const u = String(url);
      if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
      if (u.includes('/measurements/series')) return seriesResponse();
      if (u.includes(`/subjects/${SUBJECT.id}/measurements`)) {
        return mockResponse({
          items: [],
          nextCursor: null,
          coverage: {
            from: '2026-11-13T09:00:00.000Z',
            to: '2026-11-14T09:00:00.000Z',
            expectedIntervalSeconds: 15,
            observedCount: 0,
            expectedCount: 5760,
            percent: 0,
          },
          gaps: [
            {
              from: '2026-11-13T09:00:00.000Z',
              to: '2026-11-14T09:00:00.000Z',
              reason: 'no_data',
            },
          ],
          excludedUnsyncedCount: 0,
        });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    expect(await screen.findByText('Chưa có số đo')).toBeInTheDocument();
    expect(
      screen.getByText(/Vòng đeo chưa gửi gì trong khoảng này/),
    ).toBeInTheDocument();
    // Không có bảng/biểu đồ, không có số 0 mạo nhận dữ liệu.
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kiểm tra vòng đeo' })).toHaveAttribute(
      'href',
      '/app/devices',
    );
  });

  it('24 giờ trống nhưng có số đo cũ hơn → nói lần đo gần nhất và mở thẳng khoảng có số đo', async () => {
    const user = userEvent.setup();
    renderPage(<HistoryPage />, (url) => {
      const u = String(url);
      if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
      if (u.endsWith('/status')) {
        const device = { ...SUBJECT_STATUS.devices[0]!, lastMeasuredAt: new Date(Date.now() - 3 * 86_400_000).toISOString() };
        return mockResponse({ ...SUBJECT_STATUS, devices: [device] });
      }
      if (u.includes('/measurements/series')) return seriesResponse();
      if (u.includes(`/subjects/${SUBJECT.id}/measurements`)) {
        return mockResponse({
          items: [],
          nextCursor: null,
          coverage: {
            from: '2026-11-13T09:00:00.000Z',
            to: '2026-11-14T09:00:00.000Z',
            expectedIntervalSeconds: 15,
            observedCount: 0,
            expectedCount: 5760,
            percent: 0,
          },
          gaps: [],
          excludedUnsyncedCount: 0,
        });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    expect(await screen.findByText('24 giờ qua chưa có số đo')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xem 7 ngày' }));
    expect(screen.getByRole('button', { name: '7 ngày' })).toHaveAttribute('aria-pressed', 'true');
    // Đang ở khoảng đã bao gồm lần đo cuối thì không mời mở rộng nữa.
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Xem / })).not.toBeInTheDocument());
  });

  it('có mẫu đồng hồ chưa đồng bộ → nêu rõ số mẫu bị loại khỏi trục thời gian', async () => {
    renderPage(<HistoryPage />, (url) => {
      const u = String(url);
      if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
      if (u.includes('/measurements/series')) return seriesResponse();
      if (u.includes(`/subjects/${SUBJECT.id}/measurements`)) {
        return mockResponse({
          items: [],
          nextCursor: null,
          coverage: {
            from: '2026-11-13T09:00:00.000Z',
            to: '2026-11-14T09:00:00.000Z',
            expectedIntervalSeconds: 15,
            observedCount: 0,
            expectedCount: 5760,
            percent: 0,
          },
          gaps: [],
          excludedUnsyncedCount: 7,
        });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    expect(await screen.findByText('Chưa có số đo')).toBeInTheDocument();
    expect(screen.getByText(/Có 7 lần đo nhưng vòng đeo chưa chỉnh giờ/)).toBeInTheDocument();
  });
});

// FR-02/FR-05 — caregiver mới accept: cửa sổ yêu cầu không được bắt đầu trước sharedFrom.
describe('HistoryPage — cửa sổ chia sẻ của người thân', () => {
  const emptyMeasurements = () =>
    ({
      items: [],
      nextCursor: null,
      coverage: {
        from: '2026-11-13T09:00:00.000Z',
        to: '2026-11-14T09:00:00.000Z',
        expectedIntervalSeconds: 15,
        observedCount: 0,
        expectedCount: 5760,
        percent: 0,
      },
      gaps: [],
      excludedUnsyncedCount: 0,
    }) as const;

  const caregiver = (sharedFrom: string, historyDays: number) => ({
    ...SUBJECT,
    role: 'caregiver',
    sharedFrom,
    permissions: { ...SUBJECT.permissions, historyDays },
  });

  const oneMeasurement = () => ({
    ...emptyMeasurements(),
    items: [{
      measuredAt: '2026-11-19T08:00:00.000Z', receivedAt: '2026-11-19T08:00:00.000Z', heartRateBpm: 72,
      heartRateQuality: 'valid', motionQuality: 'valid', stepsSinceBoot: 100, batteryPercent: 80,
      isLate: false, isQuarantined: false,
    }],
  });

  function renderWithSubject(
    subject: Record<string, unknown>,
    onMeasurements: (url: string) => void,
    response: () => object = emptyMeasurements,
  ) {
    return renderPage(<HistoryPage />, (url) => {
      const u = String(url);
      if (u.endsWith('/subjects')) return mockResponse({ items: [subject] });
      if (u.includes('/measurements/series')) return seriesResponse();
      if (u.includes(`/subjects/${SUBJECT.id}/measurements`)) {
        onMeasurements(u);
        return mockResponse(response());
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
  }

  it('sharedFrom trong 24 giờ: from và CSV bắt đầu tại sharedFrom, không gửi sớm hơn', async () => {
    const sharedFrom = new Date(Date.now() - 6 * 3600 * 1000).toISOString();
    const measurementUrls: string[] = [];
    renderWithSubject(caregiver(sharedFrom, 7), (url) => measurementUrls.push(url), oneMeasurement);

    expect(await screen.findByText('Từng lần đo')).toBeInTheDocument();
    expect(measurementUrls.length).toBeGreaterThan(0);

    const measurementUrl = new URL(measurementUrls[0]!, 'http://localhost');
    const from = new Date(measurementUrl.searchParams.get('from')!).getTime();
    expect(from).toBeGreaterThanOrEqual(new Date(sharedFrom).getTime());
    expect(from - new Date(sharedFrom).getTime()).toBeLessThan(5_000);
    expect(screen.getByText(/Bạn xem được từ .* lúc được mời/)).toBeInTheDocument();

    const csvLink = screen.getByRole('link', { name: 'Tải Excel' });
    const csvUrl = new URL(csvLink.getAttribute('href')!, 'http://localhost');
    expect(csvUrl.searchParams.get('from')).toBe(measurementUrl.searchParams.get('from'));
    expect(csvUrl.searchParams.get('to')).toBe(measurementUrl.searchParams.get('to'));
  });

  it('khoảng bao trùm trước sharedFrom bị disable kèm giải thích', async () => {
    const sharedFrom = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
    const measurementUrls: string[] = [];
    renderWithSubject(caregiver(sharedFrom, 7), (url) => measurementUrls.push(url));

    expect(await screen.findByText('Chưa có số đo')).toBeInTheDocument();
    // Không có gì để tải hay in thì không bày hai nút đó.
    expect(screen.queryByRole('link', { name: 'Tải Excel' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Phiếu đi khám' })).not.toBeInTheDocument();

    const sevenDays = screen.getByRole('button', { name: '7 ngày' });
    expect(sevenDays).toBeDisabled();
    expect(sevenDays.getAttribute('title')).toMatch(/Chỉ xem được dữ liệu từ/);

    const thirtyDays = screen.getByRole('button', { name: '30 ngày' });
    expect(thirtyDays).toBeDisabled();

    const twentyFourHours = screen.getByRole('button', { name: '24 giờ' });
    expect(twentyFourHours).toBeEnabled();

    // Khoảng 24 giờ vẫn nằm sau mốc chia sẻ nên from = now - 24h (> sharedFrom).
    const measurementUrl = new URL(measurementUrls[0]!, 'http://localhost');
    const from = new Date(measurementUrl.searchParams.get('from')!).getTime();
    expect(from).toBeGreaterThan(new Date(sharedFrom).getTime());
  });
});

// QA v2 P1-1/P1-2 — cửa sổ thời gian ổn định và danh sách dài có trần hiển thị.
describe('HistoryPage — không reset mỗi phút và giới hạn số dòng hiển thị', () => {
  afterEach(() => {
    vi.useRealTimers();
    // jsdom không có matchMedia; test mobile tự gắn và dọn lại.
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  /** Một mẫu đo hợp lệ; `index` càng lớn càng cũ để giữ thứ tự ổn định. */
  function measurementItem(index: number) {
    const measuredAt = new Date(Date.UTC(2026, 10, 14, 9, 0, 0) - index * 15_000).toISOString();
    return {
      measuredAt,
      receivedAt: measuredAt,
      heartRateBpm: 60 + (index % 30),
      heartRateQuality: 'valid',
      motionQuality: 'valid',
      stepsSinceBoot: 10_000 + index,
      batteryPercent: 80,
      isLate: false,
      isQuarantined: false,
    };
  }

  function measurementsPage(
    items: ReturnType<typeof measurementItem>[],
    nextCursor: string | null,
    observedCount = items.length,
  ) {
    return {
      items,
      nextCursor,
      coverage: {
        from: '2026-11-13T09:00:00.000Z',
        to: '2026-11-14T09:00:00.000Z',
        expectedIntervalSeconds: 15,
        observedCount,
        expectedCount: 5760,
        percent: 50,
      },
      gaps: [],
      excludedUnsyncedCount: 0,
    };
  }

  /** Handler phân trang theo `cursor` (không có cursor = trang đầu). */
  function measurementsHandler(pages: Record<string, ReturnType<typeof measurementsPage>>) {
    return (url: string) => {
      const u = String(url);
      if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
      if (u.includes('/measurements/series')) return seriesResponse();
      if (u.includes(`/subjects/${SUBJECT.id}/measurements`)) {
        const parsed = new URL(u, 'http://localhost');
        const cursor = parsed.searchParams.get('cursor') ?? 'first';
        return mockResponse(pages[cursor] ?? measurementsPage([], null));
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    };
  }

  const captionOf = (table: HTMLElement) => table.querySelector('caption');

  it('sau 60 giây: giữ trang đã tải, không refetch, from/to không đổi', async () => {
    // Chỉ giả lập setInterval của tick “bây giờ”; setTimeout/waitFor giữ thật.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const user = userEvent.setup();
    const fetchMock = stubFetch(
      measurementsHandler({
        first: measurementsPage(Array.from({ length: 40 }, (_, i) => measurementItem(i)), 'p2', 65),
        p2: measurementsPage(Array.from({ length: 25 }, (_, i) => measurementItem(40 + i)), null),
      }),
    );
    renderPage(<HistoryPage />);

    const table = await screen.findByRole('table');
    expect(captionOf(table)).toHaveTextContent('Đang hiện 10/65 lần đo');

    // Một nút duy nhất: mở hết 40 dòng đã tải trước…
    await user.click(screen.getByRole('button', { name: 'Hiện thêm 30 dòng' }));
    await waitFor(() => {
      expect(captionOf(screen.getByRole('table'))).toHaveTextContent(
        'Đang hiện 40/65 lần đo',
      );
    });
    // …rồi mới tải trang tiếp theo từ máy chủ, không có hai nút cạnh nhau.
    const loadMoreButtons = screen.getAllByRole('button', { name: /^Hiện thêm$/ });
    expect(loadMoreButtons).toHaveLength(1);
    await user.click(loadMoreButtons[0]!);
    await waitFor(() => {
      expect(captionOf(screen.getByRole('table'))).toHaveTextContent(
        'Đang hiện 65/65 lần đo',
      );
    });

    const measurementCalls = () =>
      fetchMock.mock.calls
        .map((call) => String(call[0]))
        .filter((url) => url.includes('/measurements') && !url.includes('/series'));
    const urlsBefore = measurementCalls();
    expect(urlsBefore).toHaveLength(2);
    // Bảng phải bắt đầu từ lần đo mới nhất, không phải mẫu cũ nhất của khoảng.
    expect(urlsBefore.every((url) => url.includes('order=desc'))).toBe(true);

    await act(async () => {
      vi.advanceTimersByTime(61_000);
    });

    // Không có request mới: mốc "bây giờ" chỉ đổi nhãn, không đổi queryKey.
    expect(measurementCalls()).toEqual(urlsBefore);
    expect(screen.getByRole('table')).toHaveTextContent('Đang hiện 65/65 lần đo');
    expect(screen.getAllByRole('row')).toHaveLength(66);
  });

  it('một nút Hiện thêm theo bước 50 dòng, dừng ở trần 400 dòng, chỉ rõ CSV để xem toàn bộ', async () => {
    const user = userEvent.setup();
    renderPage(
      <HistoryPage />,
      measurementsHandler({
        first: measurementsPage(
          Array.from({ length: 450 }, (_, i) => measurementItem(i)),
          null,
        ),
      }),
    );

    const table = await screen.findByRole('table');
    expect(captionOf(table)).toHaveTextContent('Đang hiện 10/450 lần đo');
    expect(screen.getAllByRole('row')).toHaveLength(11);

    // Chỉ còn một nút "Hiện thêm"; mỗi lần 50 dòng tới trần 400.
    for (let step = 0; step < 8; step += 1) {
      const more = screen.queryByRole('button', { name: /Hiện thêm/ });
      if (!more) break;
      await user.click(more);
    }

    expect(screen.getAllByRole('row')).toHaveLength(401);
    expect(screen.queryByRole('button', { name: /Hiện thêm/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hiện tới/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hiện tất cả/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Bảng hiện tối đa 400 lần đo gần nhất.*lấy đủ 450 lần đo/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tải Excel' }).getAttribute('href')).toContain(
      '/export.xlsx',
    );

    // Desktop chỉ render bảng, không render thêm danh sách thẻ.
    expect(
      screen.queryByRole('list', { name: 'Dữ liệu đo trong khoảng đã chọn' }),
    ).not.toBeInTheDocument();
  });

  it('biểu đồ vẽ cả khoảng từ dữ liệu gộp, dù bảng mới tải trang đầu; nhãn mô phỏng theo nguồn thật', async () => {
    const at = (minute: number) => new Date(Date.UTC(2026, 10, 13, 9, minute)).toISOString();
    const points = Array.from({ length: 300 }, (_, index) => ({
      from: at(index * 4),
      to: at(index * 4 + 4),
      avgBpm: 70,
      minBpm: index === 10 ? 51 : 66,
      maxBpm: index === 200 ? 133 : 74,
      validSamples: 16,
    }));
    const table = measurementsHandler({
      first: measurementsPage(Array.from({ length: 20 }, (_, i) => measurementItem(i)), 'p2', 5000),
    });
    const { unmount } = renderPage(<HistoryPage />, (url) =>
      String(url).includes('/series') ? seriesResponse(points, 'device') : table(String(url)),
    );
    expect(
      await screen.findByRole('img', { name: /thấp nhất 51, cao nhất 133 nhịp\/phút/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/mô phỏng/)).not.toBeInTheDocument();
    unmount();
    renderPage(<HistoryPage />, (url) =>
      String(url).includes('/series') ? seriesResponse(points, 'synthetic', [
            { from: at(1200), to: at(1440), reason: 'no_data' },
          ])
        : table(String(url)),
    );
    expect(await screen.findByText(/Dữ liệu mô phỏng/)).toBeInTheDocument();
    // Trống 4 giờ cuối thì có số đo 20 giờ, dù số lần đo chỉ đạt 50%.
    expect(screen.getByText('Có số đo').nextElementSibling).toHaveTextContent('20/ 24 giờ');
    expect(screen.getByRole('link', { name: 'Nhờ trợ lý giải thích số đo này' }).getAttribute('href')).toContain('/app/assistant?q=');
  });

  it('màn hình hẹp chỉ render danh sách thẻ, không render bảng', async () => {
    // jsdom không cài matchMedia — gắn bản giả để mô phỏng màn hình hẹp 390 px.
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: (query: string) =>
        ({
          matches: query === '(max-width: 767px)',
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false,
        }) as unknown as MediaQueryList,
    });

    renderPage(
      <HistoryPage />,
      measurementsHandler({
        first: measurementsPage(Array.from({ length: 30 }, (_, i) => measurementItem(i)), null),
      }),
    );

    expect(
      await screen.findByRole('list', { name: 'Dữ liệu đo trong khoảng đã chọn' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(10);
  });
});

// P1-2/P2-6 — quyền xem số đo tách khỏi quyền nhận cảnh báo: thiếu quyền là
// trạng thái nghiệp vụ, không hiện lỗi kỹ thuật và không gọi API dữ liệu.
describe('HistoryPage — thiếu quyền xem số đo', () => {
  const caregiverWithoutMeasurements = {
    ...SUBJECT,
    role: 'caregiver',
    sharedFrom: '2026-11-12T00:00:00.000Z',
    permissions: { ...SUBJECT.permissions, canViewMeasurements: false },
  };

  it('hồ sơ báo không chia sẻ số đo → thông báo quyền, không gọi measurements, không có CSV', async () => {
    const requested: string[] = [];
    renderPage(<HistoryPage />, (url) => {
      const u = String(url);
      if (u.endsWith('/subjects')) return mockResponse({ items: [caregiverWithoutMeasurements] });
      if (u.includes('/measurements')) requested.push(u);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    expect(await screen.findByText('Bạn chưa được xem số đo')).toBeInTheDocument();
    expect(
      screen.getByText(/Bạn vẫn nhận cảnh báo nếu được cho phép/),
    ).toBeInTheDocument();
    expect(screen.queryByText('Không tải được dữ liệu đo')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Tải Excel' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Nhờ trợ lý/ })).not.toBeInTheDocument();
    expect(requested).toHaveLength(0);
  });

  it('API trả 403 (quyền vừa bị tắt) → cùng thông báo quyền, không hiện lỗi kỹ thuật', async () => {
    renderPage(<HistoryPage />, (url) => {
      const u = String(url);
      if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
      if (u.includes('/measurements')) {
        return mockResponse(
          errorEnvelope('Bạn chưa được xem số đo và lịch sử với bạn.', 'FORBIDDEN'),
          403,
        );
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    expect(
      await screen.findByText('Bạn chưa được xem số đo', {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Không tải được dữ liệu đo')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Tải Excel' })).not.toBeInTheDocument();
  });
});
// v7 lane H — khoảng lọc nằm trong URL: reload/back không mất lựa chọn.
describe('HistoryPage — lựa chọn khoảng nằm trong URL', () => {
  const pageOf = (count: number) => ({
    items: Array.from({ length: count }, (_, index) => {
      const measuredAt = new Date(Date.UTC(2026, 10, 14, 9, 0, 0) - index * 15_000).toISOString();
      return {
        measuredAt,
        receivedAt: measuredAt,
        heartRateBpm: 70,
        heartRateQuality: 'valid',
        motionQuality: 'valid',
        stepsSinceBoot: 1000 + index,
        batteryPercent: 80,
        isLate: false,
        isQuarantined: false,
      };
    }),
    nextCursor: null,
    coverage: {
      from: '2026-11-13T09:00:00.000Z',
      to: '2026-11-14T09:00:00.000Z',
      expectedIntervalSeconds: 15,
      observedCount: count,
      expectedCount: 5760,
      percent: 50,
    },
    gaps: [],
    excludedUnsyncedCount: 0,
  });

  function historyAppHandler() {
    return (url: string) => {
      const u = String(url);
      if (u.endsWith('/me')) {
        return mockResponse({
          user: {
            id: '0f1d2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b',
            email: 'con@example.com',
            displayName: 'Ngọc',
            role: 'user',
            status: 'active',
            createdAt: '2026-11-14T09:00:00.000Z',
          },
          sessionExpiresAt: '2026-11-21T09:00:00.000Z',
        });
      }
      if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
      if (u.includes(`/subjects/${SUBJECT.id}/measurements`)) return mockResponse(pageOf(12));
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    };
  }

  it('?days=30 chọn sẵn 30 ngày, cửa sổ query đúng 30 ngày', async () => {
    const { fetchMock } = renderApp('/app/history?days=30', historyAppHandler());

    const thirty = await screen.findByRole(
      'button',
      { name: '30 ngày' },
      { timeout: 5000 },
    );
    expect(thirty).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '24 giờ' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await waitFor(() =>
      expect(fetchMock.mock.calls.some((call) => String(call[0]).includes('/measurements'))).toBe(true),
    );
    const measurementUrl = new URL(
      fetchMock.mock.calls
        .map((call) => String(call[0]))
        .find((url) => url.includes('/measurements'))!,
      'http://localhost',
    );
    const from = new Date(measurementUrl.searchParams.get('from')!).getTime();
    const to = new Date(measurementUrl.searchParams.get('to')!).getTime();
    expect(to - from).toBeGreaterThanOrEqual(30 * 24 * 3600 * 1000 - 5_000);
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('đổi khoảng ghi vào URL; Back của trình duyệt trả lại khoảng trước', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/app/history?days=30', historyAppHandler());

    expect(
      await screen.findByRole('button', { name: '30 ngày' }, { timeout: 5000 }),
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: '7 ngày' }));
    await waitFor(() => expect(router.state.location.search).toBe('?days=7'));
    expect(screen.getByRole('button', { name: '7 ngày' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => expect(router.state.location.search).toBe('?days=30'));
    expect(screen.getByRole('button', { name: '30 ngày' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

// Bốn ô số ở đầu trang Sức khỏe: trung bình có trọng số, bước chân, thời gian có số đo.
describe('HistoryPage — ô số tóm tắt', () => {
  const at = (minute: number) => new Date(Date.UTC(2026, 10, 14, 1, minute)).toISOString();
  const item = {
    measuredAt: at(0),
    receivedAt: at(0),
    heartRateBpm: 70,
    heartRateQuality: 'valid',
    motionQuality: 'valid',
    stepsSinceBoot: 10,
    batteryPercent: 80,
    isLate: false,
    isQuarantined: false,
  };
  const day = (completeness: 'complete' | 'unavailable', total: number) => ({
    date: '2026-11-14',
    hasData: true,
    source: 'device',
    heartRate: null,
    steps: { total, completeness },
    coverage: { percent: 50, observedCount: 1, expectedCount: 2 },
    incidents: { total: 0, resolved: 0 },
  });
  const handler = (insightDay: ReturnType<typeof day>) => (url: string) => {
    if (url.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
    if (url.includes('/measurements/series')) {
      return seriesResponse(
        [
          { from: at(0), to: at(5), avgBpm: 60, minBpm: 55, maxBpm: 65, validSamples: 30 },
          { from: at(5), to: at(10), avgBpm: 100, minBpm: 90, maxBpm: 120, validSamples: 10 },
        ],
        'device',
      );
    }
    if (url.includes('/insights')) {
      return mockResponse({
        subjectId: SUBJECT.id,
        timezone: 'Asia/Ho_Chi_Minh',
        from: at(0),
        to: at(10),
        days: [insightDay],
        summary: {
          dataDays: 1,
          avgHeartRate: null,
          totalSteps: insightDay.steps.total,
          avgCoveragePercent: 50,
          incidentsTotal: 0,
          incidentsResolved: 0,
          syntheticDays: 0,
        },
        notes: [],
      });
    }
    if (url.includes(`/subjects/${SUBJECT.id}/measurements`)) {
      return mockResponse({
        items: [item],
        nextCursor: null,
        coverage: { from: at(0), to: at(10), expectedIntervalSeconds: 15, observedCount: 1, expectedCount: 2, percent: 50 },
        gaps: [],
        excludedUnsyncedCount: 0,
      });
    }
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
  const tile = (label: string) => screen.getByText(label).closest('div')!;

  it('trung bình tính theo số lần đo, không phải trung bình của từng ô', async () => {
    renderPage(<HistoryPage />, handler(day('complete', 1680)));
    await screen.findByText('Nhịp tim trung bình');
    // (60×30 + 100×10) / 40 = 70, không phải 80.
    await waitFor(() => expect(tile('Nhịp tim trung bình')).toHaveTextContent('70nhịp/phút'));
    expect(tile('Thấp nhất – cao nhất')).toHaveTextContent('55 – 120');
    await waitFor(() => expect(tile('Bước hôm nay')).toHaveTextContent('1.680'));
  });

  it('không đủ dữ liệu bước thì ghi "—", không ghi 0', async () => {
    renderPage(<HistoryPage />, handler(day('unavailable', 0)));
    await screen.findByText('Bước hôm nay');
    await waitFor(() => expect(tile('Nhịp tim trung bình')).toHaveTextContent('70'));
    expect(tile('Bước hôm nay')).toHaveTextContent('Bước hôm nay—');
  });
});
