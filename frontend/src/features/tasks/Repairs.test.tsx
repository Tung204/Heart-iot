import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SubjectSummary } from '@heart-iot/contracts/subjects';
import type { DeviceStatus } from '@heart-iot/contracts/telemetry';
import { Repairs } from './Repairs';
import { errorEnvelope, mockResponse, renderPage, SUBJECT, SUBJECT_STATUS } from '../../test/utils';

const OWNER = SUBJECT as SubjectSummary;
const CAREGIVER = { ...OWNER, role: 'caregiver' } as SubjectSummary;
const DEVICE = SUBJECT_STATUS.devices[0] as DeviceStatus;
const OFFLINE = { ...DEVICE, freshness: 'offline' } as DeviceStatus;

const OPEN_TASK = {
  id: '3f4d5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b',
  deviceId: DEVICE.deviceId,
  subjectId: OWNER.id,
  kind: 'maintenance',
  title: 'Thay dây vòng tay',
  status: 'open',
  priority: 80,
  dueAt: null,
  notes: 'Dây bị nứt.',
  createdAt: '2026-11-14T08:00:00.000Z',
  closedAt: null,
  closeReason: null,
};
const DONE_TASK = {
  ...OPEN_TASK,
  id: '6f4d5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b',
  title: 'Sạc không vào',
  status: 'done',
  notes: null,
  closedAt: '2026-11-15T08:00:00.000Z',
  closeReason: 'Đã lau chân sạc',
};

function server(options: {
  open?: unknown[];
  onClose?: (body: unknown) => Response;
  onCreate?: (body: unknown) => Response;
} = {}) {
  const lists: string[] = [];
  const created: unknown[] = [];
  const closed: unknown[] = [];
  const handler = (url: string, init?: RequestInit) => {
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    if (url.endsWith('/close')) {
      closed.push(body);
      return options.onClose?.(body) ?? mockResponse({ ...OPEN_TASK, status: 'done' });
    }
    if (url.endsWith('/maintenance-tasks') && init?.method === 'POST') {
      created.push(body);
      return options.onCreate?.(body) ?? mockResponse({ ...OPEN_TASK, title: body.title }, 201);
    }
    if (url.includes('/maintenance-tasks')) {
      lists.push(url);
      return mockResponse({
        items: url.includes('status=closed') ? [DONE_TASK] : (options.open ?? []),
        nextCursor: null,
      });
    }
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
  return { handler, lists, created, closed };
}

describe('Cần sửa', () => {
  it('chỉ hỏi việc của hồ sơ đang xem; việc đã sửa chỉ tải khi mở ra', async () => {
    const api = server();
    renderPage(<Repairs subject={OWNER} devices={[DEVICE]} />, api.handler);
    expect(await screen.findByText('Không có gì cần sửa.')).toBeInTheDocument();
    expect(api.lists).toHaveLength(1);
    expect(api.lists[0]).toContain('status=open');
    expect(api.lists[0]).toContain(`subjectId=${OWNER.id}`);

    await userEvent.click(screen.getByText('Đã sửa trước đây'));
    expect(await screen.findByText('Sạc không vào')).toBeInTheDocument();
    expect(screen.getByText(/Đã lau chân sạc/)).toBeInTheDocument();
  });

  it('đã sửa xong: thiếu nội dung thì báo tại ô, có nội dung thì gửi đúng', async () => {
    const api = server({ open: [OPEN_TASK] });
    renderPage(<Repairs subject={OWNER} devices={[DEVICE]} />, api.handler);
    const user = userEvent.setup();
    expect(await screen.findByText('Gấp')).toBeInTheDocument();
    expect(screen.getByText('Dây bị nứt.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Đã sửa xong' }));
    await user.click(screen.getByRole('button', { name: 'Xong' }));
    expect(await screen.findByText('Vui lòng ghi đã làm gì.')).toBeInTheDocument();
    expect(api.closed).toHaveLength(0);

    await user.type(screen.getByLabelText(/Đã làm gì/), 'Đã thay dây mới');
    await user.click(screen.getByRole('button', { name: 'Xong' }));
    expect(await screen.findByText('Đã xong: Thay dây vòng tay.')).toBeInTheDocument();
    expect(api.closed).toEqual([{ reason: 'Đã thay dây mới' }]);
    await waitFor(() => expect(api.lists.length).toBeGreaterThan(1));
  });

  it('người khác vừa sửa xong (409): báo rõ, có nút tải lại, không tự gửi lại', async () => {
    const api = server({
      open: [OPEN_TASK],
      onClose: () => mockResponse(errorEnvelope('Công việc đã được đóng trước đó.', 'CONFLICT'), 409),
    });
    renderPage(<Repairs subject={OWNER} devices={[DEVICE]} />, api.handler);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Đã sửa xong' }));
    await user.type(screen.getByLabelText(/Đã làm gì/), 'Đã thay dây mới');
    await user.click(screen.getByRole('button', { name: 'Xong' }));
    expect(await screen.findByText('Công việc đã được đóng trước đó.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeInTheDocument();
    expect(api.closed).toHaveLength(1);
  });

  it('Escape hủy, không gửi gì, con trỏ về nút Đã sửa xong', async () => {
    const api = server({ open: [OPEN_TASK] });
    renderPage(<Repairs subject={OWNER} devices={[DEVICE]} />, api.handler);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Đã sửa xong' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByLabelText(/Đã làm gì/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đã sửa xong' })).toHaveFocus();
    expect(api.closed).toHaveLength(0);
  });

  it('người xem cùng chỉ xem, không báo hỏng hay đánh dấu', async () => {
    renderPage(<Repairs subject={CAREGIVER} devices={[DEVICE]} />, server({ open: [OPEN_TASK] }).handler);
    expect(await screen.findByText('Thay dây vòng tay')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đã sửa xong' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Báo hỏng' })).not.toBeInTheDocument();
  });

  it('quản trị: chỉ hiện việc của vòng đeo chưa gắn với ai, không có thì ẩn cả mục', async () => {
    const loose = { ...OPEN_TASK, id: DONE_TASK.id, subjectId: null, title: 'Kiểm tra vòng tồn kho' };
    const first = renderPage(<Repairs subject={null} />, server({ open: [OPEN_TASK, loose] }).handler);
    const list = await screen.findByRole('list', { name: 'Việc cần sửa' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText('Kiểm tra vòng tồn kho')).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: 'Đã sửa xong' })).toBeInTheDocument();
    first.unmount();

    const api = server({ open: [OPEN_TASK] });
    renderPage(<Repairs subject={null} />, api.handler);
    await waitFor(() => expect(api.lists).toHaveLength(1));
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });
});

