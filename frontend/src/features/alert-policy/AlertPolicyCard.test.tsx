import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SUBJECT, errorEnvelope, mockResponse, renderPage } from '../../test/utils';
import { AlertPolicyCard } from './AlertPolicyCard';

function api({ enabled = false, failSave = false, names = ['Trần Thị An', 'Nguyễn Văn Minh'] } = {}) {
  const puts: unknown[] = [];
  let config = { enabled, steps: [{ afterMinutes: 10 }, { afterMinutes: 20 }, { afterMinutes: 30 }] };
  const handler = (url: string, init?: RequestInit) => {
    if (url.endsWith('/alert-policy/previews')) {
      return mockResponse({
        generatedAt: '2026-11-14T08:00:00.000Z',
        enabled: config.enabled,
        steps: [],
        recipients: names.map((displayName, index) => ({
          userId: `1a1a1a1a-1111-4111-8111-11111111111${index}`,
          displayName,
        })),
        recipientCount: names.length,
        warnings: [],
        disclaimer: 'Chỉ gửi trong ứng dụng.',
      });
    }
    if (url.endsWith('/alert-policy')) {
      if (init?.method === 'PUT') {
        puts.push(JSON.parse(String(init.body)));
        if (failSave) return mockResponse(errorEnvelope('Máy chủ đang bận.', 'INTERNAL'), 500);
        config = puts.at(-1) as typeof config;
      }
      return mockResponse({
        subjectId: SUBJECT.id,
        version: puts.length,
        source: puts.length ? 'database' : 'default',
        updatedAt: null,
        config,
      });
    }
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
  return { handler, puts };
}

describe('Nếu chưa ai nhận (FR-12)', () => {
  it('mặc định tắt; một chạm là bật và lưu, rồi nói rõ báo lúc nào và cho ai', async () => {
    const { handler, puts } = api();
    const user = userEvent.setup();
    renderPage(<AlertPolicyCard subjectId={SUBJECT.id} />, handler);

    const toggle = await screen.findByRole('switch', { name: 'Tự báo lại cho mọi người' });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);

    const line = within(await screen.findByRole('list', { name: 'Các lần báo lại' }));
    expect(line.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['10 phút', '20 phút', '30 phút']);
    expect(screen.getByText(/Gửi tới Trần Thị An, Nguyễn Văn Minh\./)).toHaveTextContent('không gọi điện');
    expect(puts).toEqual([{ enabled: true, steps: [{ afterMinutes: 10 }, { afterMinutes: 20 }, { afterMinutes: 30 }] }]);
  });

  it('đổi thời gian: sai thứ tự thì báo và không gửi, đúng thì lưu', async () => {
    const { handler, puts } = api({ enabled: true });
    const user = userEvent.setup();
    renderPage(<AlertPolicyCard subjectId={SUBJECT.id} />, handler);

    await user.click(await screen.findByRole('button', { name: 'Đổi thời gian' }));
    const first = screen.getByLabelText('Lần 1 (phút)');
    await user.clear(first);
    await user.type(first, '25');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(screen.getByRole('alert')).toHaveTextContent('muộn hơn lần trước');
    expect(puts).toHaveLength(0);

    await user.clear(first);
    await user.type(first, '5');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(screen.getByRole('list', { name: 'Các lần báo lại' })).toHaveTextContent('5 phút'));
    expect(puts).toEqual([{ enabled: true, steps: [{ afterMinutes: 5 }, { afterMinutes: 20 }, { afterMinutes: 30 }] }]);
  });

  it('lưu lỗi thì công tắc trở về như cũ và báo lỗi, không giả vờ đã bật', async () => {
    const { handler } = api({ failSave: true });
    const user = userEvent.setup();
    renderPage(<AlertPolicyCard subjectId={SUBJECT.id} />, handler);
    await user.click(await screen.findByRole('switch'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Máy chủ đang bận.');
    expect(screen.getByRole('switch')).not.toBeChecked();
  });
});
