import { afterEach, describe, expect, it } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AssistantPage } from './AssistantPage';
import { setActiveSubjectId } from '../subjects/selection';
import { SubjectContextLine } from '../subjects/SubjectSwitcher';
import { ASSISTANT_DISCLAIMER } from '@heart-iot/contracts/assistant';
import {
  errorEnvelope,
  mockResponse,
  renderApp,
  renderPage,
  SESSION,
  SUBJECT_STATUS,
  type FetchHandler,
} from '../../test/utils';

const OWNER_SUBJECT = {
  id: '1f2d3a4b-5c6d-4e7f-8a9b-0c1d2e3f4a5b',
  ownerUserId: '0f1d2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b',
  displayName: 'Bà Năm',
  timezone: 'Asia/Ho_Chi_Minh',
  role: 'owner',
  permissions: {
    historyDays: 30,
    canReceiveAlerts: true,
    canAcknowledge: true,
    canResolve: true,
    canViewAi: true,
  },
  sharedFrom: null,
  createdAt: '2026-11-01T00:00:00.000Z',
};

const CAREGIVER_NO_AI = {
  ...OWNER_SUBJECT,
  id: '2f3d4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b',
  role: 'caregiver',
  permissions: { ...OWNER_SUBJECT.permissions, canViewAi: false },
};

const SECOND_SUBJECT = {
  ...OWNER_SUBJECT,
  id: '3f4d5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b',
  displayName: 'Ông Bình',
};

const READY_ANSWER = {
  answer: 'Trong 24 giờ qua, nhịp tim của Bà Năm dao động từ 62 đến 88 nhịp/phút, trung bình 75 nhịp/phút.',
  status: 'ready',
  provider: 'openai-compatible',
  model: 'demo-model',
  disclaimer: 'Thông tin tổng hợp từ dữ liệu thiết bị, không phải chẩn đoán y khoa.',
  sources: [{ type: 'measurements', label: 'Telemetry 24h', at: '2026-11-14T09:00:00.000Z' }],
  period: { from: '2026-11-13T09:00:00.000Z', to: '2026-11-14T09:00:00.000Z', label: 'hôm nay' },
  dataQuality: {
    coveragePercent: 16.7,
    observedCount: 120,
    expectedCount: 720,
    gaps: { count: 3, reasons: ['no_data'] },
    lastSeenAt: '2026-11-14T09:00:00.000Z',
    synthetic: false,
    limitations: [],
  },
};

const NO_ALERTS = { items: [], nextCursor: null };

type Calls = { assistant: string[]; alerts: string[]; status: string[] };

/**
 * Harness nhỏ: dòng ngữ cảnh (do shell render ở sản phẩm) + đổi hồ sơ không
 * đổi pathname. AssistantPage không tự render dòng này từ v7.
 */
function SwitchHarness() {
  return (
    <>
      <button type="button" onClick={() => setActiveSubjectId(SECOND_SUBJECT.id)}>
        Đổi hồ sơ
      </button>
      <SubjectContextLine />
      <AssistantPage />
    </>
  );
}

/**
 * API tối thiểu cho trang Trợ lý. Mặc định: có dữ liệu thiết bị, không cảnh báo mở.
 * `calls` chỉ ghi nhận, không thay đổi phản hồi.
 */
