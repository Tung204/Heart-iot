import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AssistantCommandResponse, AssistantPlanContent } from '@heart-iot/contracts/assistant';
import { AssistantPage } from './AssistantPage';
import { setActiveSubjectId } from '../subjects/selection';
import { errorEnvelope, mockResponse, renderPage, SUBJECT, USER, type FetchHandler } from '../../test/utils';

const SECOND = { ...SUBJECT, id: '2f3d4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b', displayName: 'Hồ sơ B' };
const KEY = 'a1a1a1a1-1111-4111-8111-111111111111';
const reminder = { kind: 'activity' as const, title: 'Đi bộ mẫu', note: null, times: ['07:00'], weekdays: [1, 2, 3, 4, 5], startsOn: '2090-01-01', endsOn: '2090-01-14', active: true };
const ready: AssistantPlanContent = { schemaVersion: 1, status: 'ready', message: 'Đề xuất hai tuần.', reminders: [reminder] };
const storageKey = `assistant-command-v1:${USER.id}:${SUBJECT.id}:${SUBJECT.timezone}`;
function reply(status: AssistantCommandResponse['status'] = 'created', key = KEY): AssistantCommandResponse {
  return { schemaVersion: 1, requestKey: key, subjectId: SUBJECT.id, status, message: status === 'created' ? 'Đã tạo 1 lịch nhắc.' : status === 'undone' ? 'Đã gỡ 1 lịch vừa tạo.' : status === 'clarification' ? 'Bạn muốn được nhắc lúc mấy giờ?' : 'Đây là đề xuất, chưa tạo lịch.',
    reminders: status === 'created' ? [{ ...reminder, overdueAfterMinutes: null, id: KEY, subjectId: SUBJECT.id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }] : [],
    plan: { schemaVersion: 1, context: { today: '2026-11-26', timezone: SUBJECT.timezone }, model: 'fake', provider: 'openai-compatible', result: status === 'clarification' ? { schemaVersion: 1, status: 'clarification', message: 'Bạn muốn được nhắc lúc mấy giờ?', reminders: [] } : ready },
    createdAt: new Date().toISOString(), undoUntil: status === 'created' ? new Date(Date.now() + 900_000).toISOString() : null,
  };
}
function api(action: FetchHandler) {
  const calls: { url: string; method: string; body?: Record<string, unknown> }[] = [];
  const handler: FetchHandler = (url, init) => {
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.endsWith('/me')) return mockResponse({ user: USER });
    if (url.endsWith('/subjects')) return mockResponse({ items: [SUBJECT, SECOND] });
    if (url.endsWith('/capabilities')) return mockResponse({ subjectId: SUBJECT.id, can: [], cannot: [], commands: { careReminderCreate: true, authorization: 'explicit_request', undoWindowMinutes: 15 } });
    if (url.endsWith('/assistant/conversations')) return mockResponse({ items: [] });
    return action(url, init);
  };
  return { calls, handler };
}
async function send(user: ReturnType<typeof userEvent.setup>, text = 'Đặt lịch đi bộ 7h ngày thường trong hai tuần') {
  await waitFor(() => expect(screen.getByRole('textbox')).toBeEnabled());
  fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
  await user.click(screen.getByRole('button', { name: 'Gửi' }));
}
beforeEach(() => sessionStorage.clear());
afterEach(() => { setActiveSubjectId(null); sessionStorage.clear(); });

