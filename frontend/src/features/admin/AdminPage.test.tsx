import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom';
import { AdminPage } from './AdminPage';
import { errorEnvelope, mockResponse, renderPage, stubFetch } from '../../test/utils';
import type { FetchHandler } from '../../test/utils';

const ADMIN = {
  id: '0f1d2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b',
  email: 'admin@example.com',
  displayName: 'Quản trị viên',
  role: 'admin',
  status: 'active',
  createdAt: '2026-11-01T00:00:00.000Z',
};

const PLAIN_USER = {
  ...ADMIN,
  id: '1f2d3a4b-5c6d-4e7f-8a9b-0c1d2e3f4a5b',
  email: 'user@example.com',
  displayName: 'Ngọc',
  role: 'user',
};

const OVERVIEW = {
  users: { active: 12, disabled: 2 },
  subjects: { total: 5 },
  devices: { online: 7, offline: 3 },
  alerts: { open: 1 },
  tasks: { open: 4 },
  outbox: { pending: 6, failed: 0 },
};

const POLICY_VALUE = {
  heartbeatIntervalSeconds: 15,
  offlineAfterSeconds: 45,
  dataFreshAfterSeconds: 30,
  lateEventMinutes: 5,
  maxTelemetryPerMinute: 240,
};

const POLICY_STATE = {
  key: 'device_runtime',
  active: {
    version: 2,
    value: POLICY_VALUE,
    digest: 'digest-v2-abcdef',
    source: 'database',
    updatedAt: '2026-11-14T09:00:00.000Z',
    updatedBy: { id: ADMIN.id, displayName: ADMIN.displayName },
  },
  defaults: POLICY_VALUE,
  history: [
    {
      version: 2,
      status: 'active',
      digest: 'digest-v2-abcdef',
      updatedAt: '2026-11-14T09:00:00.000Z',
      updatedBy: { id: ADMIN.id, displayName: ADMIN.displayName },
    },
    {
      version: 1,
      status: 'retired',
      digest: 'digest-v1-abcdef',
      updatedAt: '2026-11-10T09:00:00.000Z',
      updatedBy: null,
    },
  ],
};

const PREVIEW_DIGEST = 'a'.repeat(64);

const POLICY_PREVIEW = {
  valid: true,
  value: { ...POLICY_VALUE, heartbeatIntervalSeconds: 20 },
  digest: PREVIEW_DIGEST,
  expectedVersion: 2,
  warnings: ['Chu kỳ gửi 20 giây làm tăng lưu lượng telemetry khoảng 33%.'],
  effectiveDiff: [{ field: 'heartbeatIntervalSeconds', from: 15, to: 20 }],
};

const POLICY_PUBLISH = {
  key: 'device_runtime',
  version: 3,
  digest: 'digest-v3-abcdef',
  status: 'active',
  publishedAt: '2026-11-14T10:00:00.000Z',
  note: 'Điều chỉnh chu kỳ gửi',
};

const ASSIGNED_SUBJECT_ID = '2f3d4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b';
const FIRST_DEVICE_ID = '3f4d5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b';
const SECOND_DEVICE_ID = '4f5d6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b';

const DEVICE_LIST = {
  items: [
    {
      id: FIRST_DEVICE_ID,
      serial: 'SN-ADMIN-001',
      label: 'Vòng tay Bà Năm',
      status: 'active',
      firmwareVersion: '1.4.2',
      lastSeenAt: new Date(Date.now() - 30_000).toISOString(),
      createdAt: '2026-11-01T00:00:00.000Z',
      assignedSubjectId: ASSIGNED_SUBJECT_ID,
    },
    {
      id: SECOND_DEVICE_ID,
      serial: 'SN-ADMIN-002',
      label: 'Thiết bị dự phòng',
      status: 'active',
      firmwareVersion: null,
      lastSeenAt: null,
      createdAt: '2026-11-02T00:00:00.000Z',
      assignedSubjectId: null,
    },
  ],
};

const CLAIM_CODE = {
  claimCode: 'ABC234567',
  expiresAt: '2026-11-15T10:15:00.000Z',
};

const ROTATED_KEY = { deviceKey: 'devkey_test_abcdefghijklmnop' };

type DeviceCall = { url: string; method: string };

/** Một bản ghi nhật ký mẫu — chỉ dùng dữ liệu tổng hợp. */
function auditEntry(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    actorUserId: ADMIN.id,
    actorKind: 'user',
    action: 'auth.login',
    targetType: 'session',
    targetId: null,
    outcome: 'success',
    requestId: null,
    metadata: {},
    createdAt: '2026-11-14T09:30:00.000Z',
    ...overrides,
  };
}

/** Handler cho tab Nhật ký: /me + danh sách actor + audit items. */
function auditHandler(items: ReturnType<typeof auditEntry>[]): FetchHandler {
  return (url) => {
    if (url.endsWith('/me')) return mockResponse({ user: ADMIN });
    if (url.includes('/admin/users?')) return mockResponse({ items: [ADMIN], nextCursor: null });
    if (url.includes('/admin/audit')) return mockResponse({ items, nextCursor: null });
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
}

/** Handler cho tab Thiết bị: mặc định trả danh sách + policy + mã/khóa thành công. */
function deviceHandler(options: {
  devicesResponse?: () => Response;
  claimResponse?: () => Response;
  rotateResponse?: () => Response;
  calls?: DeviceCall[];
} = {}): FetchHandler {
  return (url, init) => {
    const method = init?.method ?? 'GET';
    if (url.endsWith('/me')) return mockResponse({ user: ADMIN });
    if (url.includes('/admin/policies/device_runtime')) return mockResponse(POLICY_STATE);
    if (url.includes('/claim-code')) {
      options.calls?.push({ url, method });
      return options.claimResponse ? options.claimResponse() : mockResponse(CLAIM_CODE);
    }
    if (url.includes('/rotate-key')) {
      options.calls?.push({ url, method });
      return options.rotateResponse ? options.rotateResponse() : mockResponse(ROTATED_KEY);
    }
    if (url.includes('/admin/devices')) {
      options.calls?.push({ url, method });
      return options.devicesResponse ? options.devicesResponse() : mockResponse(DEVICE_LIST);
    }
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
}

async function openDevicesTab() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('tab', { name: 'Vòng đeo' }));
  const list = await screen.findByRole('list', { name: 'Danh sách vòng đeo' });
  return { user, list, firstItem: within(list).getAllByRole('listitem')[0] as HTMLElement };
}

/** Vị trí URL hiện tại — dùng cho test deep link ?tab=...&view=... */
function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

/** Render /app/admin tại một URL cụ thể (kiểm tra tab/subtab lưu trong query string). */
function renderAdminAt(entry: string, handler: FetchHandler) {
  stubFetch(handler);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      {
        path: '/app/admin',
        element: (
          <>
            <AdminPage />
            <LocationProbe />
          </>
        ),
      },
    ],
    { initialEntries: [entry] },
  );
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

