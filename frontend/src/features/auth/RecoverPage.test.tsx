import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  errorEnvelope,
  me401Response,
  mockResponse,
  renderApp,
  renderPage,
  SESSION,
  USER,
  type FetchHandler,
} from '../../test/utils';
import { SettingsPage } from '../settings/SettingsPage';

const CODE = '0123 4567 8901 2345 6789';
const NEW_CODE = '9876 5432 1098 7654 3210';
const CREATED_AT = '2026-12-28T03:00:00.000Z';
const NEXT = '/invite/token-hop-le-day-du-ky-tu';

const pathOf = (url: unknown) => String(url).replace('/api/v1', '');
const bodyOf = (init?: RequestInit) => JSON.parse(String(init?.body)) as unknown;

async function fillRecover(user: ReturnType<typeof userEvent.setup>, code = CODE) {
  await user.type(await screen.findByLabelText(/^Email/), 'con@example.com');
  await user.type(screen.getByLabelText(/^Mã khôi phục/), code);
  await user.type(screen.getByLabelText(/^Mật khẩu mới/), 'mat-khau-dat-lai');
  await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
}

describe('Quên mật khẩu bằng mã khôi phục', () => {
  it('trang đăng nhập có lối vào, giữ next', async () => {
    renderApp(`/login?next=${encodeURIComponent(NEXT)}`, () => me401Response());
    expect(await screen.findByRole('link', { name: 'Quên mật khẩu?' })).toHaveAttribute(
      'href',
      `/recover?next=${encodeURIComponent(NEXT)}`,
    );
  });

  it('mang email đã gõ ở Đăng nhập sang, không đưa lên URL', async () => {
    renderApp('/login', () => me401Response());
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/^Email/), 'con@example.com');
    await user.click(screen.getByRole('link', { name: 'Quên mật khẩu?' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Quên mật khẩu' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Email/)).toHaveValue('con@example.com');
  });

  it('bỏ trống hoặc mã thiếu số: báo tại ô, không gọi API', async () => {
    const { fetchMock } = renderApp('/recover', () => me401Response());
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Đổi mật khẩu' }));
    expect(await screen.findByText('Vui lòng nhập email.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập mã khôi phục.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Email/)).toHaveFocus();

    await fillRecover(user, '1234 5678');
    expect(await screen.findByText('Mã khôi phục gồm đúng 20 chữ số.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Mã khôi phục/)).toHaveFocus();
    expect(fetchMock.mock.calls.filter(([url]) => pathOf(url) === '/auth/recover')).toHaveLength(0);
  });

  it('sai mã: báo rõ, giữ nguyên chữ đã nhập', async () => {
    renderApp('/recover', (url) =>
      pathOf(url) === '/auth/recover'
        ? mockResponse(errorEnvelope('Email hoặc mã khôi phục không đúng.', 'VALIDATION_FAILED'), 400)
        : me401Response(),
    );
    await fillRecover(userEvent.setup(), CODE.replace(/ /g, ''));
    expect(await screen.findByText('Email hoặc mã khôi phục không đúng.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Mã khôi phục/)).toHaveValue(CODE);
  });

  it('đúng mã: giữ người dùng ở màn mã mới tới khi họ nói đã cất', async () => {
    let sent: unknown;
    const { fetchMock } = renderApp(`/recover?next=${encodeURIComponent(NEXT)}`, (url, init) => {
      if (pathOf(url) === '/auth/recover') {
        sent = bodyOf(init);
        return mockResponse({ ...SESSION, recoveryCode: { code: NEW_CODE, createdAt: CREATED_AT } });
      }
      return me401Response();
    });
    const user = userEvent.setup();
    await fillRecover(user);

    expect(await screen.findByRole('heading', { level: 1, name: 'Đã đổi mật khẩu' })).toBeInTheDocument();
    expect(screen.getByText(NEW_CODE)).toHaveFocus();
    expect(sent).toEqual({ email: 'con@example.com', code: CODE, newPassword: 'mat-khau-dat-lai' });
    expect(fetchMock.mock.calls.some(([url]) => pathOf(url).startsWith('/invitations'))).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Tôi đã cất mã' }));
    await waitFor(() => expect(screen.queryByText(NEW_CODE)).toBeNull());
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => pathOf(url).startsWith('/invitations'))).toBe(true),
    );
  });
});

describe('Vào phiên mới', () => {
  it('đặt lại mật khẩu trên máy còn dữ liệu của tài khoản trước: dữ liệu cũ bị xóa', async () => {
    const { queryClient } = renderApp('/recover', (url) =>
      pathOf(url) === '/auth/recover'
        ? mockResponse({ ...SESSION, recoveryCode: { code: NEW_CODE, createdAt: CREATED_AT } })
        : me401Response(),
    );
    queryClient.setQueryData(['subjects'], { items: [{ displayName: 'Hồ sơ người trước' }] });
    const user = userEvent.setup();
    await fillRecover(user);
    await screen.findByText(NEW_CODE);
    expect(queryClient.getQueryData(['subjects'])).toBeUndefined();
    expect(queryClient.getQueryData(['auth', 'me'])).toEqual({ user: SESSION.user });
  });
});

describe('Mã khôi phục khi đăng ký', () => {
  async function submitRegister(recovery: () => Response) {
    const calls: Array<{ path: string; body: unknown }> = [];
    renderApp('/register', (url, init) => {
      const path = pathOf(url);
      if (init?.method === 'POST') calls.push({ path, body: bodyOf(init) });
      if (path === '/auth/register') return mockResponse(SESSION, 201);
      if (path === '/me/recovery-code') return recovery();
      if (path === '/me') return me401Response();
      return mockResponse({ items: [] });
    });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/^Tên của bạn/), 'Ngọc');
    await user.type(screen.getByLabelText(/^Email/), 'con@example.com');
    await user.type(screen.getByLabelText(/^Mật khẩu/), 'mat-khau-du-dai');
    await user.type(screen.getByLabelText(/^Nhập lại mật khẩu/), 'mat-khau-du-dai');
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));
    return { user, calls };
  }

  it('hiện mã một lần rồi mới vào ứng dụng', async () => {
    const { user, calls } = await submitRegister(() =>
      mockResponse({ code: CODE, createdAt: CREATED_AT }),
    );
    expect(await screen.findByText(CODE)).toBeInTheDocument();
    expect(calls.map((call) => call.path)).toEqual(['/auth/register', '/me/recovery-code']);
    expect(calls[1]?.body).toEqual({ currentPassword: 'mat-khau-du-dai' });
    await user.click(screen.getByRole('button', { name: 'Tôi đã cất mã' }));
    await waitFor(() => expect(screen.queryByText(CODE)).toBeNull());
  });

  it('không lấy được mã thì vẫn vào ứng dụng, không báo đăng ký hỏng', async () => {
    await submitRegister(() => mockResponse(errorEnvelope('Lỗi.', 'INTERNAL'), 500));
    await waitFor(() =>
      expect(screen.queryByRole('heading', { level: 1, name: 'Tạo tài khoản' })).toBeNull(),
    );
    expect(screen.queryByText('Không tạo được tài khoản')).toBeNull();
  });
});

