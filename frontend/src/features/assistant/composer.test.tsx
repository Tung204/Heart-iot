import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AssistantPage } from './AssistantPage';
import { renderApp, renderPage, SESSION, SUBJECT, USER, mockResponse, type FetchHandler } from '../../test/utils';

const readPhoto = vi.hoisted(() => vi.fn());
vi.mock('./readPhoto', () => ({ readPhoto }));

const ANSWER = { answer: 'Đã uống lúc 8 giờ.', status: 'ready', provider: 'openai-compatible', model: 'm', disclaimer: 'Thông tin tổng hợp từ dữ liệu thiết bị, không phải chẩn đoán y khoa.', sources: [] };

function api() {
  const posts: Array<{ url: string; body: Record<string, unknown> }> = [];
  const handler: FetchHandler = (url, init) => {
    if (init?.method === 'POST') posts.push({ url, body: JSON.parse(String(init.body)) });
    if (url.endsWith('/me')) return mockResponse({ user: USER });
    if (url.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
    if (url.endsWith('/capabilities')) return mockResponse({ subjectId: SUBJECT.id, can: [], cannot: [], commands: { careReminderCreate: true, authorization: 'explicit_request', undoWindowMinutes: 15 } });
    if (url.endsWith('/ask')) return mockResponse(ANSWER);
    if (url.endsWith('/commands')) return new Promise<Response>(() => undefined);
    return mockResponse({ items: [] });
  };
  return { handler, posts };
}
const input = async () => {
  const box = await screen.findByLabelText('Nói với trợ lý');
  await waitFor(() => expect(box).toBeEnabled());
  return box;
};

beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:anh', revokeObjectURL: () => undefined }));
});
afterEach(() => { vi.unstubAllGlobals(); readPhoto.mockReset(); });

describe('Ô nhập của trợ lý', () => {
  it('ảnh đơn thuốc: đọc trên máy, người dùng xem lại rồi mới gửi; máy chủ chỉ nhận chữ và chế độ chỉ đề xuất', async () => {
    readPhoto.mockResolvedValue('Họ tên: Nguyễn Văn Mẫu\nAmlodipin 5mg\nUống 7 giờ sáng');
    const { handler, posts } = api();
    renderPage(<AssistantPage />, handler);
    const box = await input();
    fireEvent.change(screen.getByTestId('assistant-photo'), { target: { files: [new File(['x'], 'don.jpg', { type: 'image/jpeg' })] } });
    await screen.findByText(/Xem lại tên thuốc và giờ/);
    expect(box).toHaveValue('Đề xuất lịch nhắc theo đơn này, chưa lưu:\nAmlodipin 5mg\nUống 7 giờ sáng');
    expect(posts).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]!.url).toContain('/commands');
    expect(posts[0]!.body).toMatchObject({ mode: 'photo' });
    expect(JSON.stringify(posts[0]!.body)).not.toContain('Nguyễn Văn Mẫu');
  });

  it('ảnh không đọc được: nói cách chụp lại, không điền chữ rác', async () => {
    readPhoto.mockResolvedValue('~ .');
    renderPage(<AssistantPage />, api().handler);
    const box = await input();
    fireEvent.change(screen.getByTestId('assistant-photo'), { target: { files: [new File(['x'], 'mo.jpg', { type: 'image/jpeg' })] } });
    expect(await screen.findByText(/Không đọc được chữ/)).toBeInTheDocument();
    expect(box).toHaveValue('');
  });

  it('mic: điền chữ tiếng Việt vào ô, không tự gửi; từ chối quyền thì chỉ cách mở', async () => {
    let heard: { lang: string; onresult?: (event: unknown) => void; onerror?: (event: unknown) => void; onend?: () => void } | undefined;
    vi.stubGlobal('webkitSpeechRecognition', class { lang = ''; constructor() { heard = this; } start() {} stop() {} abort() {} });
    const { handler, posts } = api();
    renderPage(<AssistantPage />, handler);
    const box = await input();
    await userEvent.click(screen.getByRole('button', { name: 'Nói bằng giọng' }));
    expect(heard!.lang).toBe('vi-VN');
    act(() => heard!.onresult!({ results: [[{ transcript: 'nhắc uống nước lúc 9 giờ' }]] }));
    expect(box).toHaveValue('nhắc uống nước lúc 9 giờ');
    act(() => { heard!.onerror!({ error: 'not-allowed' }); heard!.onend!(); });
    expect(screen.getByText(/chưa cho dùng mic/)).toBeInTheDocument();
    expect(posts).toHaveLength(0);
  });

  it('trình duyệt không nhận giọng nói thì không hiện nút mic', async () => {
    renderPage(<AssistantPage />, api().handler);
    await input();
    expect(screen.queryByRole('button', { name: 'Nói bằng giọng' })).not.toBeInTheDocument();
  });

  it('Enter gửi, Shift+Enter xuống dòng', async () => {
    const { handler, posts } = api();
    renderPage(<AssistantPage />, handler);
    const box = await input();
    await userEvent.type(box, 'Đã uống thuốc{Shift>}{Enter}{/Shift}chưa?');
    expect(posts).toHaveLength(0);
    await userEvent.type(box, '{Enter}');
    expect(await screen.findByText('Đã uống lúc 8 giờ.')).toBeInTheDocument();
    expect(posts).toHaveLength(1);
  });

  it('chạm câu hỏi ở trang khác thì gửi đúng một lần; câu đặt lịch thì không bao giờ tự gửi', async () => {
    const { handler, posts } = api();
    const app: FetchHandler = (url, init) => (url.endsWith('/me') ? mockResponse(SESSION) : handler(url, init));
    const question = { pathname: '/app/assistant', search: `?q=${encodeURIComponent('Đã uống thuốc chưa?')}` };
    const first = renderApp('/app/assistant', app);
    await input();
    await act(() => first.router.navigate('/app/subjects'));
    await act(() => first.router.navigate(question, { state: { send: true } }));
    expect(await screen.findByText('Đã uống lúc 8 giờ.')).toBeInTheDocument();
    expect(posts).toHaveLength(1);
    // Câu hỏi rời khỏi địa chỉ, chỉ còn mã cuộc: tải lại trang mở lại cuộc chứ không gửi lại câu.
    expect(first.router.state.location.search).toBe(`?c=${String(posts[0]!.body.conversationId)}`);

    await act(() => first.router.navigate('/app/subjects'));
    await act(() => first.router.navigate(`/app/assistant?q=${encodeURIComponent('Nhắc uống thuốc lúc 9h')}`, { state: { send: true } }));
    expect(await input()).toHaveValue('Nhắc uống thuốc lúc 9h');
    expect(posts).toHaveLength(1);
  });
});
