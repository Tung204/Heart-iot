import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { HistoryPage } from './HistoryPage';
import { todayInTimeZone } from '../../lib/format';
import { SUBJECT, mockResponse, renderPage } from '../../test/utils';

describe('HistoryPage — lối vào phiếu đi khám', () => {
  it('link “Phiếu đi khám” giữ đúng from/to đang xem (ngày địa phương)', async () => {
    const measurementUrls: string[] = [];
    renderPage(<HistoryPage />, (url) => {
      const u = String(url);
      if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
      if (u.includes(`/subjects/${SUBJECT.id}/measurements`)) {
        measurementUrls.push(u);
        return mockResponse({
          items: [{
            measuredAt: '2026-11-19T08:00:00.000Z', receivedAt: '2026-11-19T08:00:00.000Z', heartRateBpm: 72,
            heartRateQuality: 'valid', motionQuality: 'valid', stepsSinceBoot: 100, batteryPercent: 80,
            isLate: false, isQuarantined: false,
          }],
          nextCursor: null,
          coverage: {
            from: '2026-11-18T09:00:00.000Z',
            to: '2026-11-19T09:00:00.000Z',
            expectedIntervalSeconds: 15,
            observedCount: 1,
            expectedCount: 5760,
            percent: 0,
          },
          gaps: [],
          excludedUnsyncedCount: 0,
        });
      }
      return mockResponse({ code: 'NOT_FOUND', message: 'Không tìm thấy.', requestId: 't' }, 404);
    });

    const link = await screen.findByRole('link', { name: 'Phiếu đi khám' });
    await screen.findByText('Từng lần đo');
    const href = link.getAttribute('href') ?? '';
    const reportUrl = new URL(href, 'http://localhost');
    expect(reportUrl.pathname).toBe('/app/history/report');

    const measurementUrl = new URL(measurementUrls[0]!, 'http://localhost');
    expect(reportUrl.searchParams.get('from')).toBe(
      // Đang xem 24 giờ: phiếu lấy đủ 7 ngày tính cả hôm nay.
      todayInTimeZone(SUBJECT.timezone, new Date(Date.now() - 6 * 86_400_000)),
    );
    expect(reportUrl.searchParams.get('to')).toBe(
      todayInTimeZone(SUBJECT.timezone, new Date(measurementUrl.searchParams.get('to')!)),
    );
  });
});