function todayHandler(options: {
  subjects?: unknown[];
  status?: () => Response | Promise<Response>;
  alerts?: () => Response | Promise<Response>;
  contacts?: () => Response | Promise<Response>;
  ask?: (init?: RequestInit) => Response | Promise<Response>;
  calls?: Calls;
} = {}): FetchHandler {
  const calls = options.calls;
  return (url, init) => {
    const u = String(url);
    if (u.endsWith('/subjects')) {
      return mockResponse({ items: options.subjects ?? [OWNER_SUBJECT] });
    }
    if (u.endsWith('/status')) {
      calls?.status.push(u);
      return (options.status ?? (() => mockResponse(SUBJECT_STATUS)))();
    }
    if (u.includes('/alerts')) {
      calls?.alerts.push(u);
      return (options.alerts ?? (() => mockResponse(NO_ALERTS)))();
    }
    if (u.includes('/emergency-contacts')) {
      return (options.contacts ?? (() => mockResponse({ items: [] })))();
    }
    if (u.endsWith('/assistant/capabilities')) return mockResponse({ subjectId: OWNER_SUBJECT.id, can: [{ id: 'care_reminder.create', label: 'Tạo lịch nhắc', description: 'Tạo nháp', available: true, requiresConfirmation: true, unavailableReason: null }], cannot: [] });
    if (u.includes('/assistant/drafts?')) return mockResponse([]);
    // Danh sách cuộc đã lưu chỉ đọc cơ sở dữ liệu, không phải lượt gọi trợ lý.
    if (u.endsWith('/assistant/conversations')) return mockResponse({ items: [] });
    if (u.includes('/assistant/ask')) {
      calls?.assistant.push(u);
      return (options.ask ?? (() => mockResponse(READY_ANSWER)))(init);
    }
    if (u.includes('/assistant/')) {
      calls?.assistant.push(u);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    }
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
}

async function openQuestions() {
  const input = await screen.findByLabelText('Nói với trợ lý');
  await waitFor(() => expect(input).toBeEnabled());
}

function emptyCalls(): Calls {
  return { assistant: [], alerts: [], status: [] };
}

describe('Trợ lý (/app/assistant)', () => {
  afterEach(() => {
    setActiveSubjectId(null);
  });

  it('mở trang: ô hỏi + gợi ý, không tự gọi API trợ lý, chưa có hội thoại', async () => {
    const calls = emptyCalls();
    renderPage(<AssistantPage />, todayHandler({ calls }));

    await openQuestions();

    expect(screen.getByLabelText('Nói với trợ lý')).toHaveValue('');
    // Ô trống thì chưa có gì để gửi.
    expect(screen.getByRole('button', { name: 'Gửi' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Hôm nay thế nào?' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cách phòng ngã trong nhà' })).toBeEnabled();
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
    expect(calls.assistant).toHaveLength(0);
  });

  it('?q= từ đường dẫn ngoài điền sẵn câu hỏi nhưng không tự gửi', async () => {
    const calls = emptyCalls();
    renderApp(
      `/app/assistant?q=${encodeURIComponent('Nhịp tim tuần này thế nào?')}`,
      (url, init) =>
        String(url).endsWith('/me') ? mockResponse(SESSION) : todayHandler({ calls })(url, init),
    );

    expect(await screen.findByLabelText('Nói với trợ lý')).toHaveValue('Nhịp tim tuần này thế nào?');
    expect(calls.assistant).toHaveLength(0);
  });

  it('thiếu quyền số đo → nói rõ và khóa ô nhập', async () => {
    const noMeasurements = {
      ...CAREGIVER_NO_AI,
      permissions: { ...OWNER_SUBJECT.permissions, canViewMeasurements: false },
    };
    renderPage(<AssistantPage />, todayHandler({ subjects: [noMeasurements] }));

    expect(await screen.findByText(/Cần được xem số đo mới hỏi được\./)).toBeInTheDocument();
    expect(screen.getByLabelText('Nói với trợ lý')).toBeDisabled();
  });

  it('gửi câu hỏi đúng body; câu trả lời hiện badge AI, khoảng dữ liệu; hội thoại chỉ xuất hiện sau khi hỏi', async () => {
    const askBodies: unknown[] = [];
    renderPage(
      <AssistantPage />,
      todayHandler({
        ask: (init) => {
          askBodies.push(init?.body ? JSON.parse(String(init.body)) : null);
          return mockResponse(READY_ANSWER);
        },
      }),
    );
    const user = userEvent.setup();
    await openQuestions();

    expect(screen.queryByRole('log')).not.toBeInTheDocument();

    await user.type(
      screen.getByLabelText('Nói với trợ lý'),
      'Tuần này nhịp tim của bà thế nào?',
    );
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    await waitFor(() => expect(askBodies).toHaveLength(1));
    expect(askBodies[0]).toEqual({
      question: 'Tuần này nhịp tim của bà thế nào?',
      conversationId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
    expect(await screen.findByRole('log')).toBeInTheDocument();
    expect(await screen.findByText('AI')).toBeInTheDocument();
    expect(screen.getByText(/dao động từ 62 đến 88 nhịp\/phút/)).toBeInTheDocument();
    // Câu trả lời luôn nói rõ đang dựa vào dữ liệu của khoảng nào (FR-10).
    expect(screen.getByText('Số liệu hôm nay')).toBeInTheDocument();
    // Câu nhắc giới hạn đứng một lần dưới ô nhập, không lặp ở từng câu trả lời.
    expect(screen.queryByText(ASSISTANT_DISCLAIMER)).not.toBeInTheDocument();
    expect(screen.getAllByText('Trợ lý có thể sai và không thay bác sĩ.')).toHaveLength(1);
  });

  it('câu trả lời degraded + dữ liệu mô phỏng → badge nguồn, không lặp disclaimer dài', async () => {
    renderPage(
      <AssistantPage />,
      todayHandler({
        ask: () =>
          mockResponse({
            ...READY_ANSWER,
            status: 'degraded',
            provider: 'template',
            model: null,
            dataQuality: { ...READY_ANSWER.dataQuality, synthetic: true },
          }),
      }),
    );
    const user = userEvent.setup();
    await openQuestions();

    await user.type(screen.getByLabelText('Nói với trợ lý'), 'Nhịp tim hôm nay thế nào?');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    expect(await screen.findByText('Lấy thẳng từ số liệu')).toBeInTheDocument();
    expect(screen.getByText('Dữ liệu mô phỏng')).toBeInTheDocument();
  });

  it('câu hỏi dài hơn 500 ký tự: báo tại ô, không gọi API', async () => {
    const calls = emptyCalls();
    renderPage(<AssistantPage />, todayHandler({ calls }));
    await openQuestions();
    fireEvent.change(screen.getByLabelText('Nói với trợ lý'), { target: { value: `${'a'.repeat(500)}?` } });
    await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText('Câu hỏi dài quá (tối đa 500 ký tự).')).toBeInTheDocument();
    expect(calls.assistant).toHaveLength(0);
  });

  it('câu hỏi quá ngắn → lỗi field, không gọi API', async () => {
    const calls = emptyCalls();
    renderPage(<AssistantPage />, todayHandler({ calls }));
    const user = userEvent.setup();
    await openQuestions();

    await user.type(screen.getByLabelText('Nói với trợ lý'), 'ab');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    expect(await screen.findByText('Câu hỏi ngắn quá.')).toBeInTheDocument();
    expect(calls.assistant).toHaveLength(0);
  });

  it('hai câu hỏi → hai câu trả lời nối tiếp, không thay thế câu trước', async () => {
    let answerCount = 0;
    renderPage(
      <AssistantPage />,
      todayHandler({
        ask: () => {
          answerCount += 1;
          return mockResponse({ ...READY_ANSWER, answer: `Câu trả lời số ${answerCount}.` });
        },
      }),
    );
    const user = userEvent.setup();
    await openQuestions();

    await user.type(screen.getByLabelText('Nói với trợ lý'), 'Nhịp tim hôm nay thế nào?');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText('Câu trả lời số 1.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nói với trợ lý'), 'Pin thiết bị còn bao nhiêu?');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText('Câu trả lời số 2.')).toBeInTheDocument();

    expect(screen.getByText('Câu trả lời số 1.')).toBeInTheDocument();
    expect(screen.getByText('Nhịp tim hôm nay thế nào?')).toBeInTheDocument();
    expect(screen.getByText('Pin thiết bị còn bao nhiêu?')).toBeInTheDocument();
    expect(document.querySelectorAll('.chat-msg--user')).toHaveLength(2);
  });

  // v7: dòng chọn hồ sơ do shell render; harness giữ nguyên cặp component để
  // vẫn kiểm hành vi "đổi hồ sơ → hội thoại cũ biến mất".
  it('nhiều hồ sơ: select "Người được theo dõi" đổi hồ sơ và xóa hội thoại cũ', async () => {
    renderPage(
      <>
        <SubjectContextLine />
        <AssistantPage />
      </>,
      todayHandler({
        subjects: [OWNER_SUBJECT, SECOND_SUBJECT],
        ask: () => mockResponse({ ...READY_ANSWER, answer: 'Câu trả lời của hồ sơ đầu tiên.' }),
      }),
    );
    const user = userEvent.setup();
    await openQuestions();

    await user.type(screen.getByLabelText('Nói với trợ lý'), 'Nhịp tim hôm nay thế nào?');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText('Câu trả lời của hồ sơ đầu tiên.')).toBeInTheDocument();

    const select = screen.getByRole('combobox', { name: 'Người được theo dõi' });
    await user.selectOptions(select, SECOND_SUBJECT.id);

    await waitFor(() =>
      expect(screen.queryByText('Câu trả lời của hồ sơ đầu tiên.')).not.toBeInTheDocument(),
    );
    expect(select).toHaveValue(SECOND_SUBJECT.id);
    await openQuestions();
    expect((screen.getByLabelText('Nói với trợ lý') as HTMLTextAreaElement).value).toBe('');
  });

  it('đổi hồ sơ → hội thoại cũ biến mất, ô hỏi trống', async () => {
    renderPage(
      <SwitchHarness />,
      todayHandler({
        subjects: [OWNER_SUBJECT, SECOND_SUBJECT],
        ask: () => mockResponse({ ...READY_ANSWER, answer: 'Câu trả lời của hồ sơ đầu tiên.' }),
      }),
    );
    const user = userEvent.setup();
    await openQuestions();

    await user.type(screen.getByLabelText('Nói với trợ lý'), 'Nhịp tim hôm nay thế nào?');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText('Câu trả lời của hồ sơ đầu tiên.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Đổi hồ sơ' }));

    await waitFor(() =>
      expect(screen.queryByText('Câu trả lời của hồ sơ đầu tiên.')).not.toBeInTheDocument(),
    );
    expect(screen.queryByText('Nhịp tim hôm nay thế nào?')).not.toBeInTheDocument();
    await openQuestions();
    expect((screen.getByLabelText('Nói với trợ lý') as HTMLTextAreaElement).value).toBe('');
    expect(screen.getAllByText('Ông Bình').length).toBeGreaterThan(0);
  });

  it('phản hồi về muộn của hồ sơ cũ không append vào hồ sơ mới', async () => {
    let resolveAsk: ((response: Response) => void) | null = null;
    renderPage(
      <SwitchHarness />,
      todayHandler({
        subjects: [OWNER_SUBJECT, SECOND_SUBJECT],
        ask: () =>
          new Promise<Response>((resolve) => {
            resolveAsk = resolve;
          }),
      }),
    );
    const user = userEvent.setup();
    await openQuestions();

    await user.type(screen.getByLabelText('Nói với trợ lý'), 'Pin thiết bị còn bao nhiêu?');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    await waitFor(() => expect(document.querySelector('.chat-msg--wait')).not.toBeNull());

    await user.click(screen.getByRole('button', { name: 'Đổi hồ sơ' }));
    await waitFor(() =>
      expect(document.querySelector('.chat-msg--wait')).toBeNull(),
    );
    expect(screen.queryByText('Pin thiết bị còn bao nhiêu?')).not.toBeInTheDocument();

    await act(async () => {
      resolveAsk?.(mockResponse({ ...READY_ANSWER, answer: 'Câu trả lời cũ không được hiện.' }));
      await Promise.resolve();
    });

    expect(screen.queryByText('Câu trả lời cũ không được hiện.')).not.toBeInTheDocument();
  });

  it('429 → thông báo giới hạn tần suất', async () => {
    renderPage(
      <AssistantPage />,
      todayHandler({
        ask: () =>
          mockResponse(
            errorEnvelope('Bạn đã gửi quá nhiều câu hỏi, vui lòng thử lại sau.', 'RATE_LIMITED'),
            429,
          ),
      }),
    );
    const user = userEvent.setup();
    await openQuestions();

    await user.type(screen.getByLabelText('Nói với trợ lý'), 'Nhịp tim hôm nay thế nào?');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    expect(await screen.findByText('Đã đạt giới hạn câu hỏi')).toBeInTheDocument();
    expect(
      screen.getByText(/Bạn đã gửi quá nhiều câu hỏi, vui lòng thử lại sau./),
    ).toBeInTheDocument();
    expect(screen.getByText(/Vui lòng thử lại sau vài phút./)).toBeInTheDocument();
  });

  it('hồ sơ không bật AI → nói rõ, không gọi API trợ lý', async () => {
    const calls = emptyCalls();
    renderPage(<AssistantPage />, todayHandler({ subjects: [CAREGIVER_NO_AI], calls }));

    expect(await screen.findByText(/Người quản lý chưa cho bạn hỏi trợ lý\./)).toBeInTheDocument();
    expect(calls.assistant).toHaveLength(0);
    expect(screen.getByLabelText('Nói với trợ lý')).toBeDisabled();
  });

  it('ask 403 → thông báo quyền, không hướng dẫn "Hãy thử lại", không gửi lại câu bị từ chối', async () => {
    const calls = emptyCalls();
    renderPage(
      <AssistantPage />,
      todayHandler({
        calls,
        ask: () =>
          mockResponse(
            errorEnvelope('Bạn chưa được xem số đo và lịch sử với bạn.', 'FORBIDDEN'),
            403,
          ),
      }),
    );
    const user = userEvent.setup();
    await openQuestions();

    await user.type(screen.getByLabelText('Nói với trợ lý'), 'Nhịp tim hôm nay thế nào?');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    expect(await screen.findByText('Bạn chưa được xem số đo')).toBeInTheDocument();
    expect(screen.queryByText(/Hãy thử lại/)).not.toBeInTheDocument();
    // Không để lại vùng live rỗng khi chưa có lượt nào.
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(screen.getByText('Cần được xem số đo mới hỏi được.')).toBeVisible();
    expect(calls.assistant).toHaveLength(1);
  });

  it('ask 403 do origin/ghi bị chặn → không báo sai là chủ hồ sơ không chia sẻ số đo', async () => {
    renderPage(
      <AssistantPage />,
      todayHandler({
        ask: () =>
          mockResponse(
            errorEnvelope('Origin không được phép cho thao tác ghi.', 'FORBIDDEN'),
            403,
          ),
      }),
    );
    const user = userEvent.setup();
    await openQuestions();

    await user.type(screen.getByLabelText('Nói với trợ lý'), 'Nhịp tim hôm nay thế nào?');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    expect(await screen.findByText('Trình duyệt chặn thao tác gửi')).toBeInTheDocument();
    expect(screen.queryByText('Bạn chưa được xem số đo')).not.toBeInTheDocument();
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
  });
});

