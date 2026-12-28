import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ASSISTANT_DISCLAIMER } from '@heart-iot/contracts/assistant';
import { AssistantPage } from './AssistantPage';
import { ReminderDraftCard, type ReminderDraft } from './ReminderDraftCard';
import { setActiveSubjectId } from '../subjects/selection';
import { errorEnvelope, mockResponse, renderPage, SUBJECT, SUBJECT_STATUS, type FetchHandler } from '../../test/utils';
import { queryKeys } from '../../lib/query';

const OWNER = { ...SUBJECT, displayName: 'Hồ sơ mẫu', permissions: { ...SUBJECT.permissions, canViewAi: true, canViewMeasurements: true } };
const SECOND = { ...OWNER, id: '2f3d4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b', displayName: 'Hồ sơ thứ hai' };
const draft = (): ReminderDraft => ({
  id: 'a1a1a1a1-1111-4111-8111-111111111111', subjectId: OWNER.id,
  capability: 'care_reminder.create', status: 'draft', previewDigest: 'a'.repeat(64),
  createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 900_000).toISOString(),
  confirmedAt: null, result: null,
  preview: { kind: 'activity', title: 'Đi bộ', times: ['08:00'], weekdays: [1, 2, 3, 4, 5], startsOn: '2026-11-26', endsOn: '2026-12-02', active: true, note: null },
});
const confirmed = (value: ReminderDraft): ReminderDraft => ({ ...value, status: 'confirmed', confirmedAt: new Date().toISOString(), result: { type: 'care_reminder', id: 'b1b1b1b1-1111-4111-8111-111111111111' } });
type Call = { url: string; method: string; body: Record<string, unknown> | undefined };
function api(options: { action?: FetchHandler; list?: ReminderDraft[]; subjects?: unknown[] } = {}) {
  const calls: Call[] = [];
  const handler: FetchHandler = (url, init) => {
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.endsWith('/subjects')) return mockResponse({ items: options.subjects ?? [OWNER] });
    if (url.endsWith('/status')) return mockResponse(SUBJECT_STATUS);
    if (url.includes('/alerts')) return mockResponse({ items: [], nextCursor: null });
    if (url.endsWith('/capabilities')) return mockResponse({ subjectId: OWNER.id, can: [{ id: 'care_reminder.create', label: 'Tạo lịch nhắc', description: 'Tạo nháp', available: true, requiresConfirmation: true, unavailableReason: null }], cannot: [] });
    if (url.includes('/assistant/drafts?')) return mockResponse(options.list ?? []);
    if (url.includes('/assistant/')) return (options.action ?? (() => mockResponse(draft())))(url, init);
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
  return { calls, handler };
}
async function create(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => expect(screen.getByRole('button', { name: 'Xem lịch' })).toBeEnabled());
  await user.type(screen.getByLabelText(/^Lời nhắc/), 'Nhắc tôi đi bộ lúc 8h thứ 2 đến thứ 6 trong 1 tuần');
  await user.click(screen.getByRole('button', { name: 'Xem lịch' }));
  return screen.findByRole('region', { name: 'Lịch nhắc: Đi bộ' });
}
function card(value: ReminderDraft, handler: FetchHandler) {
  return renderPage(<ReminderDraftCard initial={value} timezone={OWNER.timezone} available />, handler);
}
afterEach(() => { setActiveSubjectId(null); vi.useRealTimers(); });

