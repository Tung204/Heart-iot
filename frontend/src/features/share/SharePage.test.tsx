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

/**
 * P1-2/P2-6 (QA v2): trang chia sẻ phải nói rõ phạm vi dữ liệu và có công tắc
 * riêng cho số đo/lịch sử. Mặc định bật (tương thích hành vi cũ); tắt thì payload
 * gửi `canViewMeasurements:false`, ô “Số ngày lịch sử” bị vô hiệu hóa.
 */

const CAREGIVER = {
  id: '4f5d6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b',
  email: 'chi.hoa@example.test',
  displayName: 'Chị Hoa',
  role: 'user',
  status: 'active',
  createdAt: '2026-11-10T00:00:00.000Z',
};

const CARE_LINK = {
  id: '5f6d7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
  subjectId: SUBJECT.id,
  caregiver: CAREGIVER,
  permissions: {
    historyDays: 30,
    canReceiveAlerts: true,
    canAcknowledge: true,
    canResolve: false,
    canViewAi: false,
    canViewMeasurements: false,
  },
  status: 'active',
  sharedFrom: '2026-11-12T00:00:00.000Z',
  acceptedAt: '2026-11-12T00:00:00.000Z',
  revokedAt: null,
};

const SHARE_PATH = `/app/subjects/${SUBJECT.id}/share`;

const CAREGIVER_SUBJECT = {
  ...SUBJECT,
  ownerUserId: '9f8d7a6b-5c4d-4e3f-8a9b-0c1d2e3f4a5b',
  role: 'caregiver',
  permissions: { ...SUBJECT.permissions, canResolve: false, canViewAi: false },
};

/** Mở form mời: form không tự bật để không đẩy lời mời đã gửi xuống dưới. */
async function openInviteForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Mời người thân' }));
  await screen.findByLabelText(/Email người được mời/);
}