/** Harness hai chiều: A → B → A không đổi pathname, chỉ đổi hồ sơ đang chọn. */
function TwoWaySwitchHarness() {
  return (
    <>
      <button type="button" onClick={() => setActiveSubjectId(SECOND_SUBJECT.id)}>
        Sang hồ sơ B
      </button>
      <button type="button" onClick={() => setActiveSubjectId(OWNER_SUBJECT.id)}>
        Quay lại hồ sơ A
      </button>
      <SubjectContextLine />
      <AssistantPage />
    </>
  );
}

describe('Trợ lý — cấu trúc màn và câu trả lời đến muộn', () => {
  afterEach(() => {
    setActiveSubjectId(null);
  });

  it('một H1, lời chào nêu đúng tên người đang theo dõi; không tự gọi tóm tắt', async () => {
    const calls = emptyCalls();
    renderPage(<AssistantPage />, todayHandler({ calls }));

    await openQuestions();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Trợ lý' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Bạn cần biết gì về Bà Năm?' }),
    ).toBeInTheDocument();
    // Trang không tự gọi summary chỉ để lấp khoảng trống.
    expect(calls.assistant).toHaveLength(0);
  });

  it('A → B → A khi câu trả lời A còn chờ: không dán câu trả lời cũ vào thread mới', async () => {
    let resolveAsk: ((response: Response) => void) | null = null;
    renderPage(
      <TwoWaySwitchHarness />,
      todayHandler({
        subjects: [OWNER_SUBJECT, SECOND_SUBJECT],
        ask: () =>
          new Promise<Response>((resolve) => {
            resolveAsk = resolve;
          }),
      }),
    );
    const user = userEvent.setup();
    await openQuestions();

    await user.type(screen.getByLabelText('Nói với trợ lý'), 'Pin thiết bị còn bao nhiêu?');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    await waitFor(() =>
      expect(document.querySelector('.chat-msg--wait')).not.toBeNull(),
    );

    await user.click(screen.getByRole('button', { name: 'Sang hồ sơ B' }));
    await waitFor(() =>
      expect(document.querySelector('.chat-msg--wait')).toBeNull(),
    );
    await user.click(screen.getByRole('button', { name: 'Quay lại hồ sơ A' }));
    await openQuestions();
    await screen.findByRole('heading', { name: 'Bạn cần biết gì về Bà Năm?' });

    await act(async () => {
      resolveAsk?.(mockResponse({ ...READY_ANSWER, answer: 'Câu trả lời cũ không được hiện.' }));
      await Promise.resolve();
    });

    expect(screen.queryByText('Câu trả lời cũ không được hiện.')).not.toBeInTheDocument();
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
  });
});
