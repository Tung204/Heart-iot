import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ASSISTANT_DISCLAIMER } from '@heart-iot/contracts/assistant';
import { setActiveSubjectId } from '../subjects/selection';
import { errorEnvelope, mockResponse, renderApp, SESSION, SUBJECT, type FetchHandler } from '../../test/utils';

const OLD = 'c1c1c1c1-1111-4111-8111-111111111111';
const answer = (text: string) => ({ answer: text, status: 'ready', provider: 'template', model: null, disclaimer: ASSISTANT_DISCLAIMER, sources: [] });
const PROPOSAL = {
  schemaVersion: 1, requestKey: 'd1d1d1d1-1111-4111-8111-111111111111', subjectId: SUBJECT.id, status: 'clarification',
  message: 'Nhắc lúc mấy giờ?', reminders: [], createdAt: '2026-12-20T02:00:00.000Z', undoUntil: null,
  plan: {
    schemaVersion: 1, context: { today: '2026-12-20', timezone: SUBJECT.timezone }, provider: 'rules', model: null,
    result: { schemaVersion: 1, status: 'clarification', message: 'Nhắc lúc mấy giờ?', reminders: [] },
  },
};

function api(options: { missing?: boolean } = {}) {
  const calls: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];
  let items = [{ id: OLD, title: 'Hôm qua uống thuốc chưa?', updatedAt: '2026-12-20T02:00:00.000Z' }];
  const handler: FetchHandler = (url, init) => {
    const method = init?.method ?? 'GET';
    calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.endsWith('/me')) return mockResponse(SESSION);
    if (url.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
    if (url.endsWith('/capabilities')) return mockResponse({ subjectId: SUBJECT.id, can: [], cannot: [], commands: { careReminderCreate: true, authorization: 'explicit_request', undoWindowMinutes: 15 } });
    if (url.endsWith('/ask')) {
      const body = JSON.parse(String(init?.body)) as { question: string; conversationId: string };
      if (!items.some((item) => item.id === body.conversationId)) {
        items = [{ id: body.conversationId, title: body.question, updatedAt: new Date().toISOString() }, ...items];
      }
      return mockResponse(answer('Trả lời mới.'));
    }
    if (url.endsWith('/commands')) return mockResponse({ ...PROPOSAL, requestKey: JSON.parse(String(init?.body)).requestKey, message: 'Đã hiểu.' });
    if (url.endsWith('/conversations')) return mockResponse({ items });
    if (url.includes('/conversations/')) {
      if (options.missing) return mockResponse(errorEnvelope('Không tìm thấy cuộc trò chuyện.', 'NOT_FOUND'), 404);
      if (method === 'DELETE') { items = items.filter((item) => !url.endsWith(item.id)); return mockResponse(undefined, 204); }
      return mockResponse({
        ...items.find((item) => url.endsWith(item.id)),
        messages: [
          { kind: 'answer', id: 'e1e1e1e1-1111-4111-8111-111111111111', question: 'Hôm qua uống thuốc chưa?', createdAt: '2026-12-20T01:00:00.000Z', answer: answer('Hôm qua đã uống đủ.') },
          { kind: 'command', id: 'e2e2e2e2-1111-4111-8111-111111111111', question: 'Nhắc uống nước', createdAt: '2026-12-20T02:00:00.000Z', response: PROPOSAL },
        ],
      });
    }
    return mockResponse({ items: [] });
  };
  return { calls, handler };
}
const history = async () => within(await screen.findByRole('complementary', { name: 'Lịch sử trò chuyện' }));
const box = async () => {
  const input = await screen.findByLabelText('Nói với trợ lý');
  await waitFor(() => expect(input).toBeEnabled());
  return input;
};
const askNew = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await user.type(await box(), text);
  await user.click(screen.getByRole('button', { name: 'Gửi' }));
};

beforeEach(() => sessionStorage.clear());
afterEach(() => { setActiveSubjectId(null); sessionStorage.clear(); });