function shareHandler(onCreate: (body: unknown) => void): FetchHandler {
  return (url, init) => {
    const u = String(url);
    const method = init?.method ?? 'GET';
    if (u.endsWith('/me')) return mockResponse(SESSION);
    if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
    if (u.includes('/emergency-contacts')) return mockResponse({ items: [] });
    if (u.includes('/care-links')) return mockResponse({ items: [CARE_LINK] });
    if (u.includes('/invitations') && method === 'POST') {
      const body = JSON.parse(String(init?.body)) as {
        email: string;
        permissions: Record<string, unknown>;
      };
      onCreate(body);
      return mockResponse(
        {
          invitation: {
            id: '6f7d8a9b-0c1d-4e2f-9a3b-4c5d6e7f8a9b',
            subjectId: SUBJECT.id,
            email: body.email,
            permissions: body.permissions,
            status: 'pending',
            createdAt: '2026-11-15T00:00:00.000Z',
            expiresAt: '2026-11-18T00:00:00.000Z',
            acceptedAt: null,
            revokedAt: null,
          },
          token: 'x'.repeat(40),
          acceptUrl: `http://localhost:5173/invite/${'x'.repeat(40)}`,
        },
        201,
      );
    }
    if (u.includes('/invitations')) return mockResponse({ items: [] });
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
}

describe('SharePage — quyền xem số đo tách khỏi quyền nhận cảnh báo', () => {
  it('mặc định bật; tắt thì vô hiệu hóa số ngày lịch sử và gửi canViewMeasurements:false', async () => {
    const bodies: unknown[] = [];
    const user = userEvent.setup();
    renderApp(SHARE_PATH, shareHandler((body) => bodies.push(body)));

    await openInviteForm(user);
    expect(screen.getByRole('radio', { name: /^Cùng chăm sóc/ })).toBeChecked();
    await user.click(screen.getByText('Chọn từng quyền'));
    const measureCheckbox = await screen.findByRole(
      'checkbox',
      { name: 'Xem số đo' },
      { timeout: 5000 },
    );
    expect(measureCheckbox).toBeChecked();
    // Hint nói rõ phạm vi dữ liệu, gồm CSV — không chỉ email/hạn lời mời.
    expect(
      screen.getByText(/không thấy nhịp tim, bước chân/),
    ).toBeInTheDocument();

    const historyDays = screen.getByLabelText('Xem được mấy ngày gần nhất') as HTMLInputElement;
    expect(historyDays).toBeEnabled();

    await user.click(measureCheckbox);
    expect(measureCheckbox).not.toBeChecked();
    expect(historyDays).toBeDisabled();
    expect(
      screen.getByText('Cần bật xem số đo.'),
    ).toBeInTheDocument();
    // Tóm tắt AI đọc dữ liệu đo → không cho bật khi quyền số đo đang tắt.
    expect(screen.getByRole('checkbox', { name: /Hỏi trợ lý/ })).toBeDisabled();

    await user.type(screen.getByLabelText(/Email người được mời/), 'chi.hoa@example.test');
    await user.click(screen.getByRole('button', { name: 'Tạo lời mời' }));

    await waitFor(() => expect(bodies).toHaveLength(1), { timeout: 5000 });
    expect(bodies[0]).toMatchObject({
      email: 'chi.hoa@example.test',
      permissions: { canViewMeasurements: false, canViewAi: false },
    });
    expect(
      await screen.findByRole('heading', { name: /^Gửi lời mời/ }, { timeout: 5000 }),
    ).toBeInTheDocument();
  });

  it('danh sách người nhận hiển thị quyền số đo hiện tại', async () => {
    renderApp(SHARE_PATH, shareHandler(() => undefined));

    const meta = await screen.findAllByText(/không xem số đo/, {}, { timeout: 5000 });
    expect(meta.length).toBeGreaterThan(0);
    // Không báo “xem 30 ngày lịch sử” khi quyền số đo đang tắt.
    expect(screen.queryByText(/xem số đo 30 ngày/)).not.toBeInTheDocument();
  });

  it('người thân (không phải owner) không gọi API invitations/care-links', async () => {
    const calls: string[] = [];
    const handler: FetchHandler = (url, init) => {
      const u = String(url);
      calls.push(`${init?.method ?? 'GET'} ${u}`);
      if (u.endsWith('/me')) return mockResponse(SESSION);
      if (u.endsWith('/subjects')) return mockResponse({ items: [CAREGIVER_SUBJECT] });
      if (u.includes('/emergency-contacts')) return mockResponse({ items: [] });
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    };
    renderApp(`/app/subjects/${CAREGIVER_SUBJECT.id}/share`, handler);

    expect(
      await screen.findByRole('heading', { name: /, bạn được$/ }, { timeout: 5000 }),
    ).toBeInTheDocument();
    await waitFor(() => expect(calls.some((call) => call.endsWith('/subjects'))).toBe(true));
    expect(calls.filter((call) => call.includes('/invitations'))).toHaveLength(0);
    expect(calls.filter((call) => call.includes('/care-links'))).toHaveLength(0);
    expect(calls.filter((call) => call.includes('/emergency-contacts'))).toHaveLength(0);
  });

  it('token lời mời chỉ hiện một lần: ẩn là mất khỏi DOM, không xem lại được', async () => {
    const user = userEvent.setup();
    renderApp(SHARE_PATH, shareHandler(() => undefined));

    await openInviteForm(user);
    await user.type(screen.getByLabelText(/Email người được mời/), 'chi.hoa@example.test');
    await user.click(screen.getByRole('button', { name: 'Tạo lời mời' }));

    const token = 'x'.repeat(40);
    await waitFor(() =>
      expect(document.querySelector('.share-created__url')?.textContent ?? '').toContain(token),
    );
    expect(
      screen.getByText(/Chỉ hiện một lần/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Đã gửi, ẩn đi' }));
    expect(document.querySelector('.share-created__url')).toBeNull();
    expect(document.querySelector('.share-created__url')).toBeNull();
  });
});

describe('SharePage — sửa quyền tại chỗ', () => {
  function editHandler(patches: unknown[], respond?: () => Response): FetchHandler {
    const base = shareHandler(() => undefined);
    let link: object = { ...CARE_LINK, permissions: { ...CARE_LINK.permissions, canViewMeasurements: true } };
    return (url, init) => {
      const u = String(url);
      if (!u.includes('/care-links')) return base(url, init);
      if (init?.method !== 'PATCH') return mockResponse({ items: [link] });
      const body = JSON.parse(String(init.body)) as { permissions: object };
      patches.push({ url: u, body });
      if (respond) return respond();
      link = { ...link, permissions: body.permissions };
      return mockResponse(link);
    };
  }

  it('sửa rồi lưu: gửi đủ bộ quyền, danh sách đổi theo, focus về nút Sửa quyền', async () => {
    const patches: Array<{ url: string; body: { permissions: object } }> = [];
    const user = userEvent.setup();
    renderApp(SHARE_PATH, editHandler(patches));

    const trigger = await screen.findByRole('button', { name: 'Sửa quyền của Chị Hoa' }, { timeout: 5000 });
    await user.click(trigger);
    const form = within(screen.getByRole('form', { name: 'Sửa quyền của Chị Hoa' }));
    // Chưa đổi gì thì chưa lưu được.
    expect(form.getByRole('button', { name: 'Lưu quyền' })).toBeDisabled();
    expect(form.getByText(/vẫn không xem được dữ liệu trước/)).toBeInTheDocument();

    await user.click(form.getByRole('checkbox', { name: 'Nhận cảnh báo' }));
    expect(form.getByText(/sẽ không được báo khi có ngã hoặc SOS nữa/)).toBeInTheDocument();
    // Không nhận cảnh báo thì hai quyền xử lý cảnh báo tắt theo.
    expect(form.getByRole('checkbox', { name: 'Nhận hỗ trợ' })).not.toBeChecked();
    expect(form.getByRole('checkbox', { name: 'Nhận hỗ trợ' })).toBeDisabled();
    await user.click(form.getByRole('button', { name: 'Lưu quyền' }));

    expect(await screen.findByText('Đã lưu quyền mới.')).toBeInTheDocument();
    expect(patches).toHaveLength(1);
    expect(patches[0]!.url).toContain(`/subjects/${SUBJECT.id}/care-links/${CARE_LINK.id}`);
    expect(patches[0]!.body.permissions).toEqual({
      historyDays: 30,
      canReceiveAlerts: false,
      canAcknowledge: false,
      canResolve: false,
      canViewAi: false,
      canViewMeasurements: true,
    });
    expect(screen.getByText(/không nhận cảnh báo/)).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Sửa quyền của Chị Hoa' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('số ngày sai thì báo tại ô, không gửi; Escape đóng form', async () => {
    const patches: unknown[] = [];
    const user = userEvent.setup();
    renderApp(SHARE_PATH, editHandler(patches));
    await user.click(await screen.findByRole('button', { name: 'Sửa quyền của Chị Hoa' }, { timeout: 5000 }));
    const days = screen.getByLabelText('Xem được mấy ngày gần nhất');
    await user.clear(days);
    await user.click(screen.getByRole('button', { name: 'Lưu quyền' }));
    expect(screen.getByText('Số ngày lịch sử phải là số nguyên từ 1 đến 3650.')).toBeInTheDocument();
    expect(patches).toHaveLength(0);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('form', { name: 'Sửa quyền của Chị Hoa' })).not.toBeInTheDocument();
  });

  it('lời mời đang chờ cũng sửa được; vừa được chấp nhận thì nói rõ, không mất lỗi', async () => {
    let invitation = {
      id: '6f7d8a9b-0c1d-4e2f-9a3b-4c5d6e7f8a9b',
      subjectId: SUBJECT.id,
      email: 'em.lan@example.test',
      permissions: CARE_LINK.permissions as object,
      status: 'pending',
      createdAt: '2026-11-15T00:00:00.000Z',
      expiresAt: '2026-11-18T00:00:00.000Z',
      acceptedAt: null as string | null,
      revokedAt: null,
    };
    const old = { ...invitation, id: '7f7d8a9b-0c1d-4e2f-9a3b-4c5d6e7f8a9b', email: 'cu@example.test', status: 'expired' };
    let reject = false;
    const base = shareHandler(() => undefined);
    const user = userEvent.setup();
    renderApp(SHARE_PATH, (url, init) => {
      const u = String(url);
      if (!u.includes('/invitations')) return base(url, init);
      if (init?.method !== 'PATCH') return mockResponse({ items: [invitation, old] });
      expect(u).toContain(`/invitations/${invitation.id}`);
      if (reject) {
        invitation = { ...invitation, status: 'accepted', acceptedAt: '2026-11-16T00:00:00.000Z' };
        return mockResponse(errorEnvelope('Người này đã chấp nhận lời mời.', 'CONFLICT'), 409);
      }
      const body = JSON.parse(String(init.body)) as { permissions: object };
      invitation = { ...invitation, permissions: body.permissions };
      return mockResponse(invitation);
    });

    const name = 'Sửa quyền trong lời mời gửi em.lan@example.test';
    await user.click(await screen.findByRole('button', { name }, { timeout: 5000 }));
    // Lời mời đã hết hạn thì không có nút sửa.
    expect(screen.queryByRole('button', { name: /cu@example\.test/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Đường dẫn đã gửi vẫn dùng được/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Đóng cảnh báo' }));
    await user.click(screen.getByRole('button', { name: 'Lưu quyền' }));
    expect(await screen.findByText('Đã lưu quyền mới.')).toBeInTheDocument();
    expect(invitation.permissions).toMatchObject({ canResolve: true });

    reject = true;
    await user.click(screen.getByRole('button', { name }));
    await user.click(screen.getByRole('checkbox', { name: 'Đóng cảnh báo' }));
    await user.click(screen.getByRole('button', { name: 'Lưu quyền' }));
    expect(await screen.findByText('Người này đã chấp nhận lời mời.')).toBeInTheDocument();
    expect(screen.getByText('Đã chấp nhận')).toBeInTheDocument();
  });

  it('hủy lời mời: hỏi lại trước, xong thì ẩn luôn đường dẫn vừa tạo; muộn quá thì nói lý do', async () => {
    const calls: string[] = [];
    let items: Array<Record<string, unknown>> = [];
    let accepted = false;
    const base = shareHandler(() => undefined);
    const user = userEvent.setup();
    renderApp(SHARE_PATH, async (url, init) => {
      const u = String(url);
      if (!u.includes('/invitations')) return base(url, init);
      if (init?.method === 'POST') {
        const created = await base(url, init);
        items = [(JSON.parse(await created.text()) as { invitation: Record<string, unknown> }).invitation];
        return created;
      }
      if (init?.method === 'DELETE') {
        calls.push(u);
        const patch = accepted
          ? { status: 'accepted', acceptedAt: '2026-11-16T00:00:00.000Z' }
          : { status: 'revoked', revokedAt: '2026-11-16T00:00:00.000Z' };
        items = items.map((item) => ({ ...item, ...patch }));
        return accepted
          ? mockResponse(errorEnvelope('Người này đã chấp nhận lời mời.', 'CONFLICT'), 409)
          : mockResponse(null, 204);
      }
      return mockResponse({ items });
    });

    const create = async () => {
      await openInviteForm(user);
      await user.type(screen.getByLabelText(/Email người được mời/), 'em.lan@example.test');
      await user.click(screen.getByRole('button', { name: 'Tạo lời mời' }));
      expect(await screen.findByRole('heading', { name: /^Gửi lời mời/ })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Đã gửi, ẩn đi' }));
    };
    const name = 'Hủy lời mời gửi em.lan@example.test';
    await create();

    await user.click(await screen.findByRole('button', { name }));
    expect(screen.getByText(/mất hiệu lực ngay/)).toBeInTheDocument();
    const keep = screen.getByRole('button', { name: 'Giữ lời mời' });
    expect(keep).toHaveFocus();
    await user.click(keep);
    expect(screen.getByRole('button', { name })).toHaveFocus();
    expect(calls).toHaveLength(0);

    await user.click(screen.getByRole('button', { name }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận hủy lời mời' }));
    expect(await screen.findByText('Đã hủy lời mời. Đường dẫn đã gửi không còn dùng được.')).toBeInTheDocument();
    expect(await screen.findByText('Đã hủy')).toBeInTheDocument();
    expect(calls).toHaveLength(1);
    // Đường dẫn vừa tạo không nằm lại trên màn hình để gửi nhầm.
    expect(document.querySelector('.share-created__url')).toBeNull();
    expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();

    accepted = true;
    await create();
    await user.click(await screen.findByRole('button', { name }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận hủy lời mời' }));
    expect(await screen.findByText('Người này đã chấp nhận lời mời.')).toBeInTheDocument();
    expect(await screen.findByText('Đã chấp nhận')).toBeInTheDocument();
  }, 15_000);

  it('thu hồi quyền dùng chung bước xác nhận: Escape hủy, lỗi hiện ngay trong dòng', async () => {
    const base = shareHandler(() => undefined);
    const user = userEvent.setup();
    renderApp(SHARE_PATH, (url, init) =>
      init?.method === 'DELETE'
        ? mockResponse(errorEnvelope('Máy chủ đang bận.', 'INTERNAL'), 500)
        : base(url, init),
    );
    const name = 'Thu hồi quyền của Chị Hoa';
    await user.click(await screen.findByRole('button', { name }, { timeout: 5000 }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name })).toHaveFocus();
    await user.click(screen.getByRole('button', { name }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận thu hồi' }));
    const row = screen.getByText('Chị Hoa', { selector: '.people-row__name' }).closest('li')!;
    expect(await within(row).findByRole('alert')).toHaveTextContent('Máy chủ đang bận.');
  });

  it('máy chủ từ chối thì giữ form và nói lý do', async () => {
    const user = userEvent.setup();
    renderApp(
      SHARE_PATH,
      editHandler([], () =>
        mockResponse(errorEnvelope('Không tìm thấy liên kết chia sẻ đang hiệu lực.', 'NOT_FOUND'), 404),
      ),
    );
    await user.click(await screen.findByRole('button', { name: 'Sửa quyền của Chị Hoa' }, { timeout: 5000 }));
    await user.click(screen.getByRole('checkbox', { name: 'Đóng cảnh báo' }));
    await user.click(screen.getByRole('button', { name: 'Lưu quyền' }));
    expect(await screen.findByText('Chưa lưu được quyền')).toBeInTheDocument();
    expect(screen.getByText('Không tìm thấy liên kết chia sẻ đang hiệu lực.')).toBeInTheDocument();
  });
});