describe('Mã khôi phục trong Tài khoản', () => {
  function handler(createdAt: string | null, onCreate: () => Response): FetchHandler {
    return (url, init) => {
      const path = pathOf(url);
      if (path === '/me/recovery-code') {
        return init?.method === 'POST' ? onCreate() : mockResponse({ createdAt });
      }
      if (path === '/me') return mockResponse({ user: USER });
      if (path === '/me/sessions') return mockResponse({ items: [] });
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    };
  }

  it('chưa có mã: cảnh báo, nhập mật khẩu thì hiện mã; đóng lại là mã biến mất', async () => {
    renderPage(
      <SettingsPage />,
      handler(null, () => mockResponse({ code: CODE, createdAt: CREATED_AT })),
    );
    const user = userEvent.setup();
    expect(await screen.findByText(/^Chưa có\. Quên mật khẩu/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tạo mã khôi phục' }));
    const password = screen.getByLabelText(/^Nhập mật khẩu để tạo mã/);
    expect(password).toHaveFocus();
    await user.type(password, 'mat-khau-du-dai');
    await user.click(screen.getByRole('button', { name: 'Tạo mã' }));

    expect(await screen.findByText(CODE)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tôi đã cất mã' }));
    expect(screen.queryByText(CODE)).toBeNull();
    expect(screen.getByText(/^Đã tạo/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tạo mã khôi phục mới' })).toBeInTheDocument();
  });

  it('đổi mật khẩu: hiện mã mới tới khi nói đã cất; mã vừa tạo trước đó biến mất', async () => {
    const calls: Array<{ path: string; body: unknown }> = [];
    let codes = 0;
    renderPage(<SettingsPage />, (url, init) => {
      const path = pathOf(url);
      if (init?.method === 'POST') calls.push({ path, body: bodyOf(init) });
      if (path === '/me/password') return mockResponse(undefined, 204);
      return handler(null, () => {
        codes += 1;
        return codes === 1
          ? mockResponse({ code: CODE, createdAt: CREATED_AT })
          : mockResponse({ code: NEW_CODE, createdAt: '2026-12-28T04:00:00.000Z' });
      })(url, init);
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Tạo mã khôi phục' }));
    await user.type(screen.getByLabelText(/^Nhập mật khẩu để tạo mã/), 'mat-khau-du-dai');
    await user.click(screen.getByRole('button', { name: 'Tạo mã' }));
    await screen.findByText(CODE);

    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    await user.type(screen.getByLabelText(/^Mật khẩu hiện tại/), 'mat-khau-du-dai');
    await user.type(screen.getByLabelText(/^Mật khẩu mới/), 'mat-khau-moi-456');
    await user.type(screen.getByLabelText(/^Nhập lại mật khẩu mới/), 'mat-khau-moi-456');
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));

    expect(await screen.findByText(NEW_CODE)).toHaveFocus();
    expect(screen.queryByText(CODE)).toBeNull();
    expect(calls.slice(1)).toEqual([
      {
        path: '/me/password',
        body: { currentPassword: 'mat-khau-du-dai', newPassword: 'mat-khau-moi-456' },
      },
      { path: '/me/recovery-code', body: { currentPassword: 'mat-khau-moi-456' } },
    ]);
    await user.click(screen.getByRole('button', { name: 'Tôi đã cất mã' }));
    expect(screen.queryByText(NEW_CODE)).toBeNull();
    expect(screen.getByText('Đã đổi mật khẩu')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Mật khẩu hiện tại/)).not.toBeInTheDocument();
  });

  it('đổi mật khẩu xong mà không lấy được mã: vẫn báo đã đổi và nhắc chưa có mã', async () => {
    renderPage(<SettingsPage />, (url, init) =>
      pathOf(url) === '/me/password'
        ? mockResponse(undefined, 204)
        : handler(CREATED_AT, () => mockResponse(errorEnvelope('Lỗi.', 'INTERNAL'), 500))(url, init),
    );
    const user = userEvent.setup();
    await screen.findByText(/^Đã tạo/);
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    await user.type(screen.getByLabelText(/^Mật khẩu hiện tại/), 'mat-khau-du-dai');
    await user.type(screen.getByLabelText(/^Mật khẩu mới/), 'mat-khau-moi-456');
    await user.type(screen.getByLabelText(/^Nhập lại mật khẩu mới/), 'mat-khau-moi-456');
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    expect(await screen.findByText('Đã đổi mật khẩu')).toBeInTheDocument();
    expect(screen.getByText(/^Chưa có\. Quên mật khẩu/)).toBeInTheDocument();
  });

  it('sai mật khẩu: báo tại ô, không hiện mã', async () => {
    renderPage(
      <SettingsPage />,
      handler(CREATED_AT, () =>
        mockResponse(errorEnvelope('Mật khẩu hiện tại không đúng.', 'VALIDATION_FAILED'), 400),
      ),
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Tạo mã khôi phục mới' }));
    await user.type(screen.getByLabelText(/^Nhập mật khẩu để tạo mã/), 'sai');
    await user.click(screen.getByRole('button', { name: 'Tạo mã' }));
    expect(await screen.findByText('Mật khẩu hiện tại không đúng.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Nhập mật khẩu để tạo mã/)).toHaveValue('sai');
  });

  it('không chép được thì nói rõ để người dùng ghi tay', async () => {
    renderPage(
      <SettingsPage />,
      handler(null, () => mockResponse({ code: CODE, createdAt: CREATED_AT })),
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Tạo mã khôi phục' }));
    await user.type(screen.getByLabelText(/^Nhập mật khẩu để tạo mã/), 'mat-khau-du-dai');
    await user.click(screen.getByRole('button', { name: 'Tạo mã' }));
    await screen.findByText(CODE);
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    await user.click(screen.getByRole('button', { name: 'Chép mã' }));
    expect(await screen.findByText(/Không chép được/)).toBeInTheDocument();
  });
});
