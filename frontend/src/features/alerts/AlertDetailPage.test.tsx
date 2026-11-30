import { afterEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { AlertDetailPage } from './AlertDetailPage';
import { setActiveSubjectId } from '../subjects/selection';
import {
  errorEnvelope,
  INCIDENT,
  mockResponse,
  SUBJECT,
  stubFetch,
  USER,
} from '../../test/utils';

interface DetailEntryState {
  alertsView?: 'alerts' | 'notifications';
  alertsFilter?: 'open' | 'closed';
}

function renderDetail(
  handler: (url: string, init?: RequestInit) => Response,
  subject: typeof SUBJECT = SUBJECT,
  state?: DetailEntryState,
) {
  // Cố định hồ sơ cho các test quyền; handler chỉ cần lo endpoint cảnh báo.
  const fetchMock = stubFetch((url, init) => {
    const target = String(url);
    if (target.endsWith('/subjects')) return mockResponse({ items: [subject] });
    return handler(target, init);
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter
        initialEntries={[{ pathname: `/app/alerts/${INCIDENT.id}`, state }]}
      >
        <Routes>
          <Route path="/app/alerts/:id" element={<AlertDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...utils, fetchMock };
}

// FR-13 / chi tiết cảnh báo — xác nhận 409 → thông báo cạnh tranh + nút tải lại.
describe('AlertDetailPage — ack 409', () => {
  it('POST acknowledge trả 409 → hiển thị "đã thay đổi ở nơi khác" và nút tải lại', async () => {
    let ackCalls = 0;
    renderDetail((url, init) => {
      const u = url;
      if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
      if (u.includes(`/alerts/${INCIDENT.id}/acknowledge`)) {
        ackCalls += 1;
        return mockResponse(
          errorEnvelope('Phiên bản cảnh báo đã cũ.', 'CONFLICT'),
          409,
        );
      }
      if (u.includes(`/alerts/${INCIDENT.id}`)) {
        return mockResponse({
          ...INCIDENT,
          events: [
            {
              eventRevision: 1,
              eventType: 'fall.confirmed',
              measuredAt: '2026-11-14T08:00:00.000Z',
              receivedAt: '2026-11-14T08:00:02.000Z',
              applied: true,
              conflictReason: null,
            },
          ],
          actions: [],
          recipients: [],
        });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    const ackButton = await screen.findByRole('button', { name: 'Tôi đang hỗ trợ' });
    await user.click(ackButton);
    // Bước hỏi lại: chưa gọi API cho tới khi xác nhận.
    expect(ackCalls).toBe(0);
    await user.click(await screen.findByRole('button', { name: 'Có, tôi đang hỗ trợ' }));

    expect(
      await screen.findByText('Cảnh báo đã thay đổi ở nơi khác'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tải lại cảnh báo' })).toBeInTheDocument();
    expect(ackCalls).toBe(1);
    // Không đoán trạng thái mới — vẫn giữ trạng thái cũ cho tới khi người dùng tải lại.
    expect(screen.getByText('Đang mở')).toBeInTheDocument();
  });
});


const DETAIL = {
  ...INCIDENT,
  events: [
    {
      eventRevision: 1,
      eventType: 'fall.confirmed',
      measuredAt: '2026-11-14T08:00:00.000Z',
      receivedAt: '2026-11-14T08:00:02.000Z',
      applied: true,
      conflictReason: null,
    },
  ],
  actions: [],
  recipients: [],
};

function detailHandler(overrides: Record<string, unknown> = {}) {
  return (url: string, init?: RequestInit) => {
    const u = url;
    if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
    if (u.includes(`/alerts/${INCIDENT.id}/acknowledge`) && init?.method === 'POST') {
      return mockResponse(errorEnvelope('Máy chủ đang bận.', 'INTERNAL'), 500);
    }
    if (u.includes(`/alerts/${INCIDENT.id}`)) {
      return mockResponse({ ...DETAIL, ...overrides });
    }
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
}

// P3-01 / ack ở chi tiết phải hỏi lại trước POST như danh sách; Hủy/Escape trả focus về nút đầu.
describe('AlertDetailPage — xác nhận hỗ trợ 2 bước', () => {
  function ackSuccessHandler(onAck: (body: unknown) => void) {
    return (url: string, init?: RequestInit) => {
      if (url.includes(`/alerts/${INCIDENT.id}/acknowledge`) && init?.method === 'POST') {
        onAck(JSON.parse(String(init.body)));
        return mockResponse({
          ...DETAIL,
          state: 'acknowledged',
          version: INCIDENT.version + 1,
          acknowledgedBy: { userId: USER.id, displayName: 'Trần Thị An' },
        });
      }
      if (url.includes(`/alerts/${INCIDENT.id}`)) return mockResponse(DETAIL);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    };
  }

  it('mở bước hỏi lại không gửi POST; xác nhận mới POST đúng body expectedVersion', async () => {
    const bodies: unknown[] = [];
    renderDetail(ackSuccessHandler((body) => bodies.push(body)));
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Tôi đang hỗ trợ' }));
    expect(
      await screen.findByRole('group', { name: 'Xác nhận hỗ trợ cảnh báo' }),
    ).toHaveTextContent('Bạn đã liên hệ và đang hỗ trợ?');
    expect(bodies).toHaveLength(0);
    expect(screen.getByText('Đang mở', { selector: '.pill' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Có, tôi đang hỗ trợ' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({ expectedVersion: INCIDENT.version });
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Đang có người hỗ trợ' }),
    ).toBeInTheDocument();
  });

  it('Hủy đóng bước hỏi lại, không POST và trả focus về nút đầu', async () => {
    const { fetchMock } = renderDetail(detailHandler());
    const user = userEvent.setup();

    const toggle = await screen.findByRole('button', { name: 'Tôi đang hỗ trợ' });
    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: 'Hủy' }));

    expect(
      screen.queryByRole('group', { name: 'Xác nhận hỗ trợ cảnh báo' }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Tôi đang hỗ trợ' })).toHaveFocus(),
    );
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input).includes(`/alerts/${INCIDENT.id}/acknowledge`) &&
          (init as RequestInit | undefined)?.method === 'POST',
      ),
    ).toBe(false);
  });

  it('Escape đóng bước hỏi lại như Hủy, không POST', async () => {
    const { fetchMock } = renderDetail(detailHandler());
    const user = userEvent.setup();

    const toggle = await screen.findByRole('button', { name: 'Tôi đang hỗ trợ' });
    await user.click(toggle);
    const confirm = await screen.findByRole('button', { name: 'Có, tôi đang hỗ trợ' });
    await waitFor(() => expect(confirm).toHaveFocus());

    await user.keyboard('{Escape}');

    expect(
      screen.queryByRole('group', { name: 'Xác nhận hỗ trợ cảnh báo' }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Tôi đang hỗ trợ' })).toHaveFocus(),
    );
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input).includes(`/alerts/${INCIDENT.id}/acknowledge`) &&
          (init as RequestInit | undefined)?.method === 'POST',
      ),
    ).toBe(false);
  });
});

// F-P1-2 / xác nhận thất bại không phải 409 phải có lỗi thân thiện, nút thử lại và giữ trạng thái.
describe('AlertDetailPage — xác nhận thất bại', () => {
  it('lỗi 500 → alert thân thiện + Thử lại, giữ nguyên trạng thái Đang mở', async () => {
    renderDetail(detailHandler());
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Tôi đang hỗ trợ' }));
    await user.click(await screen.findByRole('button', { name: 'Có, tôi đang hỗ trợ' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Chưa gửi được xác nhận');
    expect(alert).toHaveTextContent('Máy chủ đang bận.');
    expect(within(alert).getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tôi đang hỗ trợ' })).toBeEnabled();
    expect(screen.getByText('Đang mở', { selector: '.pill' })).toBeInTheDocument();
  });

  it('đã acknowledged thì không hiện nút "Tôi đang hỗ trợ"', async () => {
    renderDetail(
      detailHandler({
        state: 'acknowledged',
        acknowledgedBy: { userId: USER.id, displayName: 'Trần Thị An' },
      }),
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Đang có người hỗ trợ' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Tôi đang hỗ trợ' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Trần Thị An/)).toBeInTheDocument();
  });
});

// F04 — hành động khẩn cấp phải đứng trước thao tác đổi trạng thái trong cây DOM
// (viewport nhỏ đo riêng bằng trình duyệt).
describe('AlertDetailPage — thứ tự hành động khẩn cấp', () => {
  const CONTACT = {
    id: '4f5d6a7b-8c9d-4e0f-8a1b-2c3d4e5f6a7b',
    subjectId: SUBJECT.id,
    name: 'Trần Thị An',
    relationship: 'Con gái',
    phone: '0900000000',
    isPrimary: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  };

  it('Gọi liên hệ khẩn cấp đứng trước Tôi đang hỗ trợ và Đóng cảnh báo', async () => {
    renderDetail((url) => {
      const u = url;
      if (u.includes('/emergency-contacts')) {
        return mockResponse({ items: [CONTACT] });
      }
      if (u.includes(`/alerts/${INCIDENT.id}`)) return mockResponse(DETAIL);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    const call = await screen.findByRole('link', { name: 'Gọi Trần Thị An' });
    const support = screen.getByRole('button', { name: 'Tôi đang hỗ trợ' });
    const close = screen.getByRole('button', { name: 'Đóng cảnh báo' });

    expect(call).toHaveAttribute('href', 'tel:0900000000');
    expect(
      call.compareDocumentPosition(support) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      support.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('cảnh báo đã đóng → không đặt card Gọi trước "Cảnh báo đã kết thúc"', async () => {
    let contactCalls = 0;
    renderDetail((url) => {
      const u = url;
      if (u.includes('/emergency-contacts')) {
        contactCalls += 1;
        return mockResponse({ items: [CONTACT] });
      }
      if (u.includes(`/alerts/${INCIDENT.id}`)) {
        return mockResponse({
          ...DETAIL,
          state: 'resolved',
          resolvedAt: '2026-11-14T08:30:00.000Z',
          resolutionReason: 'Đã hỗ trợ',
          resolutionOutcome: 'supported',
        });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Cảnh báo đã kết thúc' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Gọi Trần Thị An' })).not.toBeInTheDocument();
    expect(contactCalls).toBe(0);
  });
});

// F-P2-4 / heading chi tiết cảnh báo phải tăng dần: H1 → H2, không nhảy H1 → H3.
describe('AlertDetailPage — cấp heading', () => {
  it('thẻ hành động dùng H2 sau H1, không còn H3 trước mục Diễn biến', async () => {
    renderDetail(detailHandler());

    expect(
      await screen.findByRole('heading', { level: 1, name: /Nghi ngã/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Cảnh báo cần hành động' }),
    ).toBeInTheDocument();

    const levels = screen
      .getAllByRole('heading')
      .map((heading) => Number(heading.tagName.slice(1)));
    expect(levels.slice(0, 2)).toEqual([1, 2]);
    expect(screen.getByRole('heading', { level: 2, name: 'Diễn biến sự kiện' })).toBeInTheDocument();
  });
});

// P1-2 / quyền ghi cảnh báo: cần cả canReceiveAlerts lẫn quyền hành động.
function caregiverSubject(permissions: Partial<typeof SUBJECT.permissions>) {
  return {
    ...SUBJECT,
    role: 'caregiver',
    permissions: { ...SUBJECT.permissions, ...permissions },
  };
}

describe('AlertDetailPage — quyền ghi cảnh báo', () => {
  it('thiếu canReceiveAlerts dù canAcknowledge/canResolve=true → ẩn nút và nêu lý do', async () => {
    renderDetail(
      detailHandler(),
      caregiverSubject({ canReceiveAlerts: false, canAcknowledge: true, canResolve: true }),
    );

    expect(await screen.findByText(/không chia sẻ quyền nhận cảnh báo/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tôi đang hỗ trợ' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đóng cảnh báo' })).not.toBeInTheDocument();
    // Không hiện lời mời xác nhận/đóng chỉ vì cờ action = true.
    expect(
      screen.queryByText('Bạn không có quyền xác nhận cảnh báo này (do chủ hồ sơ cài đặt).'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Bạn không có quyền đóng cảnh báo — hãy liên hệ chủ hồ sơ.'),
    ).not.toBeInTheDocument();
  });

  it('đủ canReceiveAlerts + canAcknowledge + canResolve → nút hiện và thao tác được', async () => {
    const { fetchMock } = renderDetail(
      (url, init) => {
        if (url.includes(`/alerts/${INCIDENT.id}/acknowledge`) && init?.method === 'POST') {
          return mockResponse({
            ...DETAIL,
            state: 'acknowledged',
            version: 3,
            acknowledgedBy: { userId: USER.id, displayName: 'Trần Thị An' },
          });
        }
        if (url.includes(`/alerts/${INCIDENT.id}`)) return mockResponse(DETAIL);
        return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
      },
      caregiverSubject({ canReceiveAlerts: true, canAcknowledge: true, canResolve: true }),
    );
    const user = userEvent.setup();

    const resolveToggle = await screen.findByRole('button', { name: 'Đóng cảnh báo' });
    expect(resolveToggle).toBeEnabled();
    await user.click(resolveToggle);
    expect(screen.getByLabelText(/Lý do đóng cảnh báo/)).toBeInTheDocument();

    const acknowledgeButton = screen.getByRole('button', { name: 'Tôi đang hỗ trợ' });
    expect(acknowledgeButton).toBeEnabled();
    await user.click(acknowledgeButton);
    await user.click(await screen.findByRole('button', { name: 'Có, tôi đang hỗ trợ' }));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Đang có người hỗ trợ' }),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input).includes(`/alerts/${INCIDENT.id}/acknowledge`) &&
          (init as RequestInit | undefined)?.method === 'POST',
      ),
    ).toBe(true);
    expect(screen.queryByText(/không chia sẻ quyền nhận cảnh báo/)).not.toBeInTheDocument();
  });
});

// D3 / trang chi tiết ghim theo đối tượng của cảnh báo: quyền và dòng nhận diện
// lấy từ `detail.subjectId`, không lấy hồ sơ đang chọn trong shell.
describe('AlertDetailPage — ngữ cảnh ghim theo detail.subjectId', () => {
  const OTHER_SUBJECT = {
    ...SUBJECT,
    id: '9f8e7d6c-5b4a-4392-8170-0f1e2d3c4b5a',
    displayName: 'Ông Bình',
    role: 'owner',
  };

  afterEach(() => {
    setActiveSubjectId(null);
  });

  it('đang chọn hồ sơ khác vẫn hiện đúng người của cảnh báo và đúng quyền của người đó', async () => {
    // Cảnh báo thuộc SUBJECT (Bà Năm) với quyền chỉ nhận cảnh báo; hồ sơ đang chọn
    // là Ông Bình (owner, đủ quyền) — không được mượn quyền của Ông Bình.
    const incidentSubject = {
      ...SUBJECT,
      role: 'caregiver',
      permissions: { ...SUBJECT.permissions, canReceiveAlerts: true, canAcknowledge: false },
    };
    setActiveSubjectId(OTHER_SUBJECT.id);
    stubFetch((url) => {
      const u = String(url);
      if (u.endsWith('/subjects')) {
        return mockResponse({ items: [incidentSubject, OTHER_SUBJECT] });
      }
      if (u.includes(`/alerts/${INCIDENT.id}`)) return mockResponse(DETAIL);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[`/app/alerts/${INCIDENT.id}`]}>
          <Routes>
            <Route path="/app/alerts/:id" element={<AlertDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const context = await screen.findByRole('group', { name: 'Người được theo dõi' });
    expect(context).toHaveTextContent('Bà Năm');
    expect(context).not.toHaveTextContent('Ông Bình');

    // Quyền của Bà Năm: được nhận cảnh báo nhưng không được xác nhận.
    expect(
      screen.queryByRole('button', { name: 'Tôi đang hỗ trợ' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('Bạn không có quyền xác nhận cảnh báo này (do chủ hồ sơ cài đặt).'),
    ).toBeInTheDocument();
  });

  it('liên hệ khẩn cấp lỗi không chặn gửi xác nhận cảnh báo', async () => {
    const { fetchMock } = renderDetail((url, init) => {
      const u = url;
      if (u.includes('/emergency-contacts')) {
        return mockResponse(errorEnvelope('Máy chủ liên hệ đang bận.', 'INTERNAL'), 500);
      }
      if (u.includes('/acknowledge') && init?.method === 'POST') {
        return mockResponse({
          ...DETAIL,
          state: 'acknowledged',
          acknowledgedBy: { userId: USER.id, displayName: 'Trần Thị An' },
        });
      }
      if (u.includes(`/alerts/${INCIDENT.id}`)) return mockResponse(DETAIL);
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    const ack = await screen.findByRole('button', { name: 'Tôi đang hỗ trợ' });
    expect(ack).toBeEnabled();
    await user.click(ack);
    await user.click(await screen.findByRole('button', { name: 'Có, tôi đang hỗ trợ' }));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Đang có người hỗ trợ' }),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input).includes(`/alerts/${INCIDENT.id}/acknowledge`) &&
          (init as RequestInit | undefined)?.method === 'POST',
      ),
    ).toBe(true);
  });

  it('nút quay lại trỏ danh sách cảnh báo, và về đúng hộp thông báo khi mở từ inbox', async () => {
    const first = renderDetail(detailHandler());
    expect(await screen.findByRole('link', { name: /Về danh sách cảnh báo/ })).toHaveAttribute(
      'href',
      '/app/alerts',
    );
    first.unmount();

    renderDetail(detailHandler(), SUBJECT, { alertsView: 'notifications' });
    expect(await screen.findByRole('link', { name: /Về danh sách cảnh báo/ })).toHaveAttribute(
      'href',
      '/app/alerts?view=notifications',
    );
  });

  it('timeline không bịa giờ: sự kiện thiếu measuredAt chỉ hiện giờ nhận', async () => {
    renderDetail((url) => {
      if (url.includes(`/alerts/${INCIDENT.id}`)) {
        return mockResponse({
          ...DETAIL,
          events: [
            {
              eventRevision: 1,
              eventType: 'sos.confirmed',
              measuredAt: null,
              receivedAt: '2026-11-14T08:00:02.000Z',
              applied: false,
              conflictReason: 'Phiên bản cũ',
            },
          ],
        });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    expect(await screen.findByText(/Xác nhận yêu cầu trợ giúp/)).toBeInTheDocument();
    expect(screen.queryByText(/Xảy ra/)).not.toBeInTheDocument();
    expect(screen.getByText(/Nhận/)).toBeInTheDocument();
    expect(screen.getByText(/không áp dụng/)).toBeInTheDocument();
    expect(screen.getByText(/Phiên bản cũ/)).toBeInTheDocument();
  });

  it('hiển thị tóm tắt và chi tiết deliveries cho từng người nhận cảnh báo (V10a)', async () => {
    renderDetail((url) => {
      if (url.includes(`/alerts/${INCIDENT.id}`)) {
        return mockResponse({
          ...DETAIL,
          recipients: [
            {
              userId: USER.id,
              displayName: USER.displayName,
              permissions: {
                historyDays: 30,
                canReceiveAlerts: true,
                canAcknowledge: true,
                canResolve: true,
                canViewAi: true,
                canViewMeasurements: true,
              },
              deliveries: [
                {
                  id: '9a9a9a9a-1111-4111-8111-111111111111',
                  kind: 'alert',
                  channel: 'in_app',
                  status: 'sent',
                  attempts: 1,
                  createdAt: '2026-11-14T08:00:30.000Z',
                  nextAttemptAt: '2026-11-14T08:00:30.000Z',
                  sentAt: '2026-11-14T08:00:31.000Z',
                  readAt: '2026-11-14T08:01:00.000Z',
                  supersededAt: null,
                },
                {
                  id: '9b9b9b9b-2222-4222-8222-222222222222',
                  kind: 'escalation',
                  channel: 'web_push',
                  status: 'failed',
                  attempts: 5,
                  createdAt: '2026-11-14T08:10:30.000Z',
                  nextAttemptAt: '2026-11-14T08:10:30.000Z',
                  sentAt: null,
                  readAt: null,
                  supersededAt: null,
                },
              ],
            },
          ],
        });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });

    const section = await screen.findByRole('region', { name: 'Người nhận cảnh báo' });
    expect(within(section).getAllByText(/Đã đọc lúc/).length).toBeGreaterThanOrEqual(2);
    expect(within(section).getByText(/1 lượt gửi lỗi/)).toBeInTheDocument();
    expect(within(section).getByText('Xem chi tiết 2 lần gửi')).toBeInTheDocument();
    expect(within(section).getByText('Cảnh báo ban đầu')).toBeInTheDocument();
    expect(within(section).getByText('Nhắc lại cảnh báo')).toBeInTheDocument();
    expect(within(section).getByText(/Gửi lỗi \(5 lần\)/)).toBeInTheDocument();
  });
});
