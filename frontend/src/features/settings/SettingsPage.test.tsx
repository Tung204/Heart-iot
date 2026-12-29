import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsPage } from './SettingsPage';
import { errorEnvelope, mockResponse, renderPage, USER, type FetchHandler } from '../../test/utils';

const CURRENT_SESSION = {
  id: '1f4d2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b',
  createdAt: '2026-11-15T09:00:00.000Z',
  expiresAt: '2026-11-22T09:00:00.000Z',
  current: true,
  device: 'Chrome trên Windows',
};

const OTHER_SESSION = {
  id: '2f4d2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5c',
  createdAt: '2026-11-14T08:30:00.000Z',
  expiresAt: '2026-11-21T08:30:00.000Z',
  current: false,
  device: 'Safari trên iPhone',
};

type RecordedCall = { path: string; method: string; body: unknown };

/**
 * API giả cho toàn bộ trang cài đặt. `revoked` mô phỏng server đã thu hồi phiên
 * khác để lần tải danh sách tiếp theo phản ánh trạng thái mới.
 */
function createHandler() {
  const calls: RecordedCall[] = [];
  let revoked = false;

  const handler: FetchHandler = (url, init) => {
    const method = init?.method ?? 'GET';
    const body =
      typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    const path = url.replace('/api/v1', '');
    calls.push({ path, method, body });

    if (path === '/me' && method === 'GET') return mockResponse({ user: USER });
    if (path === '/me' && method === 'PATCH') {
      const input = body as { displayName: string };
      return mockResponse({ user: { ...USER, displayName: input.displayName } });
    }
    if (path === '/me/sessions' && method === 'GET') {
      return mockResponse({ items: revoked ? [CURRENT_SESSION] : [OTHER_SESSION, CURRENT_SESSION] });
    }
    if (path === '/me/password' && method === 'POST') return mockResponse(undefined, 204);
    if (path === `/me/sessions/${OTHER_SESSION.id}` && method === 'DELETE') {
      revoked = true;
      return mockResponse(undefined, 204);
    }
    if (path === '/me/sessions/revoke-others' && method === 'POST') {
      revoked = true;
      return mockResponse(undefined, 204);
    }
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };

  return { handler, calls };
}

async function renderSettings() {
  const { handler, calls } = createHandler();
  const utils = renderPage(<SettingsPage />, handler);
  await screen.findByRole('list', { name: 'Các máy đang đăng nhập' });
  return { ...utils, calls };
}

