import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  errorEnvelope,
  mockResponse,
  renderApp,
  SESSION,
  SUBJECT,
  type FetchHandler,
} from '../../test/utils';

const LINK_ID = '5f6d7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b';
const LIMITED = {
  historyDays: 7,
  canReceiveAlerts: false,
  canAcknowledge: false,
  canResolve: false,
  canViewAi: false,
  canViewMeasurements: true,
};
const REQUEST = {
  id: '7a6d7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
  subjectId: SUBJECT.id,
  careLinkId: LINK_ID,
  caregiverName: 'Chị Hoa',
  ask: { canReceiveAlerts: true, canResolve: true, historyDays: 30 },
  note: 'Em trực buổi tối',
  status: 'pending',
  createdAt: '2026-11-15T00:00:00.000Z',
  decidedAt: null as string | null,
};
const LINK = {
  id: LINK_ID,
  subjectId: SUBJECT.id,
  caregiver: {
    id: '4f5d6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b',
    email: 'chi.hoa@example.test',
    displayName: 'Chị Hoa',
    role: 'user',
    status: 'active',
    createdAt: '2026-11-10T00:00:00.000Z',
  },
  permissions: LIMITED,
  status: 'active',
  sharedFrom: '2026-11-12T00:00:00.000Z',
  acceptedAt: '2026-11-12T00:00:00.000Z',
  revokedAt: null,
};
const PATH = `/app/subjects/${SUBJECT.id}/share`;

describe('Yêu cầu xin thêm quyền — phía chủ hồ sơ', () => {
  function handler(bodies: unknown[]): FetchHandler {
    let items: object[] = [REQUEST];
    return (url, init) => {
      const u = String(url);
      if (u.endsWith('/me')) return mockResponse(SESSION);
      if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
      if (u.endsWith('/decision')) {
        const body = JSON.parse(String(init?.body)) as { decision: string };
        bodies.push(body);
        items = [];
        return mockResponse({
          ...REQUEST,
          status: body.decision === 'approve' ? 'approved' : 'declined',
          decidedAt: '2026-11-15T01:00:00.000Z',
        });
      }
      if (u.includes('/permission-requests')) return mockResponse({ items });
      if (u.includes('/care-links')) return mockResponse({ items: [LINK] });
      return mockResponse({ items: [], unreadCount: 0, nextCursor: null });
    };
  }

  it('mở form đã chọn sẵn quyền được xin, bỏ bớt rồi lưu; chưa lưu thì chưa gửi gì', async () => {
    const bodies: Array<{ permissions?: object }> = [];
    const user = userEvent.setup();
    renderApp(PATH, handler(bodies));
    const notice = within(
      await screen.findByRole('group', { name: 'Yêu cầu của Chị Hoa' }, { timeout: 5000 }),
    );
    expect(
      notice.getByText(/xin thêm quyền: xem lại 30 ngày, nhận cảnh báo, đóng cảnh báo\./),
    ).toBeInTheDocument();
    expect(notice.getByText(/Em trực buổi tối/)).toBeInTheDocument();

    await user.click(notice.getByRole('button', { name: 'Xem và cấp quyền' }));
    const form = within(screen.getByRole('form', { name: 'Cấp quyền cho Chị Hoa' }));
    expect(form.getByRole('checkbox', { name: 'Nhận cảnh báo' })).toBeChecked();
    expect(form.getByRole('checkbox', { name: 'Đóng cảnh báo' })).toBeChecked();
    expect(form.getByRole('checkbox', { name: 'Nhận hỗ trợ' })).not.toBeChecked();
    expect(form.getByLabelText('Xem được mấy ngày gần nhất')).toHaveValue(30);
    expect(bodies).toHaveLength(0);

    await user.click(form.getByRole('checkbox', { name: 'Đóng cảnh báo' }));
    await user.click(form.getByRole('button', { name: 'Lưu quyền' }));
    expect(await screen.findByText('Đã lưu quyền mới.')).toBeInTheDocument();
    expect(bodies).toEqual([
      {
        decision: 'approve',
        permissions: { ...LIMITED, historyDays: 30, canReceiveAlerts: true },
      },
    ]);
    expect(screen.queryByRole('group', { name: 'Yêu cầu của Chị Hoa' })).not.toBeInTheDocument();
  });

  it('từ chối: báo rõ quyền giữ nguyên', async () => {
    const bodies: unknown[] = [];
    const user = userEvent.setup();
    renderApp(PATH, handler(bodies));
    await user.click(await screen.findByRole('button', { name: 'Từ chối' }, { timeout: 5000 }));
    expect(await screen.findByText(/Đã từ chối\. Chị Hoa sẽ được báo/)).toBeInTheDocument();
    expect(bodies).toEqual([{ decision: 'decline' }]);
  });
});