// Wave 4 — admin: chặn non-admin, tổng quan, policy preview/publish CAS.
describe('AdminPage', () => {
  it('người dùng thường → "Không có quyền", không gọi bất kỳ API admin nào', async () => {
    const adminCalls: string[] = [];
    renderPage(<AdminPage />, (url) => {
      const u = url;
      if (u.endsWith('/me')) return mockResponse({ user: PLAIN_USER });
      if (u.includes('/admin/')) {
        adminCalls.push(u);
        return mockResponse(OVERVIEW);
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    expect(await screen.findByText('Không có quyền truy cập')).toBeInTheDocument();
    expect(
      screen.getByText(/Trang này chỉ dành cho tài khoản quản trị/),
    ).toBeInTheDocument();
    expect(adminCalls).toHaveLength(0);
  });

  it('admin → tổng quan xếp việc cần xem lên đầu, mỗi số chỉ hiện một lần', async () => {
    renderPage(<AdminPage />, (url) => {
      const u = url;
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/overview')) return mockResponse(OVERVIEW);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    const numbers = await screen.findByLabelText('Con số chính', { selector: 'dl' });
    // Việc cần xem đứng trước, số tham khảo đứng sau.
    expect(within(numbers).getAllByRole('term').map((term) => term.textContent)).toEqual([
      'Cảnh báo chưa đóng',
      'Yêu cầu sửa chữa',
      'Vòng đeo mất kết nối',
      'Người được theo dõi',
      'Tài khoản',
    ]);
    expect(within(numbers).getByText('2 đã khóa')).toBeInTheDocument();
    const offline = within(numbers).getByText('Vòng đeo mất kết nối').parentElement;
    expect(offline).toHaveTextContent(`3trong ${OVERVIEW.devices.online + 3}`);
    expect(offline).toHaveClass('tile--attention');
    expect(within(numbers).getByText('Tài khoản').parentElement).not.toHaveClass('tile--attention');

    // Tình trạng hệ thống nằm ngay trên tổng quan; tải lỗi thì báo riêng từng khung.
    expect(screen.getByRole('region', { name: 'Việc chạy nền' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Gửi thông báo' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Dọn dữ liệu cũ' })).toBeInTheDocument();
  });

  it('tổng quan: không có việc cần xem thì không ô nào đổi màu', async () => {
    renderPage(<AdminPage />, (url) => {
      const u = url;
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/overview')) {
        return mockResponse({
          ...OVERVIEW,
          devices: { online: 4, offline: 0 },
          alerts: { open: 0 },
          tasks: { open: 0 },
          outbox: { pending: 0, failed: 0 },
        });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    expect(await screen.findByText('Tài khoản')).toBeInTheDocument();
    expect(document.querySelector('.tile--attention')).toBeNull();
  });

  it('người dùng: khóa tài khoản phải nhập lý do, gửi đúng body và báo ngắn', async () => {
    const patchBodies: unknown[] = [];
    let status = 'active';
    renderPage(<AdminPage />, (url, init) => {
      const u = url;
      const method = init?.method ?? 'GET';
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes(`/admin/users/${PLAIN_USER.id}/status`) && method === 'PATCH') {
        patchBodies.push(init?.body ? JSON.parse(String(init.body)) : null);
        status = 'disabled';
        return mockResponse({ ...PLAIN_USER, status });
      }
      if (u.includes('/admin/users?')) {
        return mockResponse({
          items: [ADMIN, { ...PLAIN_USER, status }],
          nextCursor: null,
        });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Người dùng' }));
    await user.click(await screen.findByRole('button', { name: 'Tạm khóa' }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận tạm khóa' }));

    expect(
      await screen.findByText('Vui lòng nhập lý do thay đổi trạng thái.'),
    ).toBeInTheDocument();
    expect(patchBodies).toHaveLength(0);

    await user.type(screen.getByLabelText(/Lý do/), 'Vi phạm quy định sử dụng');
    await user.click(screen.getByRole('button', { name: 'Xác nhận tạm khóa' }));

    await waitFor(() => expect(patchBodies).toHaveLength(1));
    expect(patchBodies[0]).toEqual({
      status: 'disabled',
      reason: 'Vi phạm quy định sử dụng',
    });
    // Thông báo thành công đặt ngoài bảng (đầu tab), không phụ thuộc dòng.
    const notice = await screen.findByText('Đã tạm khóa tài khoản Ngọc.');
    expect(notice).toHaveAttribute('role', 'status');
    expect(notice.closest('.admin-table-wrap')).toBeNull();
    expect(notice.closest('.admin-user-feedback')).not.toBeNull();
    // Vẫn trả focus về nút của dòng vì dòng còn trong danh sách.
    expect(await screen.findByRole('button', { name: 'Kích hoạt' })).toHaveFocus();
    // Bảng tải lại với trạng thái mới và nút đổi thành Kích hoạt.
    const table = screen.getByRole('table');
    await waitFor(() => expect(within(table).getByText('Đã khóa')).toBeInTheDocument());
  });

  it('người dùng: mở form focus ô lý do, hủy trả focus về nút, lý do bắt buộc + mô tả lỗi', async () => {
    renderPage(<AdminPage />, (url) => {
      const u = url;
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/users?')) {
        return mockResponse({ items: [ADMIN, PLAIN_USER], nextCursor: null });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Người dùng' }));
    const trigger = await screen.findByRole('button', { name: 'Tạm khóa' });
    await user.click(trigger);

    const reason = screen.getByLabelText(/Lý do/);
    expect(reason).toHaveFocus();
    expect(reason).toBeRequired();
    expect(reason).toHaveAttribute('aria-required', 'true');
    expect(reason).toHaveAttribute('aria-describedby', expect.stringContaining('status-reason-hint'));

    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.getByRole('button', { name: 'Tạm khóa' })).toHaveFocus();
    expect(screen.queryByLabelText(/Lý do/)).not.toBeInTheDocument();

    // Lỗi lý do được mô tả bằng aria-describedby và giới hạn 500 ký tự (không phải 600).
    await user.click(screen.getByRole('button', { name: 'Tạm khóa' }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận tạm khóa' }));
    const errorText = await screen.findByText('Vui lòng nhập lý do thay đổi trạng thái.');
    const textarea = screen.getByLabelText(/Lý do/);
    expect(textarea).toHaveAttribute('aria-invalid', 'true');
    expect(textarea).toHaveAttribute(
      'aria-describedby',
      expect.stringContaining(errorText.id),
    );
    expect(textarea).toHaveAttribute('maxLength', '500');
  });

  it('người dùng: thông báo vẫn còn khi bộ lọc làm dòng vừa đổi rời danh sách', async () => {
    let patched = false;
    renderPage(<AdminPage />, (url, init) => {
      const u = url;
      const method = init?.method ?? 'GET';
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes(`/admin/users/${PLAIN_USER.id}/status`) && method === 'PATCH') {
        patched = true;
        return mockResponse({ ...PLAIN_USER, status: 'disabled' });
      }
      if (u.includes('/admin/users?')) {
        const onlyActive = u.includes('status=active');
        const items = patched
          ? onlyActive
            ? [ADMIN]
            : [ADMIN, { ...PLAIN_USER, status: 'disabled' }]
          : [ADMIN, PLAIN_USER];
        return mockResponse({ items, nextCursor: null });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Người dùng' }));
    await screen.findByText('Ngọc');
    await user.selectOptions(screen.getByLabelText('Trạng thái'), 'active');
    await user.click(screen.getByRole('button', { name: 'Lọc' }));

    await user.click(await screen.findByRole('button', { name: 'Tạm khóa' }));
    await user.type(screen.getByLabelText(/Lý do/), 'Vi phạm quy định sử dụng');
    await user.click(screen.getByRole('button', { name: 'Xác nhận tạm khóa' }));

    const notice = await screen.findByText('Đã tạm khóa tài khoản Ngọc.');
    expect(notice).toHaveAttribute('role', 'status');
    // Bộ lọc “Hoạt động” loại dòng vừa khóa khỏi danh sách, nhưng thông báo vẫn ở đầu tab.
    await waitFor(() => expect(screen.queryByText('Ngọc')).not.toBeInTheDocument());
    expect(notice).toBeInTheDocument();
    expect(notice.closest('.admin-table-wrap')).toBeNull();
    // Không còn nút của dòng để trả focus → focus vùng thông báo, không phải BODY.
    expect(document.activeElement).toBe(document.querySelector('.admin-user-feedback'));
  });

  it('người dùng: lỗi PATCH hiện khối lỗi ngoài bảng, nhận focus và giữ form để thử lại', async () => {
    const patchBodies: unknown[] = [];
    renderPage(<AdminPage />, (url, init) => {
      const u = url;
      const method = init?.method ?? 'GET';
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes(`/admin/users/${PLAIN_USER.id}/status`) && method === 'PATCH') {
        patchBodies.push(init?.body ? JSON.parse(String(init.body)) : null);
        return mockResponse(errorEnvelope('Máy chủ quản trị đang lỗi.', 'INTERNAL'), 500);
      }
      if (u.includes('/admin/users?')) {
        return mockResponse({ items: [ADMIN, PLAIN_USER], nextCursor: null });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Người dùng' }));
    await user.click(await screen.findByRole('button', { name: 'Tạm khóa' }));
    await user.type(screen.getByLabelText(/Lý do/), 'Vi phạm quy định sử dụng');
    await user.click(screen.getByRole('button', { name: 'Xác nhận tạm khóa' }));

    await waitFor(() => expect(patchBodies).toHaveLength(1));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Không đổi được trạng thái')).toBeInTheDocument();
    expect(within(alert).getByText('Máy chủ quản trị đang lỗi.')).toBeInTheDocument();
    // Lỗi không bị nhồi trong cột hành động (114px) và focus không rơi về BODY.
    expect(alert.closest('.admin-table-wrap')).toBeNull();
    expect(alert.closest('.admin-user-feedback')).not.toBeNull();
    expect(document.activeElement).toBe(document.querySelector('.admin-user-feedback'));
    // Giữ form + lý do đã gõ để người dùng thử lại.
    expect(screen.getByLabelText(/Lý do/)).toHaveValue('Vi phạm quy định sử dụng');
    expect(screen.getByRole('button', { name: 'Xác nhận tạm khóa' })).toBeEnabled();
  });

  it('khung trang: đúng năm mục nghiệp vụ, không có mục “Nâng cao”', async () => {
    renderPage(<AdminPage />, (url) => {
      const u = url;
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/overview')) return mockResponse(OVERVIEW);
      if (u.includes('/admin/policies/device_runtime')) return mockResponse(POLICY_STATE);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Quản trị', level: 1 })).toBeInTheDocument();
    const tablist = screen.getByRole('tablist', { name: 'Các mục quản trị' });
    expect(within(tablist).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Tổng quan',
      'Người dùng',
      'Vòng đeo',
      'Cài đặt',
      'Nhật ký',
    ]);
    expect(screen.queryByRole('tab', { name: 'Nâng cao' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tổng quan' })).toHaveAttribute('aria-selected', 'true');
    // R10: chỉ tab đang chọn trỏ aria-controls tới panel có thật.
    expect(screen.getByRole('tab', { name: 'Tổng quan' })).toHaveAttribute(
      'aria-controls',
      'admin-panel-overview',
    );
    expect(screen.getByRole('tab', { name: 'Người dùng' })).not.toHaveAttribute('aria-controls');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'admin-tab-overview');
    // Mỗi màn có H2 (heading ẩn cho screen reader khi màn không có H2 hiển thị).
    expect(screen.getByRole('heading', { name: 'Tổng quan', level: 2 })).toBeInTheDocument();

    // Chính sách là mục riêng, mở thẳng — không qua tab “Nâng cao”.
    await user.click(await screen.findByRole('tab', { name: 'Cài đặt' }));
    expect(screen.getByRole('tab', { name: 'Cài đặt' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: 'Cài đặt' })).toHaveAttribute(
      'aria-controls',
      'admin-panel-policy',
    );
    expect(screen.getByRole('tab', { name: 'Nhật ký' })).not.toHaveAttribute('aria-controls');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'admin-tab-policy');
    expect(screen.getByRole('heading', { name: 'Cài đặt vòng đeo', level: 2 })).toBeInTheDocument();
  });

  it('khung trang: ArrowRight đổi tab và focus theo tab mới', async () => {
    renderPage(<AdminPage />, (url) => {
      const u = url;
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/overview')) return mockResponse(OVERVIEW);
      if (u.includes('/admin/users?')) {
        return mockResponse({ items: [ADMIN, PLAIN_USER], nextCursor: null });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    const overviewTab = await screen.findByRole('tab', { name: 'Tổng quan' });
    overviewTab.focus();
    await user.keyboard('{ArrowRight}');

    const usersTab = screen.getByRole('tab', { name: 'Người dùng' });
    expect(usersTab).toHaveAttribute('aria-selected', 'true');
    expect(usersTab).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Tổng quan' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'admin-tab-users');

    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Tổng quan' })).toHaveAttribute('aria-selected', 'true');
  });

  it('khung trang: URL canonical của 5 mục, reload/back giữ tab', async () => {
    const handler: FetchHandler = (url) => {
      const u = url;
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/overview')) return mockResponse(OVERVIEW);
      if (u.includes('/admin/policies/device_runtime')) return mockResponse(POLICY_STATE);
      if (u.includes('/admin/users?')) return mockResponse({ items: [], nextCursor: null });
      if (u.includes('/admin/audit')) return mockResponse({ items: [], nextCursor: null });
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    };
    const first = renderAdminAt('/app/admin', handler);
    const user = userEvent.setup();

    // Chính sách/Nhật ký giữ URL cũ ?tab=advanced&view=... (bookmark cũ vẫn mở đúng).
    await user.click(await screen.findByRole('tab', { name: 'Cài đặt' }));
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/app/admin?tab=advanced&view=policy',
    );
    await user.click(await screen.findByRole('tab', { name: 'Nhật ký' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/app/admin?tab=advanced&view=audit');
    await user.click(screen.getByRole('tab', { name: 'Người dùng' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/app/admin?tab=users');
    first.unmount();

    // Mở lại đúng URL (tương đương reload) → vẫn ở đúng mục con.
    const second = renderAdminAt('/app/admin?tab=advanced&view=audit', handler);
    expect(await screen.findByRole('tab', { name: 'Nhật ký' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('heading', { name: 'Nhật ký hoạt động', level: 2 })).toBeInTheDocument();
    second.unmount();

    // URL cũ không có view (`?tab=advanced`) vẫn là Chính sách.
    renderAdminAt('/app/admin?tab=advanced', handler);
    expect(await screen.findByRole('tab', { name: 'Cài đặt' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByTestId('location')).toHaveTextContent('/app/admin?tab=advanced');
  });

  it('policy: Xem trước hiện warnings + diff; Phát hành gửi expectedVersion + note', async () => {
    const previewBodies: unknown[] = [];
    const publishBodies: unknown[] = [];
    renderPage(<AdminPage />, (url, init) => {
      const u = url;
      const method = init?.method ?? 'GET';
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/policies/device_runtime/previews')) {
        previewBodies.push(init?.body ? JSON.parse(String(init.body)) : null);
        return mockResponse(POLICY_PREVIEW);
      }
      if (u.includes('/admin/policies/device_runtime') && method === 'PUT') {
        publishBodies.push(init?.body ? JSON.parse(String(init.body)) : null);
        return mockResponse(POLICY_PUBLISH);
      }
      if (u.includes('/admin/policies/device_runtime')) return mockResponse(POLICY_STATE);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    // Chuyển tab policy rồi đợi form nạp giá trị active.
    await user.click(await screen.findByRole('tab', { name: 'Cài đặt' }));
    expect(await screen.findByDisplayValue('15')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Gửi số đo mỗi (giây)'));
    await user.type(screen.getByLabelText('Gửi số đo mỗi (giây)'), '20');
    await user.type(screen.getByLabelText('Lý do đổi (tùy chọn)'), 'Điều chỉnh chu kỳ gửi');

    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect(
      await screen.findByText('Chu kỳ gửi 20 giây làm tăng lưu lượng telemetry khoảng 33%.'),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(
        (_, element) => element?.tagName === 'LI' && element.textContent === 'Gửi số đo mỗi (giây): 15 → 20',
      ).length,
    ).toBe(1);
    expect(previewBodies[0]).toEqual({
      value: { ...POLICY_VALUE, heartbeatIntervalSeconds: 20 },
      expectedVersion: 2,
    });

    await user.click(screen.getByRole('button', { name: 'Áp dụng' }));
    await waitFor(() => expect(publishBodies).toHaveLength(1));
    expect(publishBodies[0]).toEqual({
      value: { ...POLICY_VALUE, heartbeatIntervalSeconds: 20 },
      expectedVersion: 2,
      previewDigest: PREVIEW_DIGEST,
      note: 'Điều chỉnh chu kỳ gửi',
    });
    expect(await screen.findByText(/Đã áp dụng cài đặt bản 3/)).toBeInTheDocument();
  });

  it('policy publish 409 APPROVAL_STALE → hiện version hiện tại + nút tải lại', async () => {
    let publishCalls = 0;
    renderPage(<AdminPage />, (url, init) => {
      const u = url;
      const method = init?.method ?? 'GET';
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/policies/device_runtime/previews')) {
        return mockResponse(POLICY_PREVIEW);
      }
      if (u.includes('/admin/policies/device_runtime') && method === 'PUT') {
        publishCalls += 1;
        return mockResponse(
          {
            code: 'APPROVAL_STALE',
            message: 'Phiên bản policy đã thay đổi, hãy tải lại trước khi công bố.',
            requestId: 'test-req-stale',
            details: { reason: 'version_mismatch', currentVersion: 3, currentDigest: 'digest-v3-abcdef' },
          },
          409,
        );
      }
      if (u.includes('/admin/policies/device_runtime')) return mockResponse(POLICY_STATE);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Cài đặt' }));
    await screen.findByDisplayValue('15');

    // Phải preview trước — nút Phát hành bị khóa nếu chưa có preview đúng nội dung.
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect(await screen.findByText(/Giá trị hợp lệ/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Áp dụng' }));

    expect(
      await screen.findByText('Có người vừa đổi cài đặt (bản 3). Hãy tải lại rồi sửa tiếp.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeInTheDocument();
    expect(publishCalls).toBe(1);
    // R12: cảnh báo 409 nhận focus (không rơi về BODY); “Tải lại” xong focus về
    // tiêu đề panel thay vì mất hút khi nút biến mất.
    const staleStatus = document.querySelector('.admin-policy-status');
    await waitFor(() => expect(document.activeElement).toBe(staleStatus));
    await user.click(screen.getByRole('button', { name: 'Tải lại' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Cài đặt vòng đeo', level: 2 }),
      ),
    );
    // Preview/digest đã bị bỏ sau 409: Phát hành khóa lại.
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
  });

  it('policy: sửa field sau preview → hủy preview + digest, khóa Phát hành, không gửi PUT', async () => {
    const previewBodies: unknown[] = [];
    const publishBodies: unknown[] = [];
    renderPage(<AdminPage />, (url, init) => {
      const u = url;
      const method = init?.method ?? 'GET';
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/policies/device_runtime/previews')) {
        previewBodies.push(init?.body ? JSON.parse(String(init.body)) : null);
        return mockResponse(POLICY_PREVIEW);
      }
      if (u.includes('/admin/policies/device_runtime') && method === 'PUT') {
        publishBodies.push(init?.body ? JSON.parse(String(init.body)) : null);
        return mockResponse(POLICY_PUBLISH);
      }
      if (u.includes('/admin/policies/device_runtime')) return mockResponse(POLICY_STATE);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Cài đặt' }));
    await screen.findByDisplayValue('15');

    // Publish không preview → bị khóa, không gọi API.
    const publishButton = screen.getByRole('button', { name: 'Áp dụng' });
    expect(publishButton).toBeDisabled();
    await user.click(publishButton);
    expect(publishBodies).toHaveLength(0);
    expect(previewBodies).toHaveLength(0);

    const heartbeatField = screen.getByLabelText('Gửi số đo mỗi (giây)');
    await user.clear(heartbeatField);
    await user.type(heartbeatField, '20');
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect(await screen.findByText(/Giá trị hợp lệ/)).toBeInTheDocument();
    expect(previewBodies[0]).toEqual({
      value: { ...POLICY_VALUE, heartbeatIntervalSeconds: 20 },
      expectedVersion: 2,
    });
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeEnabled();

    // Sửa tiếp sau preview → preview cũ (đang hiện 20) hết hiệu lực, Phát hành khóa.
    await user.clear(heartbeatField);
    await user.type(heartbeatField, '55');
    await waitFor(() => expect(screen.queryByText(/Giá trị hợp lệ/)).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
    expect(publishBodies).toHaveLength(0);
  });

  it('policy: 409 digest lệch → giữ form, báo nội dung đã thay đổi, preview lại rồi publish thành công', async () => {
    const publishBodies: unknown[] = [];
    let publishCalls = 0;
    renderPage(<AdminPage />, (url, init) => {
      const u = url;
      const method = init?.method ?? 'GET';
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/policies/device_runtime/previews')) {
        return mockResponse(POLICY_PREVIEW);
      }
      if (u.includes('/admin/policies/device_runtime') && method === 'PUT') {
        publishCalls += 1;
        publishBodies.push(init?.body ? JSON.parse(String(init.body)) : null);
        if (publishCalls === 1) {
          return mockResponse(
            {
              code: 'APPROVAL_STALE',
              message: 'Nội dung đã thay đổi so với bản xem trước, hãy xem lại preview trước khi công bố.',
              requestId: 'test-req-content',
              details: { reason: 'preview_mismatch', expectedVersion: 2 },
            },
            409,
          );
        }
        return mockResponse(POLICY_PUBLISH);
      }
      if (u.includes('/admin/policies/device_runtime')) return mockResponse(POLICY_STATE);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Cài đặt' }));
    await screen.findByDisplayValue('15');

    const heartbeatField = screen.getByLabelText('Gửi số đo mỗi (giây)');
    await user.clear(heartbeatField);
    await user.type(heartbeatField, '20');
    await user.type(screen.getByLabelText('Lý do đổi (tùy chọn)'), 'Điều chỉnh chu kỳ gửi');
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect(await screen.findByText(/Giá trị hợp lệ/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(
      await screen.findByText('Nội dung khác lần kiểm tra trước. Hãy bấm Kiểm tra lại.'),
    ).toBeInTheDocument();
    // Giữ nguyên nội dung đang sửa, chỉ bỏ preview/digest cũ.
    expect(screen.getByDisplayValue('20')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Kiểm tra' })).toBeEnabled();

    // Preview lại rồi publish lần hai → thành công và reset form preview/note.
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(await screen.findByText(/Đã áp dụng cài đặt bản 3/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(/Giá trị hợp lệ/)).not.toBeInTheDocument());
    expect(screen.getByLabelText('Lý do đổi (tùy chọn)')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
    expect(publishCalls).toBe(2);
    expect(publishBodies[0]).toEqual({
      value: { ...POLICY_VALUE, heartbeatIntervalSeconds: 20 },
      expectedVersion: 2,
      previewDigest: PREVIEW_DIGEST,
      note: 'Điều chỉnh chu kỳ gửi',
    });
  });

  it('policy: lỗi field → focus ô sai đầu tiên và summary lỗi ngay cạnh nút', async () => {
    let previewCalls = 0;
    renderPage(<AdminPage />, (url) => {
      const u = url;
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/policies/device_runtime/previews')) {
        previewCalls += 1;
        return mockResponse(POLICY_PREVIEW);
      }
      if (u.includes('/admin/policies/device_runtime')) return mockResponse(POLICY_STATE);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Cài đặt' }));
    await screen.findByDisplayValue('15');

    const heartbeat = screen.getByLabelText('Gửi số đo mỗi (giây)');
    await user.clear(heartbeat);
    await user.type(heartbeat, '0');
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));

    // Không gọi API khi dữ liệu sai; focus + cuộn tới ô lỗi đầu tiên.
    expect(previewCalls).toBe(0);
    expect(heartbeat).toHaveFocus();
    expect(heartbeat).toHaveAttribute('aria-invalid', 'true');

    const summary = document.querySelector('.admin-policy-errors');
    expect(summary).not.toBeNull();
    // R11: chỉ ô lỗi là role=alert; tóm tắt không lặp thành alert thứ hai.
    expect(summary).toHaveAttribute('role', 'group');
    expect(summary).toHaveAttribute('aria-labelledby', 'policy-errors-title');
    expect(summary?.textContent).toContain('giá trị chưa hợp lệ');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    // Summary nằm ngay sau hàng nút (cạnh chỗ vừa bấm), không ở đầu panel.
    const actions = screen
      .getByRole('button', { name: 'Kiểm tra' })
      .closest('.admin-policy-actions');
    expect(actions?.nextElementSibling).toBe(summary);
    // Liên kết trong summary focus lại đúng ô.
    const link = within(summary as HTMLElement).getByRole('link');
    expect(link.textContent).toContain('Gửi số đo mỗi (giây)');
    await user.click(link);
    expect(heartbeat).toHaveFocus();

    // R04/R11: sửa giá trị hợp lệ thì lỗi cũ + aria-invalid tự xoá, không đợi
    // bấm “Xem trước” lần nữa và không còn alert cũ.
    await user.clear(heartbeat);
    await user.type(heartbeat, '20');
    await waitFor(() => expect(screen.queryByText(/giá trị chưa hợp lệ/)).not.toBeInTheDocument());
    expect(heartbeat).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('policy: các lần thay đổi có giá trị ban đầu và trạng thái từng bản', async () => {
    renderPage(<AdminPage />, (url) => {
      const u = url;
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/policies/device_runtime')) return mockResponse(POLICY_STATE);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Cài đặt' }));
    await screen.findByDisplayValue('15');

    await user.click(screen.getByText(/Các lần thay đổi/));
    expect(
      screen.getByText('Giá trị ban đầu của hệ thống'),
    ).toBeInTheDocument();
    expect(screen.getByText('Bản 2 · đang dùng')).toBeInTheDocument();
    expect(screen.getByText('Bản 1 · đã thay thế')).toBeInTheDocument();
  });

  it('audit: hiển thị bản ghi với metadata trong details (text)', async () => {
    renderPage(
      <AdminPage />,
      auditHandler([
        auditEntry({
          id: 1,
          action: 'admin.user.disable',
          targetType: 'user',
          targetId: PLAIN_USER.id,
          metadata: { reason: 'Tài khoản spam' },
        }),
      ]),
    );
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Nhật ký' }));
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Khóa tài khoản')).toHaveAttribute(
      'title',
      'admin.user.disable',
    );
    expect(screen.getByText('Thành công')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xem chi tiết' }));
    expect(screen.getByText(/"reason": "Tài khoản spam"/)).toBeInTheDocument();
  });

  it('audit: chọn việc bằng tên tiếng Việt thì lọc ngay bằng mã gốc', async () => {
    const urls: string[] = [];
    const base = auditHandler([auditEntry({ id: 1 })]);
    renderPage(<AdminPage />, (url, init) => {
      if (url.includes('/admin/audit')) urls.push(url);
      return base(url, init);
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Nhật ký' }));
    await screen.findByRole('table');
    await user.selectOptions(screen.getByLabelText('Hành động'), 'Đổi mật khẩu');

    await waitFor(() => expect(urls.at(-1)).toContain('action=auth.password_change'));
  });

  it('audit: Xem chi tiết mở panel full-width dưới bảng (không colspan), JSON cuộn trong panel', async () => {
    renderPage(
      <AdminPage />,
      auditHandler([
        auditEntry({ id: 1, action: 'assistant.summary', targetType: 'subject', targetId: ASSIGNED_SUBJECT_ID, metadata: { status: 'degraded', provider: 'demo' } }),
      ]),
    );
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Nhật ký' }));
    const toggle = await screen.findByRole('button', { name: 'Xem chi tiết' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // R10: nút đóng không trỏ aria-controls tới phần tử chưa tồn tại.
    expect(toggle).not.toHaveAttribute('aria-controls');
    await user.click(toggle);

    // R02: panel nằm NGOÀI khung cuộn ngang của bảng và không dùng colspan/td.
    const panel = document.getElementById('audit-detail-panel');
    expect(panel).not.toBeNull();
    expect(panel?.tagName).toBe('SECTION');
    expect(panel?.closest('.admin-table-wrap')).toBeNull();
    expect(panel?.querySelector('td')).toBeNull();
    expect(panel?.querySelector('[colspan]')).toBeNull();
    const tableWrap = document.querySelector('.admin-table-wrap');
    expect(tableWrap?.nextElementSibling).toBe(panel);
    expect(panel?.getAttribute('aria-labelledby')).toBe('audit-detail-title');
    expect(screen.getByRole('heading', { name: 'Chi tiết nhật ký', level: 3 })).toBeInTheDocument();
    // Mở panel thì focus vào panel để đọc ngay, không kẹt ở nút trong bảng cuộn.
    expect(panel).toHaveFocus();
    expect(panel?.textContent).toContain('assistant.summary');
    const pre = panel?.querySelector('pre');
    expect(pre).not.toBeNull();
    expect(pre?.textContent).toContain('"status": "degraded"');
    expect(pre?.textContent).toContain('"provider": "demo"');
    expect(pre).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('button', { name: 'Ẩn chi tiết' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    // Đóng rõ ràng và trả focus về đúng nút của dòng.
    await user.click(screen.getByRole('button', { name: 'Đóng chi tiết' }));
    expect(document.getElementById('audit-detail-panel')).toBeNull();
    expect(screen.getByRole('button', { name: 'Xem chi tiết' })).toHaveFocus();
  });

  it('audit: nhãn tiếng Việt cho action phổ biến, actor và target dễ đọc', async () => {
    renderPage(
      <AdminPage />,
      auditHandler([
        auditEntry({ id: 1, action: 'auth.login' }),
        auditEntry({
          id: 2,
          action: 'assistant.summary',
          actorKind: 'ai',
          actorUserId: null,
          targetType: 'subject',
          targetId: ASSIGNED_SUBJECT_ID,
        }),
        auditEntry({
          id: 3,
          action: 'incident.acknowledge',
          actorKind: 'device',
          actorUserId: null,
          targetType: 'incident',
          targetId: 'ffffffff-1111-4111-8111-111111111111',
        }),
        auditEntry({
          id: 4,
          action: 'admin.user.disable',
          actorKind: 'system',
          actorUserId: null,
          targetType: 'user',
          targetId: PLAIN_USER.id,
        }),
        auditEntry({
          id: 6,
          action: 'subject.update',
          targetType: 'subject',
          targetId: ASSIGNED_SUBJECT_ID,
          metadata: { subjectName: 'Bà Năm' },
        }),
        auditEntry({
          id: 5,
          action: 'custom.unknown',
          actorUserId: '99999999-1111-4111-8111-111111111111',
          targetType: 'session',
          targetId: null,
        }),
      ]),
    );
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Nhật ký' }));
    const table = await screen.findByRole('table');

    // Nhãn người đọc + mã gốc trong title.
    expect(within(table).getByText('Đăng nhập')).toHaveAttribute('title', 'auth.login');
    expect(within(table).getByText('Tóm tắt bằng trợ lý')).toHaveAttribute(
      'title',
      'assistant.summary',
    );
    expect(within(table).getByText('Xác nhận cảnh báo')).toBeInTheDocument();
    expect(within(table).getByText('Khóa tài khoản')).toBeInTheDocument();
    // Actor theo loại.
    expect(within(table).getByText('Trợ lý')).toBeInTheDocument();
    expect(within(table).getByText('Vòng đeo')).toBeInTheDocument();
    expect(within(table).getByText('Hệ thống')).toBeInTheDocument();
    // Target có nhãn loại, id ngắn hiển thị và id đầy đủ trong title.
    const subjectTarget = within(table).getByText(`Người được theo dõi ${ASSIGNED_SUBJECT_ID.slice(0, 8)}`);
    expect(subjectTarget).toHaveAttribute('title', ASSIGNED_SUBJECT_ID);
    expect(within(table).getByText('Cảnh báo ffffffff')).toHaveAttribute(
      'title',
      'ffffffff-1111-4111-8111-111111111111',
    );
    expect(within(table).getByText(`Tài khoản ${PLAIN_USER.id.slice(0, 8)}`)).toBeInTheDocument();
    // R14: hồ sơ dùng tên khi metadata có tên, còn không thì giữ id ngắn.
    expect(within(table).getByText('Người được theo dõi Bà Năm')).toBeInTheDocument();
    // Action lạ vẫn hiện mã gốc; actor lạ fallback id ngắn.
    expect(within(table).getByText('custom.unknown')).toBeInTheDocument();
    expect(within(table).getByText('Người dùng 99999999')).toBeInTheDocument();
  });

  it('audit: bảng rộng hơn khung thì hiện hint cuộn ngang', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(782);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(335);
    renderPage(<AdminPage />, auditHandler([auditEntry({ id: 1 })]));
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Nhật ký' }));
    expect(await screen.findByText(/Vuốt ngang để xem đủ cột/)).toBeInTheDocument();
  });

  it('audit: bảng vừa khung thì không có hint', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(335);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(335);
    renderPage(<AdminPage />, auditHandler([auditEntry({ id: 1 })]));
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Nhật ký' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.queryByText(/Vuốt ngang để xem đủ cột/)).not.toBeInTheDocument();
  });

  it('audit: nhãn cột mobile là aria-hidden trong cell, không dùng pseudo-element data-label', async () => {
    renderPage(<AdminPage />, auditHandler([auditEntry({ id: 1 })]));
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Nhật ký' }));
    const table = await screen.findByRole('table');
    const row = within(table).getAllByRole('row')[1] as HTMLElement;

    for (const label of ['Hành động', 'Người thực hiện', 'Kết quả', 'Thời gian', 'Chi tiết']) {
      const element = within(row).getByText(label);
      expect(element).toHaveClass('admin-cell-label');
      expect(element).toHaveAttribute('aria-hidden', 'true');
    }
    // Không còn nhãn lặp qua data-label/::before.
    expect(row.querySelector('[data-label]')).toBeNull();
  });

  it('người dùng: thẻ mobile dùng nhãn aria-hidden, giữ ngày tạo và hint tìm/lọc', async () => {
    renderPage(<AdminPage />, (url) => {
      const u = url;
      if (u.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (u.includes('/admin/users?')) {
        return mockResponse({ items: [ADMIN, PLAIN_USER], nextCursor: null });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Người dùng' }));
    const name = await screen.findByText('Ngọc');
    const row = name.closest('tr') as HTMLElement;

    expect(row.querySelector('[data-label]')).toBeNull();
    const roleLabel = within(row).getByText('Vai trò');
    expect(roleLabel).toHaveClass('admin-cell-label');
    expect(roleLabel).toHaveAttribute('aria-hidden', 'true');
    // Ngày tạo vẫn hiện thay vì bị bỏ hẳn.
    expect(within(row).getByText(/^Tạo /)).toBeInTheDocument();
    // Hint ngắn cho tìm kiếm/lọc.
    expect(screen.getByText('Tìm theo email hoặc tên hiển thị.')).toBeInTheDocument();
  });

  it('tab Thiết bị: tải GET /admin/devices, hiển thị serial/hồ sơ/firmware/lần thấy cuối, không có dữ liệu sức khỏe', async () => {
    const calls: DeviceCall[] = [];
    renderPage(<AdminPage />, deviceHandler({ calls }));

    // Năm mục vẫn còn, tab mặc định vẫn là Tổng quan.
    expect(await screen.findByRole('tab', { name: 'Tổng quan' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Người dùng' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Cài đặt' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Nhật ký' })).toBeInTheDocument();

    const { list, firstItem } = await openDevicesTab();
    expect(await within(firstItem).findByText('SN-ADMIN-001')).toBeInTheDocument();
    expect(within(firstItem).getByText('Vòng tay Bà Năm')).toBeInTheDocument();
    // Không in UUID trần: hiện “Mã” + id ngắn, id đầy đủ trong title (không lặp nhãn).
    const subject = within(firstItem).getByTitle(ASSIGNED_SUBJECT_ID);
    expect(subject.textContent).toContain('Mã');
    expect(subject.textContent).not.toContain('Mã hồ sơ');
    expect(subject.textContent).toContain(ASSIGNED_SUBJECT_ID.slice(0, 8));
    expect(within(firstItem).queryByText(ASSIGNED_SUBJECT_ID)).not.toBeInTheDocument();
    expect(within(firstItem).getByText('1.4.2')).toBeInTheDocument();
    // Không giữ hàng “Pin” luôn rỗng: API quản trị không trả pin cho màn này.
    expect(within(firstItem).queryByText('Pin')).not.toBeInTheDocument();
    expect(within(firstItem).getByText('Gửi số đo gần nhất')).toBeInTheDocument();
    expect(within(firstItem).getByText('Đang kết nối')).toBeInTheDocument();

    const secondItem = within(list).getAllByRole('listitem')[1] as HTMLElement;
    expect(within(secondItem).getByText('Chưa có người đeo')).toBeInTheDocument();
    expect(within(secondItem).getByText('Chưa rõ')).toBeInTheDocument();
    expect(within(secondItem).getAllByText('Chưa từng kết nối').length).toBeGreaterThan(0);

    // Không hiển thị nhịp tim/BPM hay trường sức khỏe nào.
    expect(screen.queryByText(/bpm/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/nhịp tim/i)).not.toBeInTheDocument();

    // Chỉ gọi list + policy; không gọi endpoint sức khỏe.
    expect(
      calls.some(
        (call) => call.method === 'GET' && call.url.endsWith('/admin/devices'),
      ),
    ).toBe(true);
    expect(calls.every((call) => !call.url.includes('/subjects/'))).toBe(true);
  });

  it('tab Thiết bị: thêm thiết bị mới, hiện khóa và mã gắn đúng một lần; trùng sê-ri báo rõ', async () => {
    const bodies: unknown[] = [];
    let duplicate = true;
    const base = deviceHandler();
    renderPage(<AdminPage />, (url, init) => {
      if (url.endsWith('/admin/devices') && init?.method === 'POST') {
        bodies.push(JSON.parse(String(init.body)));
        if (duplicate) return mockResponse(errorEnvelope('Serial đã tồn tại.', 'CONFLICT'), 409);
        return mockResponse(
          {
            device: { ...DEVICE_LIST.items[1], serial: 'HEART-0009', label: 'Vòng tay mới' },
            deviceKey: 'khoa-moi-chi-hien-mot-lan',
            claimCode: 'XYZ987654',
            claimCodeExpiresAt: '2026-11-14T10:15:00.000Z',
          },
          201,
        );
      }
      return base(url, init);
    });
    const { user } = await openDevicesTab();
    await user.click(screen.getByRole('button', { name: 'Thêm vòng đeo' }));
    const form = within(screen.getByRole('form', { name: 'Thêm vòng đeo' }));

    await user.type(form.getByLabelText('Số sê-ri'), 'có dấu cách');
    await user.click(form.getByRole('button', { name: 'Thêm vòng đeo' }));
    expect(form.getByText(/chỉ gồm chữ không dấu/)).toBeInTheDocument();
    expect(form.getByText('Nhập tên vòng đeo, tối đa 80 ký tự.')).toBeInTheDocument();
    expect(bodies).toHaveLength(0);

    await user.clear(form.getByLabelText('Số sê-ri'));
    await user.type(form.getByLabelText('Số sê-ri'), 'HEART-0009');
    await user.type(form.getByLabelText('Tên vòng đeo'), 'Vòng tay mới');
    await user.click(form.getByRole('button', { name: 'Thêm vòng đeo' }));
    expect(await form.findByText('Số sê-ri này đã có trong hệ thống.')).toBeInTheDocument();

    duplicate = false;
    await user.click(form.getByRole('button', { name: 'Thêm vòng đeo' }));
    expect(await screen.findByText('khoa-moi-chi-hien-mot-lan')).toBeInTheDocument();
    expect(screen.getByText('XYZ987654')).toBeInTheDocument();
    expect(bodies.at(-1)).toEqual({ serial: 'HEART-0009', label: 'Vòng tay mới' });
    expect(screen.queryByRole('form', { name: 'Thêm vòng đeo' })).not.toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Tôi đã lưu, ẩn đi' })[0]!);
    expect(screen.queryByText('khoa-moi-chi-hien-mot-lan')).not.toBeInTheDocument();
    expect(screen.getByText('XYZ987654')).toBeInTheDocument();
  });

  it('tab Thiết bị: tạo claim code qua endpoint admin, hiện mã một lần, copy có phản hồi và ẩn được', async () => {
    const calls: DeviceCall[] = [];
    renderPage(<AdminPage />, deviceHandler({ calls }));
    const { user, list } = await openDevicesTab();
    const unassignedItem = within(list).getAllByRole('listitem')[1] as HTMLElement;

    await user.click(within(unassignedItem).getByRole('button', { name: 'Tạo mã gắn vòng đeo' }));

    expect(await screen.findByText('ABC234567')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Mã gắn vòng đeo mới' })).toHaveFocus();
    expect(screen.getByText('Chỉ hiển thị một lần')).toBeInTheDocument();
    expect(
      screen.getByText('Không chia sẻ mã này qua email, tin nhắn hay ảnh chụp màn hình.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Mã hết hạn lúc/)).toBeInTheDocument();
    expect(
      calls.some(
        (call) =>
          call.method === 'POST' &&
          call.url.endsWith(`/admin/devices/${SECOND_DEVICE_ID}/claim-code`),
      ),
    ).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Sao chép mã' }));
    expect(await screen.findByText(/Đã sao chép vào bộ nhớ tạm/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đã sao chép' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tôi đã lưu, ẩn đi' }));
    expect(screen.queryByText('ABC234567')).not.toBeInTheDocument();
  });

  it('tab Thiết bị: rotate key phải xác nhận trước, sau đó hiện khóa mới một lần', async () => {
    const calls: DeviceCall[] = [];
    renderPage(<AdminPage />, deviceHandler({ calls }));
    const { user, firstItem } = await openDevicesTab();

    await user.click(within(firstItem).getByRole('button', { name: 'Đổi khóa vòng đeo' }));
    expect(calls.some((call) => call.url.includes('/rotate-key'))).toBe(false);
    expect(
      screen.getByRole('group', { name: `Xác nhận đổi khóa cho vòng đeo SN-ADMIN-001` }),
    ).toBeInTheDocument();
    expect(screen.getByText(/ngừng gửi số đo đến khi được nạp khóa mới/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Xác nhận đổi khóa' }));

    expect(await screen.findByText(ROTATED_KEY.deviceKey)).toBeInTheDocument();
    expect(screen.getByText('Khóa vòng đeo mới')).toBeInTheDocument();
    expect(
      screen.getByText('Không chia sẻ khóa này qua email, tin nhắn hay ảnh chụp màn hình.'),
    ).toBeInTheDocument();
    expect(
      calls.filter(
        (call) =>
          call.method === 'POST' &&
          call.url.endsWith(`/admin/devices/${FIRST_DEVICE_ID}/rotate-key`),
      ),
    ).toHaveLength(1);
  });

  it('tab Thiết bị: lỗi tải danh sách hiện ErrorState có thông báo', async () => {
    renderPage(
      <AdminPage />,
      deviceHandler({
        devicesResponse: () =>
          mockResponse(errorEnvelope('Máy chủ quản trị đang lỗi.', 'INTERNAL'), 500),
      }),
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: 'Vòng đeo' }));

    expect(await screen.findByText('Không tải được danh sách vòng đeo')).toBeInTheDocument();
    expect(screen.getByText('Máy chủ quản trị đang lỗi.')).toBeInTheDocument();
  });

  it('tab Thiết bị: thiết bị đang gắn khóa nút tạo mã kèm lý do; tải lại sau khi gỡ thì mở lại', async () => {
    let assigned = true;
    let deviceGets = 0;
    const calls: DeviceCall[] = [];
    renderPage(<AdminPage />, (url, init) => {
      const method = init?.method ?? 'GET';
      if (url.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (url.includes('/admin/policies/device_runtime')) return mockResponse(POLICY_STATE);
      if (url.includes('/claim-code')) {
        calls.push({ url, method });
        return mockResponse(CLAIM_CODE);
      }
      if (url.includes('/admin/devices')) {
        deviceGets += 1;
        calls.push({ url, method });
        return mockResponse({
          items: [
            {
              ...DEVICE_LIST.items[0],
              assignedSubjectId: assigned ? ASSIGNED_SUBJECT_ID : null,
            },
            DEVICE_LIST.items[1],
          ],
        });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    const { user, firstItem } = await openDevicesTab();
    const claimButton = within(firstItem).getByRole('button', { name: 'Tạo mã gắn vòng đeo' });
    expect(claimButton).toBeDisabled();
    const hint = within(firstItem).getByText(
      'Đang có người đeo. Gỡ vòng ra rồi mới tạo mã.',
    );
    expect(claimButton).toHaveAttribute('aria-describedby', hint.id);

    // Nút bị khóa thì không gọi API cấp mã.
    await user.click(claimButton);
    expect(calls.some((call) => call.url.includes('/claim-code'))).toBe(false);
    expect(deviceGets).toBe(1);

    // Thiết bị được gỡ (ví dụ chủ hồ sơ release ở tab khác) → tải lại danh sách
    // thì nút mở và lý do biến mất.
    assigned = false;
    await user.click(screen.getByRole('button', { name: 'Tải lại' }));
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Danh sách vòng đeo' })).getAllByRole('listitem')[0],
      ).not.toHaveTextContent('Đang có người đeo. Gỡ vòng ra rồi mới tạo mã.'),
    );
    const refreshedList = screen.getByRole('list', { name: 'Danh sách vòng đeo' });
    const refreshedFirst = within(refreshedList).getAllByRole('listitem')[0] as HTMLElement;
    expect(within(refreshedFirst).getByRole('button', { name: 'Tạo mã gắn vòng đeo' })).toBeEnabled();
    expect(within(refreshedFirst).queryByText(/hãy gỡ trước khi tạo mã/)).not.toBeInTheDocument();

    await user.click(within(refreshedFirst).getByRole('button', { name: 'Tạo mã gắn vòng đeo' }));
    expect(await screen.findByText(CLAIM_CODE.claimCode)).toBeInTheDocument();
    expect(deviceGets).toBeGreaterThanOrEqual(2);
  });

  it('tab Thiết bị: server 409 vì thiết bị vừa được gắn thì báo lý do và tải lại danh sách', async () => {
    let deviceGets = 0;
    renderPage(<AdminPage />, (url, init) => {
      const method = init?.method ?? 'GET';
      if (url.endsWith('/me')) return mockResponse({ user: ADMIN });
      if (url.includes('/admin/policies/device_runtime')) return mockResponse(POLICY_STATE);
      if (url.includes('/claim-code')) {
        return mockResponse(
          {
            code: 'CONFLICT',
            message: 'Thiết bị đang gắn hồ sơ; hãy gỡ trước khi tạo mã.',
            requestId: 'test-req-claim-guard',
            details: { code: 'DEVICE_ALREADY_ASSIGNED' },
          },
          409,
        );
      }
      if (url.includes('/admin/devices')) {
        deviceGets += 1;
        return mockResponse(DEVICE_LIST);
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    const { user, list } = await openDevicesTab();
    const unassignedItem = within(list).getAllByRole('listitem')[1] as HTMLElement;
    await user.click(within(unassignedItem).getByRole('button', { name: 'Tạo mã gắn vòng đeo' }));

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Không tạo được mã gắn vòng đeo')).toBeInTheDocument();
    expect(
      within(alert).getByText('Thiết bị đang gắn hồ sơ; hãy gỡ trước khi tạo mã.'),
    ).toBeInTheDocument();
    // 409 làm danh sách tải lại để nút khóa đúng trạng thái mới.
    await waitFor(() => expect(deviceGets).toBeGreaterThanOrEqual(2));
  });

  it('tab Thiết bị: lỗi tạo claim code hiện thông báo, không hiện mã giả', async () => {
    renderPage(
      <AdminPage />,
      deviceHandler({
        claimResponse: () =>
          mockResponse(errorEnvelope('Không tạo được mã lúc này.', 'INTERNAL'), 500),
      }),
    );
    const { user, list } = await openDevicesTab();
    const unassignedItem = within(list).getAllByRole('listitem')[1] as HTMLElement;

    await user.click(within(unassignedItem).getByRole('button', { name: 'Tạo mã gắn vòng đeo' }));

    expect(await screen.findByText('Không tạo được mã gắn vòng đeo')).toBeInTheDocument();
    expect(screen.getByText('Không tạo được mã lúc này.')).toBeInTheDocument();
    expect(screen.queryByText('Chỉ hiển thị một lần')).not.toBeInTheDocument();
  });

  it('tab Thiết bị: danh sách rỗng hiện EmptyState', async () => {
    renderPage(
      <AdminPage />,
      deviceHandler({
        devicesResponse: () => mockResponse({ items: [] }),
      }),
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: 'Vòng đeo' }));

    expect(await screen.findByText('Chưa có vòng đeo nào')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Danh sách vòng đeo' })).not.toBeInTheDocument();
  });
});