describe('Lịch nhắc trong hội thoại chính', () => {
  it('tạo chỉ nháp, hiện đầy đủ thời hạn/múi giờ; sửa rồi xác nhận digest mới đúng một lần', async () => {
    const user = userEvent.setup();
    let current = draft();
    let finish!: (response: Response) => void;
    const { calls, handler } = api({ action: (url, init) => {
      if (init?.method === 'PATCH') {
        current = { ...current, preview: JSON.parse(String(init.body)).input, previewDigest: 'b'.repeat(64) };
      }
      if (url.endsWith('/confirm')) return new Promise((resolve) => { finish = resolve; });
      return mockResponse(current);
    } });
    const { queryClient } = renderPage(<AssistantPage />, handler);
    const region = await create(user);
    expect(region).toHaveTextContent('08:00');
    expect(region).toHaveTextContent('26/11/2026');
    expect(region).toHaveTextContent('02/12/2026');
    expect(region).toHaveTextContent('giờ Việt Nam');
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(1);
    expect(calls.at(-1)?.url).toContain('/from-text');
    await user.click(within(region).getByRole('button', { name: 'Sửa lịch' }));
    expect(screen.getByRole('textbox', { name: /^Nhắc việc gì/ })).toHaveFocus();
    fireEvent.change(screen.getByLabelText('Giờ nhắc 1'), { target: { value: '09:15' } });
    await user.click(screen.getByRole('button', { name: 'Cập nhật bản nháp' }));
    await waitFor(() => expect(region).toHaveTextContent('09:15'));
    expect(calls.some((call) => call.url.endsWith('/confirm'))).toBe(false);
    const remindersKey = queryKeys.reminders(OWNER.id);
    queryClient.setQueryData(remindersKey, { items: [] });
    await user.dblClick(screen.getByRole('button', { name: 'Xác nhận lưu lịch' }));
    expect(calls.filter((call) => call.url.endsWith('/confirm'))).toHaveLength(1);
    expect(calls.at(-1)?.body).toEqual({ previewDigest: 'b'.repeat(64) });
    await act(async () => finish(mockResponse(confirmed(current))));
    expect(await screen.findByText('Đã lưu lịch nhắc.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Xem lịch nhắc' })).toHaveAttribute('href', '/app/care');
    expect(queryClient.getQueryState(remindersKey)?.isInvalidated).toBe(true);
    expect(calls.some((call) => call.method === 'POST' && /\/reminders$/.test(call.url))).toBe(false);
  });

  it('retry sau mất phản hồi giữ requestKey, không tự gửi lại', async () => {
    const user = userEvent.setup();
    let count = 0;
    const { calls, handler } = api({ action: () => {
      if (++count === 1) throw new TypeError('Network failure');
      return mockResponse(draft());
    } });
    renderPage(<AssistantPage />, handler);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Xem lịch' })).toBeEnabled());
    await user.type(screen.getByLabelText(/^Lời nhắc/), 'nhắc tôi đi bộ lúc 8h');
    await user.click(screen.getByRole('button', { name: 'Xem lịch' }));
    expect(await screen.findByText('Chưa tạo được bản nháp')).toBeVisible();
    expect(count).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Xem lịch' }));
    await screen.findByRole('region', { name: 'Lịch nhắc: Đi bộ' });
    const writes = calls.filter((call) => call.method === 'POST');
    expect(writes).toHaveLength(2);
    expect(writes[0]?.body?.requestKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(writes[1]?.body).toEqual(writes[0]?.body);
  });

  it('khôi phục nháp còn hạn; hủy chỉ gọi cancel, không tạo lịch', async () => {
    const user = userEvent.setup();
    const value = draft();
    const { calls, handler } = api({ list: [value], action: () => mockResponse({ ...value, status: 'cancelled' }) });
    renderPage(<AssistantPage />, handler);
    await user.click(await screen.findByRole('button', { name: 'Hủy nháp' }));
    expect(await screen.findByText('Nháp đã hủy; không tạo lịch nhắc.')).toBeVisible();
    expect(calls.filter((call) => call.method === 'POST').map((call) => call.url)).toEqual([`/api/v1/assistant/drafts/${value.id}/cancel`]);
  });

  it('retry tạo nháp sau khi hỏi dữ liệu vẫn giữ requestKey cũ', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    const { calls, handler } = api({ action: (url) => {
      if (url.endsWith('/ask')) return mockResponse({ answer: 'Chưa đủ dữ liệu.', status: 'degraded', provider: 'template', model: null, disclaimer: ASSISTANT_DISCLAIMER, sources: [] });
      if (++attempts === 1) throw new TypeError('Lost response');
      return mockResponse(draft());
    } });
    renderPage(<AssistantPage />, handler);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Xem lịch' })).toBeEnabled());
    const request = 'nhắc tôi đi bộ lúc 8h';
    await user.type(screen.getByLabelText(/^Lời nhắc/), request);
    await user.click(screen.getByRole('button', { name: 'Xem lịch' }));
    await screen.findByText('Chưa tạo được bản nháp');
    await user.click(screen.getByRole('button', { name: 'Hỏi dữ liệu' }));
    await user.click(screen.getByRole('button', { name: 'Bước chân hôm nay' }));
    expect(screen.getByLabelText(/^Câu hỏi/)).toHaveValue('Hôm nay đi được bao nhiêu bước?');
    expect(calls.some((call) => call.url.endsWith('/ask'))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Gửi câu hỏi' }));
    await screen.findByText('Chưa đủ dữ liệu.');
    await user.click(screen.getByRole('button', { name: 'Đặt lịch nhắc' }));
    await user.type(screen.getByLabelText(/^Lời nhắc/), request);
    await user.click(screen.getByRole('button', { name: 'Xem lịch' }));
    await screen.findByRole('region', { name: 'Lịch nhắc: Đi bộ' });
    const writes = calls.filter((call) => call.url.endsWith('/from-text'));
    expect(writes).toHaveLength(2);
    expect(writes[1]?.body).toEqual(writes[0]?.body);
  });

  it.each(['conflict', 'edit-network'] as const)('%s: khóa xác nhận tới khi đọc lại nháp', async (scenario) => {
    const user = userEvent.setup();
    const value = draft();
    const next = { ...value, preview: { ...value.preview, title: 'Lịch được sửa ở tab khác' }, previewDigest: 'c'.repeat(64) };
    const writes: string[] = [];
    card(value, (url, init) => {
      if (init?.method === 'PATCH') throw new TypeError('Lost response');
      if (init?.method === 'POST') {
        writes.push(url);
        return mockResponse(errorEnvelope('Nháp đã đổi.', 'CONFLICT'), 409);
      }
      return mockResponse(next);
    });
    if (scenario === 'conflict') await user.click(screen.getByRole('button', { name: 'Xác nhận lưu lịch' }));
    else {
      await user.click(screen.getByRole('button', { name: 'Sửa lịch' }));
      await user.click(screen.getByRole('button', { name: 'Cập nhật bản nháp' }));
    }
    const refresh = await screen.findByRole('button', { name: 'Tải lại nháp' });
    expect(screen.queryByRole('button', { name: 'Xác nhận lưu lịch' })).not.toBeInTheDocument();
    await user.click(refresh);
    expect(await screen.findByRole('heading', { name: 'Lịch được sửa ở tab khác' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Xác nhận lưu lịch' })).toBeEnabled();
    expect(writes).toHaveLength(scenario === 'conflict' ? 1 : 0);
  });

  it('hết hạn khi tab đang mở: bỏ nút xác nhận và không gửi request', async () => {
    vi.useFakeTimers();
    const value = { ...draft(), expiresAt: new Date(Date.now() + 1000).toISOString() };
    const handler = vi.fn(() => mockResponse(confirmed(value)));
    card(value, handler);
    expect(screen.getByRole('button', { name: 'Xác nhận lưu lịch' })).toBeEnabled();
    await act(async () => vi.advanceTimersByTime(1001));
    expect(screen.getByText('Nháp đã hết hạn')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Xác nhận lưu lịch' })).not.toBeInTheDocument();
    expect(handler).not.toHaveBeenCalled();
  });

  it('403 khi xác nhận: ẩn nội dung nháp và chặn thao tác tiếp', async () => {
    const user = userEvent.setup();
    card(draft(), () => mockResponse(errorEnvelope('Quyền đã thay đổi.', 'FORBIDDEN'), 403));
    await user.click(screen.getByRole('button', { name: 'Xác nhận lưu lịch' }));
    expect(await screen.findByText('Không còn truy cập được nháp')).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Lịch nhắc: Đi bộ' })).not.toBeInTheDocument();
  });

  it('caregiver không gọi action API; hỏi dữ liệu vẫn dùng ask', async () => {
    const user = userEvent.setup();
    const { calls, handler } = api({ subjects: [{ ...OWNER, role: 'caregiver' }], action: () => mockResponse({ answer: 'Chưa đủ dữ liệu tổng hợp.', status: 'degraded', provider: 'template', model: null, disclaimer: ASSISTANT_DISCLAIMER, sources: [] }) });
    renderPage(<AssistantPage />, handler);
    await user.type(await screen.findByLabelText(/^Câu hỏi/), 'Nhịp tim hôm nay?');
    await user.click(screen.getByRole('button', { name: 'Gửi câu hỏi' }));
    expect(await screen.findByText('Chưa đủ dữ liệu tổng hợp.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Đặt lịch nhắc' })).toBeDisabled();
    expect(calls.filter((call) => call.url.includes('/assistant/')).map((call) => call.url)).toEqual([`/api/v1/subjects/${OWNER.id}/assistant/ask`]);
  });

  it('A → B → A: phản hồi tạo nháp về muộn không hiện trong lượt mới', async () => {
    const user = userEvent.setup();
    let finish!: (response: Response) => void;
    const { handler } = api({ subjects: [OWNER, SECOND], action: () => new Promise((resolve) => { finish = resolve; }) });
    renderPage(<><button onClick={() => setActiveSubjectId(SECOND.id)}>Chọn B</button><button onClick={() => setActiveSubjectId(OWNER.id)}>Chọn A</button><AssistantPage /></>, handler);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Xem lịch' })).toBeEnabled());
    await user.type(screen.getByLabelText(/^Lời nhắc/), 'nhắc tôi đi bộ lúc 8h');
    await user.click(screen.getByRole('button', { name: 'Xem lịch' }));
    await user.click(screen.getByRole('button', { name: 'Chọn B' }));
    await screen.findByLabelText('Lời nhắc cho Hồ sơ thứ hai');
    await user.click(screen.getByRole('button', { name: 'Chọn A' }));
    await screen.findByLabelText('Lời nhắc cho Hồ sơ mẫu');
    await act(async () => finish(mockResponse(draft())));
    expect(screen.queryByRole('region', { name: 'Lịch nhắc: Đi bộ' })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Lời nhắc/)).toHaveValue('');
  });

  it('màn chính đã bật đặt lịch, tải quyền/nháp và không còn nhãn preview', async () => {
    const { calls, handler } = api();
    renderPage(<AssistantPage />, handler);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Xem lịch' })).toBeEnabled());
    expect(screen.getByRole('button', { name: 'Đặt lịch nhắc' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Xem trước')).not.toBeInTheDocument();
    expect(calls.filter((call) => call.url.includes('/assistant/')).map((call) => call.url)).toEqual([`/api/v1/subjects/${OWNER.id}/assistant/capabilities`, `/api/v1/subjects/${OWNER.id}/assistant/drafts?limit=50`]);
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });
});