describe('Báo hỏng', () => {
  async function open(devices: DeviceStatus[], api = server()) {
    renderPage(<Repairs subject={OWNER} devices={devices} />, api.handler);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Báo hỏng' }));
    return { user, api };
  }

  it('vòng đang mất kết nối: chọn sẵn, có cách thử trước, gửi luôn được', async () => {
    const { user, api } = await open([OFFLINE]);
    expect(screen.getByRole('radio', { name: 'Không gửi số đo' })).toBeChecked();
    expect(screen.getByText(/Thử trước: sạc vòng đeo/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Vòng đeo nào?')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText('Đã ghi: Không gửi số đo.')).toBeInTheDocument();
    expect(api.created).toEqual([
      {
        subjectId: OWNER.id,
        deviceId: DEVICE.deviceId,
        kind: 'signal_check',
        title: 'Không gửi số đo',
        priority: 50,
      },
    ]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Báo hỏng' })).toHaveFocus());
  });

  it('vòng bình thường: chưa chọn gì thì không gửi; việc khác phải ghi rõ', async () => {
    const { user, api } = await open([DEVICE]);
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText('Chọn vòng đeo bị gì.')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Việc khác' }));
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText(/Ghi rõ vòng đeo bị gì/)).toBeInTheDocument();
    expect(api.created).toHaveLength(0);

    await user.type(screen.getByLabelText('Ghi rõ'), 'Dây đeo bị lỏng');
    await user.click(screen.getByRole('checkbox', { name: 'Cần sửa gấp' }));
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    await waitFor(() =>
      expect(api.created).toEqual([
        expect.objectContaining({ kind: 'other', title: 'Dây đeo bị lỏng', priority: 90 }),
      ]),
    );
  });

  it('nhiều vòng đeo thì hỏi vòng nào và gửi đúng vòng đó', async () => {
    const second = {
      ...DEVICE,
      deviceId: '7f4d5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b',
      label: 'Vòng dự phòng',
      batteryPercent: 10,
    } as DeviceStatus;
    const { user, api } = await open([DEVICE, second]);
    await user.selectOptions(screen.getByLabelText('Vòng đeo nào?'), second.deviceId);
    expect(screen.getByRole('radio', { name: 'Mau hết pin' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    await waitFor(() =>
      expect(api.created).toEqual([expect.objectContaining({ deviceId: second.deviceId, kind: 'battery_check' })]),
    );
  });

  it('máy chủ từ chối: báo dễ hiểu, giữ nguyên những gì đã ghi', async () => {
    const { user } = await open(
      [OFFLINE],
      server({ onCreate: () => mockResponse(errorEnvelope('Bị cấm.', 'FORBIDDEN'), 403) }),
    );
    await user.type(screen.getByLabelText(/^Ghi thêm/), 'Từ tối qua');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText('Chỉ người quản lý mới báo hỏng được.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Ghi thêm/)).toHaveValue('Từ tối qua');
  });
});
