import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AssistantDraft } from '@heart-iot/contracts/assistant';
import { AssistantDraftsSection } from './AssistantDraftsSection';
import { AssistantPage } from './AssistantPage';
import {
  errorEnvelope,
  mockResponse,
  renderPage,
  SUBJECT,
  SUBJECT_STATUS,
} from '../../test/utils';

const REMINDER_DRAFT: AssistantDraft = {
  id: 'd1111111-1111-4111-8111-111111111111',
  subjectId: SUBJECT.id,
  capability: 'care_reminder.create',
  status: 'draft',
  preview: {
    kind: 'medication',
    title: 'Uống thuốc sáng',
    note: null,
    times: ['08:00'],
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    startsOn: '2026-11-30',
    endsOn: null,
    active: true,
  },
  previewDigest: 'a'.repeat(64),
  expiresAt: '2026-11-30T04:15:00.000Z',
  createdAt: '2026-11-30T04:00:00.000Z',
  confirmedAt: null,
  result: null,
};

const TASK_DRAFT: AssistantDraft = {
  id: 'd2222222-2222-4222-8222-222222222222',
  subjectId: SUBJECT.id,
  capability: 'maintenance_task.create',
  status: 'draft',
  preview: {
    deviceId: SUBJECT_STATUS.devices[0]!.deviceId,
    kind: 'battery_check',
    title: 'Kiểm tra pin vòng tay',
    priority: 60,
    notes: 'Sạc đầy trước cuối tuần',
  },
  previewDigest: 'b'.repeat(64),
  expiresAt: '2026-11-30T04:15:00.000Z',
  createdAt: '2026-11-30T04:00:00.000Z',
  confirmedAt: null,
  result: null,
};

const CAPABILITIES = {
  subjectId: SUBJECT.id,
  can: [
    {
      id: 'care_reminder.create' as const,
      label: 'Tạo nháp lịch nhắc chăm sóc',
      description: 'Soạn lịch nhắc để xem trước rồi mới lưu.',
      requiresConfirmation: true as const,
      available: false,
      unavailableReason: 'Chỉ chủ hồ sơ mới được tạo hành động này.',
    },
  ],
  cannot: [
    {
      id: 'alert.acknowledge',
      label: 'Tự xác nhận cảnh báo',
      reason: 'Chỉ người có quyền mới được xác nhận; trợ lý không thay người trực cảnh báo.',
    },
  ],
};