describe('SettingsPage — cài đặt tài khoản', () => {
  it('hiển thị 3 phần Tên của bạn/Mật khẩu/Phiên đăng nhập với danh sách phiên có nhãn truy cập', async () => {
    await renderSettings();

    // H1 “Tài khoản” + ba section đúng thứ tự: tên của bạn → mật khẩu → phiên.
    expect(screen.getByRole('heading', { level: 1, name: 'Tài khoản' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tên của bạn' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Mật khẩu' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Máy đang đăng nhập' })).toBeInTheDocument();

    const list = await screen.findByRole('list', { name: 'Các máy đang đăng nhập' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText('Máy này')).toBeInTheDocument();
    // Nhận ra máy lạ bằng tên; máy đang dùng luôn đứng đầu dù máy chủ trả sau.
    expect(within(list).getByText('Safari trên iPhone')).toBeInTheDocument();
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('Chrome trên Windows');

    // Chỉ phiên khác mới có nút thu hồi.
    expect(within(list).getAllByRole('button', { name: /^Đăng xuất/ })).toHaveLength(1);
    expect(
      within(list).getByRole('button', { name: /Đăng xuất Safari trên iPhone đăng nhập lúc/ }),
    ).toBeInTheDocument();
  });

  it('form gập sẵn; mở ra có nhãn, mô tả và con trỏ ở ô đầu; Hủy thì đóng và về lại nút', async () => {
    await renderSettings();
    const user = userEvent.setup();
    expect(screen.queryByLabelText(/^Tên hiển thị/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Mật khẩu hiện tại/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sửa tên của bạn' }));
    expect(screen.getByLabelText(/^Tên hiển thị/)).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sửa tên của bạn' })).toHaveFocus());

    await user.click(screen.getByRole('button', { name: 'Sửa tên của bạn' }));
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    expect(screen.getByLabelText(/^Mật khẩu hiện tại/)).toHaveFocus();

    expect(screen.getByLabelText(/^Tên hiển thị/)).toHaveAccessibleDescription(
      'Cả nhà thấy tên này.',
    );
    expect(screen.getByLabelText(/^Mật khẩu hiện tại/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Mật khẩu mới/)).toHaveAccessibleDescription(
      /Tối thiểu 10 ký tự/,
    );
    expect(screen.getByLabelText(/^Nhập lại mật khẩu mới/)).toBeInTheDocument();

    const currentRow = screen
      .getByText('Máy này')
      .closest('li') as HTMLElement;
    expect(within(currentRow).queryByRole('button')).not.toBeInTheDocument();
  });

  it('tên hiển thị rỗng → lỗi tại chỗ, không gọi PATCH', async () => {
    const { calls } = await renderSettings();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Sửa tên của bạn' }));
    const input = screen.getByLabelText(/^Tên hiển thị/);
    await user.clear(input);
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Vui lòng nhập tên hiển thị.')).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(calls.filter((call) => call.method === 'PATCH')).toHaveLength(0);
  });

  it('mật khẩu mới quá ngắn hoặc nhập lại không khớp → lỗi tại chỗ, không gọi API', async () => {
    const { calls } = await renderSettings();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    await user.type(screen.getByLabelText(/^Mật khẩu hiện tại/), 'mat-khau-demo-123');
    await user.type(screen.getByLabelText(/^Mật khẩu mới/), 'ngan');
    await user.type(screen.getByLabelText(/^Nhập lại mật khẩu mới/), 'ngan');
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));

    expect(await screen.findByText('Mật khẩu mới cần ít nhất 10 ký tự.')).toBeInTheDocument();
    expect(calls.filter((call) => call.path === '/me/password')).toHaveLength(0);

    await user.clear(screen.getByLabelText(/^Mật khẩu mới/));
    await user.type(screen.getByLabelText(/^Mật khẩu mới/), 'mat-khau-moi-456');
    await user.clear(screen.getByLabelText(/^Nhập lại mật khẩu mới/));
    await user.type(screen.getByLabelText(/^Nhập lại mật khẩu mới/), 'mat-khau-moi-457');
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));

    expect(await screen.findByText('Mật khẩu nhập lại không khớp.')).toBeInTheDocument();
    expect(calls.filter((call) => call.path === '/me/password')).toHaveLength(0);
  });

  it('đổi tên thành công → gọi PATCH đúng body và hiện thông báo', async () => {
    const { calls } = await renderSettings();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Sửa tên của bạn' }));
    const input = screen.getByLabelText(/^Tên hiển thị/);
    await user.clear(input);
    await user.type(input, 'Bà Ngọc Mới');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Đã lưu tên hiển thị.')).toBeInTheDocument();
    const patch = calls.find((call) => call.method === 'PATCH');
    expect(patch?.path).toBe('/me');
    expect(patch?.body).toEqual({ displayName: 'Bà Ngọc Mới' });
    expect(screen.queryByLabelText(/^Tên hiển thị/)).not.toBeInTheDocument();
  });

  it('đổi mật khẩu thành công → gọi POST đúng body, không đăng xuất', async () => {
    const { calls } = await renderSettings();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    await user.type(screen.getByLabelText(/^Mật khẩu hiện tại/), 'mat-khau-demo-123');
    await user.type(screen.getByLabelText(/^Mật khẩu mới/), 'mat-khau-moi-456');
    await user.type(screen.getByLabelText(/^Nhập lại mật khẩu mới/), 'mat-khau-moi-456');
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));

    expect(await screen.findByText('Đã đổi mật khẩu')).toBeInTheDocument();
    const post = calls.find((call) => call.path === '/me/password');
    expect(post?.method).toBe('POST');
    expect(post?.body).toEqual({
      currentPassword: 'mat-khau-demo-123',
      newPassword: 'mat-khau-moi-456',
    });
    expect(calls.some((call) => call.path === '/auth/logout')).toBe(false);
    // Mở lại thì ô trống, mật khẩu cũ không nằm lại trên màn.
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    expect(screen.getByLabelText(/^Mật khẩu hiện tại/)).toHaveValue('');
  });

  it('lỗi từ server → gắn lỗi tại trường/banner, không làm mất dữ liệu đã nhập', async () => {
    const handler: FetchHandler = (url, init) => {
      const method = init?.method ?? 'GET';
      const path = url.replace('/api/v1', '');
      if (path === '/me' && method === 'GET') return mockResponse({ user: USER });
      if (path === '/me/sessions') return mockResponse({ items: [CURRENT_SESSION] });
      if (path === '/me' && method === 'PATCH') {
        return mockResponse(
          {
            code: 'VALIDATION_FAILED',
            message: 'Dữ liệu gửi lên không hợp lệ.',
            requestId: 'req-422',
            details: [{ path: 'displayName', message: 'Tên hiển thị chưa hợp lệ.' }],
          },
          422,
        );
      }
      if (path === '/me/password') {
        return mockResponse(
          errorEnvelope('Mật khẩu hiện tại không đúng.', 'VALIDATION_FAILED'),
          400,
        );
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    };
    renderPage(<SettingsPage />, handler);
    await screen.findByRole('list', { name: 'Các máy đang đăng nhập' });
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Sửa tên của bạn' }));
    const input = screen.getByLabelText(/^Tên hiển thị/);
    await user.clear(input);
    await user.type(input, 'Tên khác');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Tên hiển thị chưa hợp lệ.')).toBeInTheDocument();
    expect(input).toHaveValue('Tên khác');

    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    await user.type(screen.getByLabelText(/^Mật khẩu hiện tại/), 'sai-mat-khau');
    await user.type(screen.getByLabelText(/^Mật khẩu mới/), 'mat-khau-moi-456');
    await user.type(screen.getByLabelText(/^Nhập lại mật khẩu mới/), 'mat-khau-moi-456');
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));

    expect(await screen.findByText('Mật khẩu hiện tại không đúng.')).toBeInTheDocument();
  });

  it('thu hồi phiên khác → xác nhận trong dòng rồi gọi DELETE, giữ phiên hiện tại', async () => {
    const { calls } = await renderSettings();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /Đăng xuất Safari trên iPhone đăng nhập lúc/ }));

    const group = screen.getByRole('group', { name: 'Xác nhận đăng xuất máy' });
    expect(within(group).getByText(/Đăng xuất máy này\?/)).toBeInTheDocument();
    await user.click(within(group).getByRole('button', { name: 'Đăng xuất' }));

    expect(await screen.findByText('Đã đăng xuất máy đó.'))
      .toBeInTheDocument();
    const remove = calls.find((call) => call.method === 'DELETE');
    expect(remove?.path).toBe(`/me/sessions/${OTHER_SESSION.id}`);

    await waitFor(() => {
      const list = screen.getByRole('list', { name: 'Các máy đang đăng nhập' });
      expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    });
    expect(screen.queryByText('Safari trên iPhone')).not.toBeInTheDocument();
  });

  it('hủy trong dòng xác nhận → không gọi DELETE', async () => {
    const { calls } = await renderSettings();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /Đăng xuất Safari trên iPhone đăng nhập lúc/ }));
    const group = screen.getByRole('group', { name: 'Xác nhận đăng xuất máy' });
    await user.click(within(group).getByRole('button', { name: 'Hủy' }));

    expect(screen.queryByRole('group', { name: 'Xác nhận đăng xuất máy' })).not.toBeInTheDocument();
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false);
  });

  it('thu hồi tất cả phiên khác → gọi POST revoke-others sau khi xác nhận', async () => {
    const { calls } = await renderSettings();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Đăng xuất mọi máy khác' }));
    const group = screen.getByRole('group', { name: 'Xác nhận đăng xuất mọi máy khác' });
    expect(within(group).getByText(/Đăng xuất 1 máy khác\?/)).toBeInTheDocument();
    await user.click(within(group).getByRole('button', { name: 'Đăng xuất hết' }));

    expect(
      await screen.findByText('Đã đăng xuất mọi máy khác.'),
    ).toBeInTheDocument();
    expect(
      calls.some((call) => call.path === '/me/sessions/revoke-others' && call.method === 'POST'),
    ).toBe(true);
    await waitFor(() => {
      const list = screen.getByRole('list', { name: 'Các máy đang đăng nhập' });
      expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    });
  });
});

