import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SubjectSummary } from '@heart-iot/contracts/subjects';
import { errorEnvelope, mockResponse, REMINDER, renderPage, SUBJECT } from '../../test/utils';
import { LastNight } from './LastNight';
import { TodayRemindersCard } from './TodayRemindersCard';

const PILL = { ...REMINDER, title: 'Thuốc trước khi ngủ', times: ['22:30'] };
const LUNCH = { ...REMINDER, id: 'b2b2b2b2-2222-4222-8222-222222222222', title: 'Thuốc trưa', times: ['12:00'] };
const subject = SUBJECT as unknown as SubjectSummary;

function handler(calls: string[], options: { forbidden?: boolean } = {}) {
  const done = new Set<string>();
  const item = (reminder: typeof REMINDER, date: string) => {
    const time = reminder.times[0]!;
    const marked = done.has(`${date}|${reminder.id}`);
    return {
      reminder,
      time,
      status: marked ? 'done' : 'pending',
      completion: marked
        ? { status: 'done', completedAt: '2026-12-28T00:10:00.000Z', completedBy: null }
        : null,
    };
  };
  return (url: string, init?: RequestInit) => {
    const u = new URL(String(url), 'http://localhost');
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${u.pathname}${u.search}`);
    if (u.pathname.endsWith('/reminders/today')) {
      const date = u.searchParams.get('date') ?? '2026-12-28';
      if (date !== '2026-12-28' && options.forbidden) {
        return mockResponse(errorEnvelope('Trước mốc chia sẻ.', 'FORBIDDEN'), 403);
      }
      return mockResponse({
        date,
        timezone: SUBJECT.timezone,
        items: [item(LUNCH, date), item(PILL, date)],
      });
    }
    if (u.pathname.endsWith('/completions')) {
      if (method === 'DELETE') {
        done.delete(`${u.searchParams.get('date')}|${PILL.id}`);
        return mockResponse(undefined, 204);
      }
      const body = JSON.parse(String(init?.body)) as { date: string; time: string; status: string };
      done.add(`${body.date}|${PILL.id}`);
      return mockResponse({
        reminderId: PILL.id,
        ...body,
        completedAt: '2026-12-28T00:10:00.000Z',
        completedBy: null,
      });
    }
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
}

describe('Tối qua chưa đánh dấu', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
  afterEach(() => vi.useRealTimers());

  it('sáng hôm sau vẫn nhắc liều 22:30; đánh dấu đúng ngày hôm qua, không đụng liều tối nay', async () => {
    vi.setSystemTime(new Date('2026-12-28T07:00:00+07:00'));
    const calls: string[] = [];
    const user = userEvent.setup();
    renderPage(
      <>
        <LastNight subject={subject} />
        <TodayRemindersCard subject={subject} />
      </>,
      handler(calls),
    );

    const card = within(await screen.findByRole('region', { name: 'Tối qua chưa đánh dấu' }));
    expect(card.getByText('Thuốc trước khi ngủ')).toBeInTheDocument();
    expect(card.getByText('Quá giờ')).toBeInTheDocument();
    // Việc buổi trưa hôm qua không thuộc khung này.
    expect(card.queryByText('Thuốc trưa')).not.toBeInTheDocument();
    expect(card.getByText(/đừng uống gấp đôi/)).toBeInTheDocument();

    await user.click(card.getByRole('button', { name: 'Đã làm' }));
    expect(await card.findByRole('button', { name: 'Hoàn tác' })).toBeInTheDocument();
    expect(card.queryByText(/đừng uống gấp đôi/)).not.toBeInTheDocument();
    // Cùng lịch, cùng giờ nhưng liều tối nay vẫn chưa làm.
    const today = within(await screen.findByRole('region', { name: 'Việc hôm nay' }));
    expect(today.getByText('0/2 đã làm')).toBeInTheDocument();
    expect(
      today.getByRole('button', { name: 'Đã làm Thuốc trước khi ngủ lúc 22:30' }),
    ).toBeInTheDocument();

    await waitFor(() => expect(card.getByRole('button', { name: 'Hoàn tác' })).toBeEnabled());
    await user.click(card.getByRole('button', { name: 'Hoàn tác' }));
    expect(await card.findByRole('button', { name: 'Đã làm' })).toBeInTheDocument();
    expect(calls.some((call) => call.startsWith('DELETE') && call.includes('date=2026-12-27'))).toBe(true);
  });

  it('từ trưa trở đi → không hiện, không gọi API', async () => {
    vi.setSystemTime(new Date('2026-12-28T12:00:00+07:00'));
    const calls: string[] = [];
    renderPage(
      <>
        <LastNight subject={subject} />
        <TodayRemindersCard subject={subject} />
      </>,
      handler(calls),
    );
    await screen.findByRole('region', { name: 'Việc hôm nay' });
    expect(screen.queryByRole('region', { name: 'Tối qua chưa đánh dấu' })).not.toBeInTheDocument();
    expect(calls.some((call) => call.includes('date='))).toBe(false);
  });

  it('người mới được mời không xem được hôm qua → không hiện lỗi', async () => {
    vi.setSystemTime(new Date('2026-12-28T07:00:00+07:00'));
    const calls: string[] = [];
    renderPage(<LastNight subject={subject} />, handler(calls, { forbidden: true }));
    await waitFor(() => expect(calls.some((call) => call.includes('date=2026-12-27'))).toBe(true));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
