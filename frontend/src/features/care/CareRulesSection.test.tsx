import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CareRulesSection } from './CareRulesSection';
import {
  SUBJECT,
  careRuleFixture,
  careRulePreview,
  errorEnvelope,
  mockResponse,
  renderPage,
} from '../../test/utils';

function handler(onPut?: (body: unknown) => void, saved: Record<string, unknown> = {}) {
  // Máy chủ thật nhớ cấu hình vừa lưu, lần tải lại phải thấy đúng cấu hình đó.
  const stored = new Map<string, Record<string, unknown>>();
  return (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/care-rules/')) {
      const fixture = careRuleFixture(u);
      const base = { ...fixture, config: { ...fixture.config, ...saved, ...stored.get(fixture.kind) } };
      const { kind } = base;
      if (u.endsWith('/previews')) {
        return mockResponse(careRulePreview(kind, kind === 'inactivity' ? '18:00' : '20:00'));
      }
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as { enabled?: boolean };
        onPut?.(body);
        stored.set(kind, body);
        return mockResponse({
          ...base,
          version: 1,
          source: 'database',
          updatedAt: '2026-11-20T11:10:00.000Z',
          config: body,
        });
      }
      return mockResponse(base);
    }
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
}

function card(target: string | HTMLElement) {
  const element =
    typeof target === 'string'
      ? (screen.getByRole('heading', { level: 3, name: target }).closest('article') as HTMLElement)
      : target;
  return within(element);
}

describe('CareRulesSection — cấu hình nhắc chủ động', () => {
  it('hiện ba quy tắc mặc định tắt, gạt công tắc là lưu ngay', async () => {
    const user = userEvent.setup();
    let sent: unknown = null;
    renderPage(<CareRulesSection subjectId={SUBJECT.id} />, handler((body) => { sent = body; }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Nhắc tự động' })).toBeInTheDocument();
    await screen.findByRole('heading', { level: 3, name: 'Nhắc vận động' });
    const inactivity = card('Nhắc vận động');
    const digest = card('Bản tin cuối ngày');
    // Đang tắt thì chỉ có công tắc, chưa bày ô cài đặt.
    for (const rule of [inactivity, digest, card('Bản tin cuối tuần')]) {
      expect(rule.getByRole('switch')).not.toBeChecked();
      expect(rule.queryByRole('button')).not.toBeInTheDocument();
    }

    // Gạt là lưu luôn, rồi nói đang nhắc lúc nào.
    await user.click(inactivity.getByRole('switch', { name: 'Bật nhắc vận động' }));
    expect(await inactivity.findByText('Đã lưu.')).toBeInTheDocument();
    expect(sent).toMatchObject({ enabled: true, windowStart: '09:00', windowEnd: '18:00' });
    expect(inactivity.getByText(/09:00–18:00/)).toBeInTheDocument();
    expect(inactivity.getByRole('switch')).toBeChecked();
  });

  it('bản tin cuối tuần: chọn ngày và giờ gửi, lưu đúng cấu hình', async () => {
    const user = userEvent.setup();
    let sent: unknown = null;
    renderPage(<CareRulesSection subjectId={SUBJECT.id} />, handler((body) => { sent = body; }));
    await screen.findByRole('heading', { level: 3, name: 'Bản tin cuối tuần' });
    const weekly = card('Bản tin cuối tuần');

    await user.click(weekly.getByRole('switch', { name: 'Bật bản tin cuối tuần' }));
    await weekly.findByText('Đã lưu.');
    await user.click(weekly.getByRole('button', { name: 'Đổi cài đặt Bản tin cuối tuần' }));
    expect(weekly.getByLabelText('Ngày gửi')).toHaveDisplayValue('Chủ nhật');
    await user.selectOptions(weekly.getByLabelText('Ngày gửi'), 'Thứ Bảy');
    await user.click(weekly.getByRole('button', { name: 'Lưu' }));
    expect(await weekly.findByText('Đã lưu.')).toBeInTheDocument();
    expect(sent).toEqual({ enabled: true, weekday: 6, time: '20:00' });
    // Lưu xong thì đóng cài đặt, dòng tóm tắt theo lịch mới.
    expect(weekly.queryByLabelText('Ngày gửi')).not.toBeInTheDocument();
    expect(weekly.getByText('20:00 Thứ Bảy')).toBeInTheDocument();
  });

  it('chặn lưu khi bỏ hết ngày và không gửi PUT', async () => {
    const user = userEvent.setup();
    let calls = 0;
    renderPage(<CareRulesSection subjectId={SUBJECT.id} />, handler(() => { calls += 1; }, { enabled: true }));
    const inactivity = card(await screen.findByRole('heading', { level: 3, name: 'Nhắc vận động' }).then((h) => h.closest('article') as HTMLElement));

    await user.click(inactivity.getByRole('button', { name: 'Đổi cài đặt Nhắc vận động' }));
    for (const day of ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']) {
      await user.click(inactivity.getByRole('checkbox', { name: day }));
    }
    expect(inactivity.getByText('Chọn ít nhất một ngày trong tuần.')).toBeInTheDocument();
    expect(inactivity.getByRole('button', { name: 'Lưu' })).toBeDisabled();
    expect(calls).toBe(0);
  });

  it('xem trước 7 ngày, không lưu và hiện disclaimer', async () => {
    const user = userEvent.setup();
    let puts = 0;
    renderPage(<CareRulesSection subjectId={SUBJECT.id} />, handler(() => { puts += 1; }, { enabled: true }));
    const digest = card(await screen.findByRole('heading', { level: 3, name: 'Bản tin cuối ngày' }).then((h) => h.closest('article') as HTMLElement));

    await user.click(digest.getByRole('button', { name: 'Đổi cài đặt Bản tin cuối ngày' }));
    await user.click(digest.getByRole('button', { name: 'Xem 7 ngày tới' }));
    const region = await digest.findByRole('region', { name: 'Lịch kiểm tra 7 ngày tới' });
    expect(within(region).getAllByRole('listitem')).toHaveLength(7);
    expect(within(region).getByText(/không phải dự đoán sức khỏe/)).toBeInTheDocument();
    expect(puts).toBe(0);
  });

  it('lưu hỏng: báo lỗi và công tắc trở lại như cũ', async () => {
    const user = userEvent.setup();
    const base = handler();
    renderPage(<CareRulesSection subjectId={SUBJECT.id} />, (url, init) =>
      init?.method === 'PUT' ? mockResponse(errorEnvelope('Máy chủ đang bận.', 'INTERNAL'), 500) : base(url, init),
    );
    await screen.findByRole('heading', { level: 3, name: 'Bản tin cuối ngày' });
    const digest = card('Bản tin cuối ngày');
    await user.click(digest.getByRole('switch'));
    expect(await digest.findByText('Chưa lưu được quy tắc')).toBeInTheDocument();
    expect(digest.getByRole('switch')).not.toBeChecked();
  });

  it('lỗi tải quy tắc có nút thử lại', async () => {
    renderPage(<CareRulesSection subjectId={SUBJECT.id} />, () =>
      mockResponse(errorEnvelope('Máy chủ đang bận.', 'INTERNAL'), 500),
    );
    expect(await screen.findByText('Không tải được quy tắc')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Thử lại' })).toHaveLength(3);
  });
});