describe('Trợ lý — nói là tạo lịch ngay (FR-21)', () => {
  it('dữ liệu khôi phục hỏng chặn gửi mới và giữ dữ liệu để kiểm tra', async () => {
    sessionStorage.setItem(storageKey, '{invalid');
    const { calls, handler } = api(() => mockResponse(reply()));
    renderPage(<AssistantPage />, handler);
    await screen.findByText('Không đọc được yêu cầu trước đó. Hãy kiểm tra lịch trong mục Lịch nhắc trước khi tiếp tục.');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
    expect(sessionStorage.getItem(storageKey)).toBe('{invalid');
  });

  it('một lần gửi có lịch đã lưu và nút gỡ; lệnh mới không mang history đã thực hiện', async () => {
    const user = userEvent.setup();
    const { calls, handler } = api((url, init) => mockResponse(url.endsWith('/undo') ? reply('undone', url.split('/').at(-2)) : reply('created', JSON.parse(String(init?.body)).requestKey)));
    renderPage(<AssistantPage />, handler);
    await screen.findByRole('textbox'); await send(user);
    await screen.findByRole('region', { name: 'Lịch đã tạo' });
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
    // Có kết quả rồi thì tab không giữ lại gì; cuộc trò chuyện nằm ở máy chủ.
    expect(sessionStorage.getItem(storageKey)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Gỡ lịch vừa tạo' }));
    await screen.findByText('Đã gỡ 1 lịch vừa tạo.');
    await send(user, 'Tạo lịch mới 9h');
    await screen.findByRole('region', { name: 'Lịch đã tạo' });
    expect(calls.filter((c) => c.url.endsWith('/commands'))[1]!.body!.history).toEqual([]);
    expect(calls.some((c) => /drafts|confirm/.test(c.url))).toBe(false);
  });

  it('clarification giữ ngữ cảnh cho lời đáp; đề xuất chưa có nút gỡ', async () => {
    const user = userEvent.setup(); let turns = 0;
    const { calls, handler } = api((_url, init) => mockResponse(reply(++turns === 1 ? 'clarification' : 'proposal', JSON.parse(String(init?.body)).requestKey)));
    renderPage(<AssistantPage />, handler);
    await screen.findByRole('textbox'); await send(user, 'Gợi ý lịch đi bộ');
    await screen.findByText('Bạn muốn được nhắc lúc mấy giờ?');
    await send(user, '7h ngày thường');
    await screen.findByRole('region', { name: 'Lịch đề xuất' });
    expect(calls.filter((c) => c.method === 'POST')[1]!.body!.history).toEqual([{ text: 'Gợi ý lịch đi bộ', reply: reply('clarification').plan!.result }]);
    expect(screen.queryByRole('button', { name: 'Gỡ lịch vừa tạo' })).not.toBeInTheDocument();
  });

  it('đề xuất có nút đồng ý: một chạm gửi câu đồng ý kèm đề xuất trước đó, không gửi hai lần', async () => {
    const user = userEvent.setup(); let turns = 0;
    const { calls, handler } = api((_url, init) => mockResponse(reply(++turns === 1 ? 'proposal' : 'created', JSON.parse(String(init?.body)).requestKey)));
    renderPage(<AssistantPage />, handler);
    await screen.findByRole('textbox'); await send(user, 'Gợi ý lịch đi bộ');
    const proposal = await screen.findByRole('region', { name: 'Lịch đề xuất' });
    expect(proposal).toHaveTextContent('07:00');
    expect(screen.getByText('Đây là đề xuất, chưa tạo lịch.')).toBeVisible();
    await user.dblClick(screen.getByRole('button', { name: /^Tạo (\d+ )?lịch này$/ }));
    await screen.findByRole('region', { name: 'Lịch đã tạo' });
    const posts = calls.filter((c) => c.method === 'POST');
    expect(posts).toHaveLength(2);
    expect(posts[1]!.body).toMatchObject({ text: 'Đồng ý, tạo lịch này.', mode: 'accept', history: [{ text: 'Gợi ý lịch đi bộ' }] });
    expect(posts[1]!.body!.requestKey).not.toBe(posts[0]!.body!.requestKey);
    expect(screen.queryByRole('button', { name: /^Tạo (\d+ )?lịch này$/ })).not.toBeInTheDocument();
  });

  it('mất phản hồi khóa yêu cầu mới và retry giữ nguyên key/payload', async () => {
    const user = userEvent.setup(); let tries = 0;
    const { calls, handler } = api((_url, init) => { if (++tries === 1) throw new TypeError('lost response'); return mockResponse(reply('created', JSON.parse(String(init?.body)).requestKey)); });
    renderPage(<AssistantPage />, handler);
    await screen.findByRole('textbox'); await send(user);
    await screen.findByRole('button', { name: 'Kiểm tra lại' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Kiểm tra lại' }));
    await screen.findByRole('region', { name: 'Lịch đã tạo' });
    const posts = calls.filter((c) => c.method === 'POST'); expect(posts[1]!.body).toEqual(posts[0]!.body);
  });

  it('reload tra receipt đã commit bằng GET, không tự gửi lệnh lại', async () => {
    sessionStorage.setItem(storageKey, JSON.stringify({ receiptKey: KEY, pending: { schemaVersion: 1, requestKey: KEY, text: 'Yêu cầu tổng hợp', history: [] } }));
    const { calls, handler } = api(() => mockResponse(reply()));
    renderPage(<AssistantPage />, handler);
    await screen.findByRole('region', { name: 'Lịch đã tạo' });
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    expect(sessionStorage.getItem(storageKey)).toBeNull();
  });

  it('reload pending cho retry đúng key, không cho tạo yêu cầu mới', async () => {
    const input = { schemaVersion: 1, requestKey: KEY, text: 'Yêu cầu tổng hợp', history: [] };
    sessionStorage.setItem(storageKey, JSON.stringify({ receiptKey: KEY, pending: input }));
    const { calls, handler } = api((_url, init) => mockResponse(reply(init?.method === 'POST' ? 'created' : 'processing')));
    const user = userEvent.setup(); renderPage(<AssistantPage />, handler);
    await screen.findByRole('button', { name: 'Kiểm tra lại' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Kiểm tra lại' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Kiểm tra lại' }));
    await screen.findByRole('region', { name: 'Lịch đã tạo' });
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual(input);
  });

  it('tải lại mà máy chủ chưa từng nhận yêu cầu: trả câu về ô nhập, không khóa', async () => {
    sessionStorage.setItem(storageKey, JSON.stringify({ receiptKey: KEY, pending: { schemaVersion: 1, requestKey: KEY, text: 'Nhắc uống nước lúc 9h', history: [] } }));
    const { calls, handler } = api(() => mockResponse(errorEnvelope('Không tìm thấy dữ liệu.', 'NOT_FOUND'), 404));
    renderPage(<AssistantPage />, handler);
    expect(await screen.findByDisplayValue('Nhắc uống nước lúc 9h')).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Kiểm tra lại' })).not.toBeInTheDocument();
    expect(sessionStorage.getItem(storageKey)).toBeNull();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('máy chủ từ chối nội dung (422): báo lỗi, giữ câu để sửa, gửi lại bằng mã mới', async () => {
    const user = userEvent.setup(); let tries = 0;
    const { calls, handler } = api((_url, init) => ++tries === 1
      ? mockResponse(errorEnvelope('Dữ liệu chưa hợp lệ.', 'VALIDATION_FAILED'), 422)
      : mockResponse(reply('created', JSON.parse(String(init?.body)).requestKey)));
    renderPage(<AssistantPage />, handler);
    await screen.findByRole('textbox'); await send(user);
    expect(await screen.findByText('Chưa gửi được')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('Đặt lịch đi bộ 7h ngày thường trong hai tuần');
    expect(sessionStorage.getItem(storageKey)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    await screen.findByRole('region', { name: 'Lịch đã tạo' });
    const posts = calls.filter((c) => c.method === 'POST');
    expect(posts[1]!.body!.requestKey).not.toBe(posts[0]!.body!.requestKey);
  });

  it('câu gợi ý còn thiếu giờ: nhắc thêm giờ tại chỗ, không gửi đi', async () => {
    const user = userEvent.setup();
    const { calls, handler } = api(() => mockResponse(reply()));
    renderPage(<AssistantPage />, handler);
    await user.click(await screen.findByRole('button', { name: 'Đặt lịch nhắc' }));
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(screen.getByText(/Thêm giờ vào cuối câu/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it.each([401, 403, 404])('quyền %s bị mất ẩn dữ liệu và xóa retry', async (status) => {
    const user = userEvent.setup();
    const { handler } = api(() => mockResponse(errorEnvelope('Mất quyền'), status));
    renderPage(<AssistantPage />, handler);
    await screen.findByRole('textbox'); await send(user);
    await screen.findByText('Không còn quyền tạo lịch');
    expect(screen.queryByRole('log')).not.toBeInTheDocument(); expect(sessionStorage.getItem(storageKey)).toBeNull();
  });

  it('đổi hồ sơ bỏ phản hồi muộn, giữ key của yêu cầu cũ để lần quay lại kiểm tra', async () => {
    const user = userEvent.setup(); let finish!: (value: Response) => void;
    const { handler } = api(() => new Promise((r) => { finish = r; }));
    setActiveSubjectId(SUBJECT.id); renderPage(<AssistantPage />, handler);
    await screen.findByRole('textbox'); await send(user);
    act(() => setActiveSubjectId(SECOND.id));
    await screen.findByRole('textbox');
    await act(async () => finish(mockResponse(reply())));
    expect(screen.queryByRole('region', { name: 'Lịch đã tạo' })).not.toBeInTheDocument();
    expect(sessionStorage.getItem(storageKey)).toContain('pending');
  });

  it('undo conflict giữ kết quả và báo lỗi, không tự gỡ từng lịch', async () => {
    const user = userEvent.setup();
    const { calls, handler } = api((url) => url.endsWith('/undo') ? mockResponse(errorEnvelope('Một lịch đã được sửa.', 'CONFLICT'), 409) : mockResponse(reply()));
    renderPage(<AssistantPage />, handler);
    await screen.findByRole('textbox'); await send(user);
    await user.click(await screen.findByRole('button', { name: 'Gỡ lịch vừa tạo' }));
    await screen.findByText('Một lịch đã được sửa.');
    expect(screen.getByRole('region', { name: 'Lịch đã tạo' })).toBeVisible();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(2);
  });

  it('AI không phản hồi: có lối đặt lịch theo mẫu câu, không bị kẹt', async () => {
    const user = userEvent.setup();
    const { handler } = api((url, init) =>
      url.includes('/drafts')
        ? mockResponse([])
        : mockResponse({
            ...reply('proposal', JSON.parse(String(init?.body)).requestKey),
            status: 'unavailable',
            message: 'Trợ lý AI chưa phản hồi.',
            plan: null,
          }),
    );
    renderPage(<AssistantPage />, handler);
    await screen.findByRole('textbox');
    await send(user);
    await user.click(await screen.findByRole('button', { name: 'Đặt theo mẫu câu' }));
    // Câu cũ quay lại ô nhập để gửi theo mẫu, không phải gõ lại.
    expect(screen.getByRole('textbox')).toHaveValue('Đặt lịch đi bộ 7h ngày thường trong hai tuần');
  });

  it('chưa cấu hình AI: dùng luồng nháp theo mẫu câu, không gọi lệnh tự động', async () => {
    const { calls, handler } = api(() => mockResponse([]));
    renderPage(<AssistantPage />, (url, init) =>
      url.endsWith('/capabilities')
        ? mockResponse({ subjectId: SUBJECT.id, can: [{ id: 'care_reminder.create', label: 'Tạo lịch nhắc', description: 'Tạo nháp', available: true, requiresConfirmation: true, unavailableReason: null }], cannot: [], commands: { careReminderCreate: false, authorization: 'explicit_request', undoWindowMinutes: 15 } })
        : handler(url, init),
    );
    await screen.findByRole('button', { name: 'Đặt lịch nhắc' });
    expect(screen.queryByRole('button', { name: 'Chụp đơn thuốc để đặt lịch' })).not.toBeInTheDocument();
    await send(userEvent.setup());
    await waitFor(() => expect(calls.some((call) => call.url.endsWith('/from-text'))).toBe(true));
    expect(calls.some((call) => call.url.includes('/commands'))).toBe(false);
  });
});