describe('Yêu cầu xin thêm quyền — phía người thân', () => {
  const CAREGIVER_SUBJECT = {
    ...SUBJECT,
    ownerUserId: '9f8d7a6b-5c4d-4e3f-8a9b-0c1d2e3f4a5b',
    role: 'caregiver',
    permissions: LIMITED,
    sharedFrom: '2026-11-12T00:00:00.000Z',
  };
  function handler(calls: unknown[], initial: object[] = [], reject = false): FetchHandler {
    let items = initial;
    return (url, init) => {
      const u = String(url);
      if (u.endsWith('/me')) return mockResponse(SESSION);
      if (u.endsWith('/subjects')) return mockResponse({ items: [CAREGIVER_SUBJECT] });
      if (u.includes('/permission-requests')) {
        if (init?.method === 'POST') {
          const body = JSON.parse(String(init.body)) as { ask: object; note?: string };
          calls.push(body);
          if (reject) return mockResponse(errorEnvelope('Mỗi ngày chỉ gửi được 3 yêu cầu.', 'RATE_LIMITED'), 429);
          items = [{ ...REQUEST, ask: body.ask, note: body.note ?? null }];
          return mockResponse(items[0], 201);
        }
        if (init?.method === 'DELETE') {
          calls.push(u);
          items = [{ ...REQUEST, status: 'withdrawn', decidedAt: '2026-11-15T01:00:00.000Z' }];
          return mockResponse(undefined, 204);
        }
        return mockResponse({ items });
      }
      return mockResponse({ items: [], unreadCount: 0, nextCursor: null });
    };
  }

  it('chỉ liệt kê quyền còn thiếu, tự kèm quyền gốc, gửi xong thì chờ và rút lại được', async () => {
    const calls: unknown[] = [];
    const user = userEvent.setup();
    renderApp(PATH, handler(calls));
    await screen.findByRole('heading', { name: 'Xin thêm quyền' }, { timeout: 5000 });
    // Đã xem được số đo nên không có ô xin số đo.
    expect(screen.queryByRole('checkbox', { name: 'Xem số đo và lịch sử' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }));
    expect(screen.getByText(/Chọn ít nhất một quyền/)).toBeInTheDocument();
    expect(calls).toHaveLength(0);

    await user.click(screen.getByRole('checkbox', { name: 'Nhận hỗ trợ' }));
    const alerts = screen.getByRole('checkbox', { name: 'Nhận cảnh báo ngã và SOS' });
    expect(alerts).toBeChecked();
    await user.click(alerts);
    expect(screen.getByRole('checkbox', { name: 'Nhận hỗ trợ' })).not.toBeChecked();
    await user.click(alerts);
    await user.type(screen.getByLabelText(/Lời nhắn/), 'Con trực đêm');
    await user.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }));

    expect(await screen.findByText('Đang chờ người quản lý trả lời')).toBeInTheDocument();
    expect(calls).toEqual([{ ask: { canReceiveAlerts: true }, note: 'Con trực đêm' }]);
    expect(screen.queryByRole('button', { name: 'Gửi yêu cầu' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Rút lại yêu cầu' }));
    expect(await screen.findByRole('button', { name: 'Gửi yêu cầu' })).toBeInTheDocument();
    expect(calls).toHaveLength(2);
  });

  it('thấy ngay đang có gì, thiếu gì; xin xem số đo lâu hơn bằng cách chọn', async () => {
    const calls: unknown[] = [];
    const user = userEvent.setup();
    renderApp(PATH, handler(calls));
    const mine = (await screen.findByRole('heading', { name: /, bạn được$/ }, { timeout: 5000 })).closest('section')!;
    const row = (label: string) => within(mine).getByText(label).closest('li')!;
    expect(row('Xem số đo')).toHaveTextContent(`${LIMITED.historyDays} ngày gần nhất`);
    expect(row('Đóng cảnh báo')).toHaveTextContent('Chưa có');

    await user.selectOptions(await screen.findByLabelText('Xem lại số đo'), '3 tháng');
    await user.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }));
    await waitFor(() => expect(calls).toEqual([{ ask: { historyDays: 90 } }]));
  });

  it('bị từ chối gần nhất và quá số lần: nói rõ, giữ nguyên những gì đã chọn', async () => {
    const calls: unknown[] = [];
    const user = userEvent.setup();
    renderApp(
      PATH,
      handler(calls, [{ ...REQUEST, status: 'declined', decidedAt: '2026-11-15T01:00:00.000Z' }], true),
    );
    expect(
      await screen.findByText('Người quản lý chưa đồng ý yêu cầu gần nhất', {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    const ai = screen.getByRole('checkbox', { name: 'Hỏi trợ lý' });
    await user.click(ai);
    await user.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }));
    expect(await screen.findByText('Mỗi ngày chỉ gửi được 3 yêu cầu.')).toBeInTheDocument();
    await waitFor(() => expect(ai).toBeChecked());
  });
});
