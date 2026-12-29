import { afterEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  errorEnvelope,
  INCIDENT,
  mockResponse,
  renderApp,
  SUBJECT,
  SUBJECT_STATUS,
  USER,
} from '../../test/utils';
import { setActiveSubjectId } from '../subjects/selection';

const OTHER = { ...SUBJECT, id: '2f3d4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b', displayName: 'Ông Bình' };
const OTHER_INCIDENT = { ...INCIDENT, id: '7f8d9a0b-1c2d-4e3f-8a4b-5c6d7e8f9a0b', subjectId: OTHER.id };

interface Options {
  other?: Record<string, unknown>;
  otherAlerts?: () => Response;
}

function handler({ other = OTHER, otherAlerts }: Options, requested: string[] = []) {
  return (url: string) => {
    const u = String(url);
    requested.push(u);
    if (u.endsWith('/me')) return mockResponse({ user: USER });
    if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT, other] });
    if (u.endsWith('/status')) return mockResponse(SUBJECT_STATUS);
    if (u.includes(`/subjects/${OTHER.id}/alerts`)) {
      return (otherAlerts ?? (() => mockResponse({ items: [OTHER_INCIDENT], nextCursor: null })))();
    }
    if (u.includes('/alerts')) return mockResponse({ items: [], nextCursor: null });
    return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
  };
}

/** Dải đỏ của khung; các khung khác trên trang cũng dùng role="alert" cho lỗi tải. */
const redBanner = () => document.querySelector<HTMLElement>('.shell__banner--danger[role="alert"]');

describe('Cảnh báo của người không phải hồ sơ đang xem', () => {
  afterEach(() => setActiveSubjectId(null));

  it('đang xem bà Năm mà ông Bình bị ngã → dải đỏ ở đầu trang và số ở menu', async () => {
    renderApp('/app', handler({}));

    await screen.findByRole('link', { name: 'Xem cảnh báo của Ông Bình' });
    const banner = redBanner()!;
    expect(banner).toHaveTextContent('Ông Bình');
    expect(banner).toHaveTextContent(/Nghi ngã lúc .*Chưa ai nhận/);
    expect(within(banner).getByRole('link', { name: 'Xem cảnh báo của Ông Bình' })).toHaveAttribute(
      'href',
      `/app/alerts/${OTHER_INCIDENT.id}`,
    );
    expect(screen.getAllByRole('link', { name: /1 cảnh báo đang mở/ }).length).toBeGreaterThan(0);
  });

  it('đã có người nhận → không báo động nữa', async () => {
    renderApp(
      '/app',
      handler({
        otherAlerts: () =>
          mockResponse({
            items: [
              {
                ...OTHER_INCIDENT,
                state: 'acknowledged',
                acknowledgedBy: { userId: USER.id, displayName: USER.displayName },
              },
            ],
            nextCursor: null,
          }),
      }),
    );
    expect(await screen.findByText('Không có cảnh báo')).toBeInTheDocument();
    expect(redBanner()).toBeNull();
  });

  it('không được nhận cảnh báo của người kia → không gọi API của họ', async () => {
    const requested: string[] = [];
    renderApp(
      '/app',
      handler(
        {
          other: {
            ...OTHER,
            role: 'caregiver',
            permissions: { ...SUBJECT.permissions, canReceiveAlerts: false },
          },
        },
        requested,
      ),
    );
    expect(await screen.findByText('Không có cảnh báo')).toBeInTheDocument();
    expect(requested.some((url) => url.includes(`/subjects/${OTHER.id}/alerts`))).toBe(false);
  });

  it('không tải được cảnh báo của người kia → nói rõ và cho thử lại, không im lặng', async () => {
    let failing = true;
    const user = userEvent.setup();
    renderApp(
      '/app',
      handler({
        otherAlerts: () =>
          failing
            ? mockResponse(errorEnvelope('Máy chủ bận.', 'INTERNAL'), 500)
            : mockResponse({ items: [OTHER_INCIDENT], nextCursor: null }),
      }),
    );
    const notice = (await screen.findByText(/Chưa kiểm tra được cảnh báo của/)).closest<HTMLElement>(
      '[role="status"]',
    )!;
    expect(notice).toHaveTextContent('Ông Bình');
    failing = false;
    await user.click(within(notice).getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(redBanner()).toHaveTextContent('Ông Bình'));
    await waitFor(() =>
      expect(screen.queryByText(/Chưa kiểm tra được cảnh báo của/)).not.toBeInTheDocument(),
    );
  });
});