describe('Trợ lý — lịch sử trò chuyện', () => {
  it('hỏi câu đầu thì cuộc mới vào danh sách và vào địa chỉ; câu sau vẫn cùng một cuộc', async () => {
    const user = userEvent.setup();
    const { calls, handler } = api();
    const { router } = renderApp('/app/assistant', handler);
    await askNew(user, 'Nhịp tim thế nào?');
    expect(await screen.findByText('Trả lời mới.')).toBeInTheDocument();

    const id = String(calls.find((call) => call.url.endsWith('/ask'))!.body!.conversationId);
    expect(router.state.location.search).toBe(`?c=${id}`);
    const item = await (await history()).findByRole('button', { name: 'Nhịp tim thế nào?' });
    await waitFor(() => expect(item).toHaveAttribute('aria-current', 'true'));

    await askNew(user, 'Còn bước chân thì sao?');
    await waitFor(() => expect(calls.filter((call) => call.url.endsWith('/ask'))).toHaveLength(2));
    expect(calls.filter((call) => call.url.endsWith('/ask'))[1]!.body!.conversationId).toBe(id);
    // Cuộc đang nói không bị tải lại từ máy chủ giữa chừng.
    expect(calls.some((call) => call.url.endsWith(`/conversations/${id}`))).toBe(false);
  });

  it('mở cuộc cũ thấy lại tin nhắn; nói tiếp thì đúng cuộc và vẫn hiểu lịch đang nói dở', async () => {
    const user = userEvent.setup();
    const { calls, handler } = api();
    renderApp('/app/assistant', handler);
    await user.click(await (await history()).findByRole('button', { name: 'Hôm qua uống thuốc chưa?' }));
    expect(await screen.findByText('Hôm qua đã uống đủ.')).toBeInTheDocument();
    expect(screen.getByText('Nhắc lúc mấy giờ?')).toBeInTheDocument();

    await askNew(user, '9 giờ sáng');
    await screen.findByText('Đã hiểu.');
    expect(calls.find((call) => call.url.endsWith('/commands'))!.body).toMatchObject({
      conversationId: OLD,
      history: [{ text: 'Nhắc uống nước', reply: PROPOSAL.plan.result }],
    });
  });

  it('mở thẳng địa chỉ có ?c= thì vào đúng cuộc; bấm cuộc mới thì trống', async () => {
    const user = userEvent.setup();
    const { handler } = api();
    const { router } = renderApp(`/app/assistant?c=${OLD}`, handler);
    expect(await screen.findByText('Hôm qua đã uống đủ.')).toBeInTheDocument();
    await user.click((await history()).getByRole('button', { name: '+ Cuộc trò chuyện mới' }));
    expect(await screen.findByRole('heading', { name: /Bạn cần biết gì về/ })).toBeInTheDocument();
    expect(screen.queryByText('Hôm qua đã uống đủ.')).not.toBeInTheDocument();
    expect(router.state.location.search).toBe('');
  });

  it('xóa phải hỏi lại; xóa cuộc đang mở thì về cuộc mới', async () => {
    const user = userEvent.setup();
    const { calls, handler } = api();
    renderApp(`/app/assistant?c=${OLD}`, handler);
    await screen.findByText('Hôm qua đã uống đủ.');
    await user.click(await (await history()).findByRole('button', { name: 'Xóa cuộc trò chuyện Hôm qua uống thuốc chưa?' }));
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false);
    await user.click((await history()).getByRole('button', { name: 'Xóa' }));
    expect(await screen.findByRole('heading', { name: /Bạn cần biết gì về/ })).toBeInTheDocument();
    expect(await screen.findByText(/chỉ mình bạn xem được/)).toBeInTheDocument();
    expect(calls.filter((call) => call.method === 'DELETE').map((call) => call.url)).toEqual([
      `/api/v1/subjects/${SUBJECT.id}/assistant/conversations/${OLD}`,
    ]);
  });

  it('cuộc không còn: nói rõ và cho bắt đầu cuộc mới, không trắng trang', async () => {
    const user = userEvent.setup();
    const { handler } = api({ missing: true });
    renderApp(`/app/assistant?c=${OLD}`, handler);
    expect(await screen.findByText('Không mở được cuộc trò chuyện này', undefined, { timeout: 8000 })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bắt đầu cuộc mới' }));
    expect(await box()).toBeEnabled();
  }, 12_000);

  it('không được hỏi trợ lý thì không gọi và không hiện lịch sử', async () => {
    const { calls, handler } = api();
    const limited = { ...SUBJECT, role: 'caregiver', permissions: { ...SUBJECT.permissions, canViewAi: false } };
    renderApp('/app/assistant', (url, init) => (url.endsWith('/subjects') ? mockResponse({ items: [limited] }) : handler(url, init)));
    await screen.findByText(/Người quản lý chưa cho bạn hỏi trợ lý/);
    expect(screen.queryByRole('complementary', { name: 'Lịch sử trò chuyện' })).not.toBeInTheDocument();
    expect(calls.some((call) => call.url.includes('/conversations'))).toBe(false);
  });
});