describe('SettingsPage — nhận diện tài khoản và huỷ xác nhận', () => {
  it('ghi tên và email của tài khoản, không dùng tên hồ sơ và không có subject context', async () => {
    await renderSettings();

    expect(screen.getByText(USER.email)).toBeInTheDocument();
    expect(screen.getByText('Ngọc')).toBeInTheDocument();
    // Trang tài khoản không có select/dòng “Người được theo dõi”.
    expect(screen.queryByText('Người được theo dõi')).not.toBeInTheDocument();
  });

  it('Escape huỷ xác nhận thu hồi phiên, không gọi DELETE và focus trả về nút thu hồi', async () => {
    const { calls } = await renderSettings();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /Đăng xuất Safari trên iPhone đăng nhập lúc/ }));
    await screen.findByRole('group', { name: 'Xác nhận đăng xuất máy' });

    await user.keyboard('{Escape}');

    await waitFor(() =>
      expect(
        screen.queryByRole('group', { name: 'Xác nhận đăng xuất máy' }),
      ).not.toBeInTheDocument(),
    );
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false);
    expect(
      screen.getByRole('button', { name: /Đăng xuất Safari trên iPhone đăng nhập lúc/ }),
    ).toHaveFocus();
  });

  it('phiên hiện tại không có nút thu hồi, chỉ phiên khác mới thu hồi được', async () => {
    await renderSettings();

    const currentRow = screen.getByText('Máy này').closest('li') as HTMLElement;
    const otherRow = screen.getByText('Safari trên iPhone').closest('li') as HTMLElement;
    expect(within(currentRow).queryByRole('button')).not.toBeInTheDocument();
    expect(within(otherRow).getByRole('button', { name: /^Đăng xuất/ })).toBeInTheDocument();
  });
});