describe('AssistantDraftsSection — FR-21 nháp hành động có kiểm soát', () => {
  it('chủ hồ sơ khôi phục nháp còn hạn, sửa inline (PATCH) và xác nhận lưu (POST confirm)', async () => {
    const user = userEvent.setup();
    let drafts: AssistantDraft[] = [REMINDER_DRAFT];
    let patchedTitle = '';

    renderPage(
      <AssistantDraftsSection
        subjectId={SUBJECT.id}
        subjectName={SUBJECT.displayName}
        subjectTimezone={SUBJECT.timezone}
        isOwner
        incomingReminderText={null}
        onConsumeIncomingText={() => {}}
      />,
      (url, init) => {
        const method = init?.method ?? 'GET';
        if (url.endsWith('/assistant/drafts') && method === 'GET') {
          return mockResponse(drafts);
        }
        if (url.endsWith(`/assistant/drafts/${REMINDER_DRAFT.id}`) && method === 'PATCH') {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            input: typeof REMINDER_DRAFT.preview;
          };
          patchedTitle = body.input.title;
          drafts = [{ ...REMINDER_DRAFT, preview: body.input }];
          return mockResponse(drafts[0]);
        }
        if (url.endsWith(`/assistant/drafts/${REMINDER_DRAFT.id}/confirm`) && method === 'POST') {
          const confirmed: AssistantDraft = {
            ...drafts[0]!,
            status: 'confirmed',
            confirmedAt: '2026-11-30T04:05:00.000Z',
            result: { type: 'care_reminder', id: 'a1a1a1a1-1111-4111-8111-111111111111' },
          };
          drafts = [];
          return mockResponse(confirmed);
        }
        return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
      },
    );

    expect(await screen.findByText('Nháp đang chờ xác nhận (1)')).toBeInTheDocument();
    expect(screen.getByText('Uống thuốc sáng')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sửa nháp' }));
    const titleInput = await screen.findByLabelText(/^Tiêu đề/);
    await user.clear(titleInput);
    await user.type(titleInput, 'Uống thuốc huyết áp sáng');
    await user.click(screen.getByRole('button', { name: 'Lưu chỉnh sửa nháp' }));

    expect(await screen.findByText('Đã cập nhật bản nháp')).toBeInTheDocument();
    expect(patchedTitle).toBe('Uống thuốc huyết áp sáng');
    expect(await screen.findByText('Uống thuốc huyết áp sáng')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Xác nhận lưu' }));
    expect(await screen.findByText('Đã lưu lịch nhắc chăm sóc')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mở Nhắc chăm sóc →' })).toHaveAttribute(
      'href',
      '/app/care',
    );
  });

  it('parser trả 422 → hiện giải thích và nút 1 chạm chuyển sang biểu mẫu lịch nhắc', async () => {
    const user = userEvent.setup();
    renderPage(
      <AssistantDraftsSection
        subjectId={SUBJECT.id}
        subjectName={SUBJECT.displayName}
        subjectTimezone={SUBJECT.timezone}
        isOwner
        incomingReminderText={null}
        onConsumeIncomingText={() => {}}
      />,
      (url, init) => {
        const method = init?.method ?? 'GET';
        if (url.endsWith('/assistant/drafts') && method === 'GET') return mockResponse([]);
        if (url.endsWith('/assistant/drafts/from-text') && method === 'POST') {
          return mockResponse(
            errorEnvelope(
              'Trợ lý chưa hỗ trợ khoảng thời gian như “trong 7 ngày”; hãy dùng biểu mẫu.',
              'VALIDATION_FAILED',
            ),
            422,
          );
        }
        return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
      },
    );

    await user.click(await screen.findByRole('button', { name: 'Nháp lịch nhắc' }));
    await user.type(
      screen.getByLabelText(/Yêu cầu nhắc chăm sóc/),
      'Nhắc tôi uống thuốc lúc 8h trong 7 ngày',
    );
    await user.click(screen.getByRole('button', { name: 'Tạo nháp xem trước' }));

    expect(await screen.findByText(/chưa hỗ trợ khoảng thời gian/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mở biểu mẫu lịch nhắc' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Soạn nháp lịch nhắc bằng biểu mẫu' })).toBeInTheDocument();
  });

  it('chủ hồ sơ tạo nháp việc bảo trì từ form thiết bị rồi hủy nháp', async () => {
    const user = userEvent.setup();
    let drafts: AssistantDraft[] = [];
    renderPage(
      <AssistantDraftsSection
        subjectId={SUBJECT.id}
        subjectName={SUBJECT.displayName}
        subjectTimezone={SUBJECT.timezone}
        isOwner
        incomingReminderText={null}
        onConsumeIncomingText={() => {}}
      />,
      (url, init) => {
        const method = init?.method ?? 'GET';
        if (url.endsWith('/assistant/drafts') && method === 'GET') return mockResponse(drafts);
        if (url.endsWith('/devices') && method === 'GET') {
          return mockResponse({ items: SUBJECT_STATUS.devices });
        }
        if (url.endsWith('/assistant/drafts') && method === 'POST') {
          drafts = [TASK_DRAFT];
          return mockResponse(TASK_DRAFT, 201);
        }
        if (url.endsWith(`/assistant/drafts/${TASK_DRAFT.id}/cancel`) && method === 'POST') {
          drafts = [];
          return mockResponse({ ...TASK_DRAFT, status: 'cancelled' });
        }
        return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
      },
    );

    await user.click(await screen.findByRole('button', { name: 'Nháp việc bảo trì' }));
    await user.type(await screen.findByLabelText(/^Tiêu đề công việc/), 'Kiểm tra pin vòng tay');
    await user.click(screen.getByRole('button', { name: 'Tạo nháp xem trước' }));

    expect(await screen.findByText('Nháp đang chờ xác nhận (1)')).toBeInTheDocument();
    expect(screen.getByText('Kiểm tra pin vòng tay')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Hủy nháp' }));
    expect(await screen.findByText('Đã hủy nháp')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText('Nháp đang chờ xác nhận (1)')).not.toBeInTheDocument(),
    );
  });

  it('người thân không thấy nút tạo nháp, không gọi /drafts nhưng xem được ranh giới can/cannot', async () => {
    const user = userEvent.setup();
    let draftCalls = 0;
    let capsCalls = 0;

    renderPage(
      <AssistantDraftsSection
        subjectId={SUBJECT.id}
        subjectName={SUBJECT.displayName}
        subjectTimezone={SUBJECT.timezone}
        isOwner={false}
        incomingReminderText={null}
        onConsumeIncomingText={() => {}}
      />,
      (url) => {
        if (url.includes('/assistant/drafts')) {
          draftCalls += 1;
          return mockResponse(errorEnvelope('Cấm.', 'FORBIDDEN'), 403);
        }
        if (url.includes('/assistant/capabilities')) {
          capsCalls += 1;
          return mockResponse(CAPABILITIES);
        }
        return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
      },
    );

    expect(screen.queryByRole('button', { name: 'Nháp lịch nhắc' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nháp việc bảo trì' })).not.toBeInTheDocument();
    expect(draftCalls).toBe(0);
    expect(capsCalls).toBe(0);

    await user.click(screen.getByText('Trợ lý có thể và không thể làm gì'));
    expect(await screen.findByText(/Chỉ chủ hồ sơ mới được tạo hành động này/)).toBeInTheDocument();
    expect(screen.getByText(/Tự xác nhận cảnh báo/)).toBeInTheDocument();
    expect(capsCalls).toBe(1);
    expect(draftCalls).toBe(0);
  });

  it('trên AssistantPage, gõ “Nhắc tôi…” gợi ý chuyển 1 chạm sang tạo nháp lịch nhắc', async () => {
    const user = userEvent.setup();
    let drafts: AssistantDraft[] = [];
    let fromTextCalled = false;

    renderPage(<AssistantPage />, (url, init) => {
      const method = init?.method ?? 'GET';
      if (url.endsWith('/subjects')) {
        return mockResponse({
          items: [{ ...SUBJECT, permissions: { ...SUBJECT.permissions, canViewAi: true } }],
        });
      }
      if (url.endsWith('/status')) return mockResponse(SUBJECT_STATUS);
      if (url.includes('/alerts')) return mockResponse({ items: [], nextCursor: null });
      if (url.endsWith('/reminders/today')) {
        return mockResponse({ date: '2026-11-30', timezone: SUBJECT.timezone, items: [] });
      }
      if (url.endsWith('/assistant/drafts') && method === 'GET') return mockResponse(drafts);
      if (url.endsWith('/assistant/drafts/from-text') && method === 'POST') {
        fromTextCalled = true;
        drafts = [REMINDER_DRAFT];
        return mockResponse(REMINDER_DRAFT, 201);
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    const composer = await screen.findByLabelText(/^Câu hỏi/);
    await user.type(composer, 'Nhắc tôi uống thuốc sáng lúc 8h hằng ngày');
    const switchBtn = await screen.findByRole('button', {
      name: 'Tạo nháp lịch nhắc từ câu này',
    });
    await user.click(switchBtn);

    expect(fromTextCalled).toBe(true);
    const region = await screen.findByRole('region', { name: 'Nháp chờ xác nhận' });
    expect(within(region).getByText('Uống thuốc sáng')).toBeInTheDocument();
  });
});
