import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { DailyInsight, InsightsResponse } from '@heart-iot/contracts/insights';
import { SUBJECT, errorEnvelope, mockResponse, renderPage } from '../../test/utils';
import { DailyTrendCard } from './DailyTrendCard';

function makeDay(overrides: Partial<DailyInsight> = {}): DailyInsight {
  return {
    date: '2026-11-14',
    hasData: true,
    source: 'device',
    heartRate: { avg: 72.5, min: 68, max: 78, validSamples: 3 },
    steps: { total: 1200, completeness: 'complete' },
    coverage: { percent: 12.5, observedCount: 720, expectedCount: 5760 },
    incidents: { total: 0, resolved: 0 },
    ...overrides,
  };
}

const EMPTY_DAY = makeDay({
  date: '2026-11-13',
  hasData: false,
  heartRate: null,
  steps: { total: 0, completeness: 'unavailable' },
  coverage: { percent: 0, observedCount: 0, expectedCount: 5760 },
});

function makeResponse(overrides: Partial<InsightsResponse> = {}): InsightsResponse {
  const days = [
    EMPTY_DAY,
    makeDay({ date: '2026-11-14' }),
    makeDay({ date: '2026-11-15', heartRate: { avg: 80, min: 80, max: 80, validSamples: 1 } }),
  ];
  return {
    subjectId: SUBJECT.id,
    timezone: 'Asia/Ho_Chi_Minh',
    from: '2026-11-12T17:00:00.000Z',
    to: '2026-11-15T10:00:00.000Z',
    days,
    summary: {
      dataDays: 2,
      avgHeartRate: 74.2,
      totalSteps: 2400,
      avgCoveragePercent: 12.5,
      incidentsTotal: 2,
      incidentsResolved: 1,
      syntheticDays: 0,
    },
    notes: ['1/3 ngày không có số đo.'],
    ...overrides,
  };
}

const CHART = { name: 'Nhịp tim trung bình theo ngày' };

describe('DailyTrendCard — nhịp tim từng ngày (FR-05)', () => {
  it('có nhãn từng ngày; ngày thiếu hiển thị "—", không vẽ số 0; kèm ghi chú của máy chủ', async () => {
    renderPage(<DailyTrendCard subjectId={SUBJECT.id} days={7} />, () => mockResponse(makeResponse()));

    const columns = within(await screen.findByRole('list', CHART)).getAllByRole('listitem');
    expect(columns).toHaveLength(3);
    expect(columns[0]).toHaveAccessibleName('Ngày 13/11/2026: chưa có dữ liệu');
    expect(columns[1]).toHaveAccessibleName(
      'Ngày 14/11/2026: nhịp tim trung bình 72,5 nhịp/phút, thấp 68, cao 78, 3 lần đo hợp lệ',
    );
    expect(within(columns[0]!).getAllByText('—').length).toBeGreaterThanOrEqual(1);
    expect(within(columns[0]!).queryByText('0')).toBeNull();
    expect(screen.getByText('1/3 ngày không có số đo.')).toBeInTheDocument();
  });

  it('dài hơn bề ngang thẻ thì mở sẵn ở ngày mới nhất', async () => {
    const width = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(900);
    try {
      renderPage(<DailyTrendCard subjectId={SUBJECT.id} days={30} />, () => mockResponse(makeResponse()));
      expect((await screen.findByRole('list', CHART)).parentElement!.scrollLeft).toBe(900);
    } finally {
      width.mockRestore();
    }
  });

  it('lỗi tải thì báo tại chỗ và thử lại được', async () => {
    const user = userEvent.setup();
    let calls = 0;
    renderPage(<DailyTrendCard subjectId={SUBJECT.id} days={7} />, () =>
      ++calls === 1 ? mockResponse(errorEnvelope('Máy chủ đang bận.', 'INTERNAL'), 500) : mockResponse(makeResponse()),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa tải được số theo ngày.');
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('list', CHART)).toBeInTheDocument();
  });

  it('đổi người hoặc đổi khoảng mà chưa tải xong thì không giữ số cũ trên màn', async () => {
    const other = '9a9a9a9a-9999-4999-8999-999999999999';
    function Harness() {
      const [view, setView] = useState<{ id: string; days: 7 | 30 }>({ id: SUBJECT.id, days: 7 });
      return (
        <>
          <button type="button" onClick={() => setView({ id: SUBJECT.id, days: 30 })}>30</button>
          <button type="button" onClick={() => setView({ id: other, days: 7 })}>khác</button>
          <DailyTrendCard subjectId={view.id} days={view.days} />
        </>
      );
    }
    const user = userEvent.setup();
    renderPage(<Harness />, (url) =>
      url.includes('days=30') || url.includes(other) ? new Promise<Response>(() => {}) : mockResponse(makeResponse()),
    );
    await screen.findByRole('list', CHART);
    for (const name of ['30', 'khác']) {
      await user.click(screen.getByRole('button', { name }));
      expect(screen.queryByRole('list', CHART)).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Đang tải');
    }
  });
});
