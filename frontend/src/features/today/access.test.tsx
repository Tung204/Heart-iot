import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AssistantPage } from '../assistant/AssistantPage';
import { TodayPage } from '../today/TodayPage';
import { setActiveSubjectId } from '../subjects/selection';
import {
  INCIDENT, REMINDER_DAY, SESSION, SUBJECT, SUBJECT_STATUS, errorEnvelope,
  mockResponse, reminderCompletionResult, renderPage, type FetchHandler,
} from '../../test/utils';



afterEach(() => { setActiveSubjectId(null); sessionStorage.clear(); });

function previewApi({ owner = true, ai = true, measurements = true, automatic = false } = {}) {
  const writes: string[] = [];
  const subject = {
    ...SUBJECT, role: owner ? 'owner' : 'caregiver',
    permissions: { ...SUBJECT.permissions, canViewAi: ai, canViewMeasurements: measurements },
  };
  const handler: FetchHandler = (url, init) => {
    if (init?.method && init.method !== 'GET') writes.push(url);
    if (url.endsWith('/me')) return mockResponse(SESSION);
    if (url.endsWith('/subjects')) return mockResponse({ items: [subject] });
    if (url.endsWith('/status')) return mockResponse(SUBJECT_STATUS);
    if (url.includes('/alerts')) return mockResponse({ items: [
      { ...INCIDENT, id: 'a1a1a1a1-1111-4111-8111-111111111111', state: 'acknowledged' }, INCIDENT,
    ], nextCursor: null });
    if (url.endsWith('/emergency-contacts')) return mockResponse({ items: [] });
    if (url.endsWith('/reminders/today')) {
      const completed = REMINDER_DAY.items.map((item, index) => {
        const status = index === 0 ? 'skipped' : 'done';
        return { ...item, status, completion: reminderCompletionResult(item.reminder.id, item.time, REMINDER_DAY.date, status) };
      });
      return mockResponse({ ...REMINDER_DAY, items: [...completed, { ...REMINDER_DAY.items[0], time: '20:00' }] });
    }
    if (url.endsWith('/capabilities')) return mockResponse({
      subjectId: subject.id, cannot: [],
      can: automatic ? [] : [{ id: 'care_reminder.create', label: 'Tạo lịch nhắc', description: 'Tạo nháp', available: true, requiresConfirmation: true, unavailableReason: null }],
      commands: automatic ? { careReminderCreate: true, authorization: 'explicit_request', undoWindowMinutes: 15 } : undefined,
    });
    if (url.includes('/assistant/drafts?')) return mockResponse([]);
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
  return { handler, writes };
}

describe('Hôm nay và trợ lý theo quyền', () => {
  it('mở đúng ca chưa có người nhận, giữ danh sách và tách việc bỏ qua khỏi việc đã làm', async () => {
    renderPage(<TodayPage />, previewApi().handler);
    expect(await screen.findByRole('link', { name: /Nghi ngã lúc/ })).toHaveAttribute('href', '/app/alerts/' + INCIDENT.id);
    expect(screen.getByRole('link', { name: 'Xem cảnh báo' })).toHaveAttribute('href', '/app/alerts');
    const card = await screen.findByRole('region', { name: 'Việc hôm nay' });
    // Bỏ qua không được tính là đã làm.
    expect(card).toHaveTextContent('1/3 đã làm');
    expect(card).toHaveTextContent('20:00');
    expect(screen.getByRole('link', { name: 'Đặt lịch nhắc bằng lời' })).toHaveAttribute('href', '/app/assistant');
  });

  it('người thân có đủ quyền chỉ có lối tắt hỏi dữ liệu', async () => {
    renderPage(<TodayPage />, previewApi({ owner: false }).handler);
    expect(await screen.findByRole('link', { name: /Nhịp tim 7 ngày/ })).toHaveAttribute('href', expect.stringContaining('/app/assistant?q='));
    expect(screen.queryByRole('link', { name: 'Đặt lịch nhắc bằng lời' })).not.toBeInTheDocument();
  });

  it.each([{ ai: false }, { measurements: false }])('ẩn lối tắt khi người thân thiếu quyền %j', async (permissions) => {
    renderPage(<TodayPage />, previewApi({ owner: false, ...permissions }).handler);
    await screen.findByRole('link', { name: 'Xem cảnh báo' });
    expect(screen.queryByRole('region', { name: 'Hỏi trợ lý' })).not.toBeInTheDocument();
  });

  it('không gợi ý đặt lịch hoặc mở lịch khi không có quyền', async () => {
    renderPage(<AssistantPage />, previewApi({ owner: false, measurements: false }).handler);
    await screen.findByText('Chỉ người quản lý có thể đặt lịch nhắc.');
    expect(screen.queryByRole('link', { name: 'Mở lịch nhắc' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Điền nhanh việc cần nhắc' })).not.toBeInTheDocument();
  });

  it.each([true, false])('điền nhanh không tự gửi, giữ focus và không ghi đè (tạo ngay: %s)', async (automatic) => {
    const user = userEvent.setup();
    const { handler, writes } = previewApi({ automatic });
    renderPage(<AssistantPage />, handler);
    await user.click(await screen.findByRole('button', { name: 'Đi bộ' }));
    const input = screen.getByRole('textbox');
    expect(input).toHaveFocus();
    expect(input).toHaveValue('Nhắc tôi đi bộ lúc ');
    await user.keyboard('7h');
    expect(screen.getByRole('button', { name: 'Uống nước' })).toBeDisabled();
    expect(input).toHaveValue('Nhắc tôi đi bộ lúc 7h');
    await user.clear(input);
    expect(screen.getByRole('button', { name: 'Tái khám' })).toBeEnabled();
    expect(writes).toEqual([]);
  });
});
