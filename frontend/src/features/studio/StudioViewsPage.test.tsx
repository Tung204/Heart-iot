import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StudioViewsPage } from './StudioViewsPage';
import { errorEnvelope, mockResponse, renderPage, SUBJECT, USER } from '../../test/utils';
import { makeViewSummary, STUDIO_VIEW_ID } from './testFixtures';

// Wave 3 studio — danh sách view: trạng thái rỗng/lỗi + tạo view hợp lệ.
describe('StudioViewsPage — danh sách view', () => {
  it('danh sách rỗng → EmptyState và có nút "Tạo view"', async () => {
    renderPage(
      <StudioViewsPage />,
      (url) => {
        const u = url;
        if (u.endsWith('/me')) return mockResponse({ user: USER });
        if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
        if (u.endsWith('/workspace-views')) return mockResponse({ items: [] });
        return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
      },
    );

    expect(await screen.findByText('Chưa có bảng nào')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tạo bảng' })).toBeInTheDocument();
  });

  it('lỗi tải danh sách → ErrorState, bấm "Thử lại" gọi lại và hiển thị danh sách rỗng', async () => {
    let listCalls = 0;
    renderPage(<StudioViewsPage />, (url) => {
      const u = url;
      if (u.endsWith('/me')) return mockResponse({ user: USER });
      if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
      if (u.endsWith('/workspace-views')) {
        listCalls += 1;
        if (listCalls === 1) {
          return mockResponse(errorEnvelope('Máy chủ đang bận.', 'INTERNAL'), 500);
        }
        return mockResponse({ items: [] });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    expect(await screen.findByText('Không tải được các bảng')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByText('Chưa có bảng nào')).toBeInTheDocument();
    expect(listCalls).toBe(2);
  });

  it('danh sách hiển thị key/scope/trạng thái/publication; tạo view gửi đúng body', async () => {
    const posted: unknown[] = [];
    renderPage(<StudioViewsPage />, (url, init) => {
      const u = url;
      const method = init?.method ?? 'GET';
      if (u.endsWith('/me')) return mockResponse({ user: USER });
      if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
      if (u.endsWith('/workspace-views') && method === 'POST') {
        posted.push(init?.body ? JSON.parse(String(init.body)) : null);
        return mockResponse(makeViewSummary({ id: '22222222-3333-4444-8555-666666666666' }), 201);
      }
      if (u.endsWith('/workspace-views')) {
        return mockResponse({
          items: [
            makeViewSummary({
              currentPublication: {
                id: '66666666-7777-4888-8999-000000000001',
                viewId: STUDIO_VIEW_ID,
                revision: 2,
                digest: 'abcdef1234567890',
                status: 'active',
                publishedAt: '2026-11-14T09:00:00.000Z',
                note: null,
                approvedBy: { id: USER.id, displayName: USER.displayName },
                publishedBy: { id: USER.id, displayName: USER.displayName },
              },
            }),
          ],
        });
      }
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    // Danh sách hiển thị thông tin view.
    expect(await screen.findByText('Tổng quan hằng ngày')).toBeInTheDocument();
    expect(screen.queryByText(/to-quan-hang-ngay|abcdef12/)).not.toBeInTheDocument();
    expect(screen.getByText('Người xem cùng')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sửa' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem' })).toBeInTheDocument();

    // Tạo view mới scope subject → body có subjectId của hồ sơ chủ.
    await user.click(screen.getByRole('button', { name: 'Tạo bảng' }));
    await user.type(screen.getByLabelText(/^Tên bảng/), 'Bảng đo của mẹ');
    await user.selectOptions(screen.getByLabelText(/Ai xem được/), 'subject');
    await user.selectOptions(screen.getByLabelText(/Người được theo dõi/), SUBJECT.id);
    await user.click(screen.getByRole('button', { name: 'Tạo và sửa tiếp' }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toEqual({
      key: expect.stringMatching(/^bang-do-cua-me-[a-z0-9]{6}$/),
      name: 'Bảng đo của mẹ',
      scope: 'subject',
      subjectId: SUBJECT.id,
      config: {
        version: 1,
        layout: 'stack',
        widgets: [{ id: 'widget-1', type: 'metric', title: 'Nhịp tim', span: 1 }],
      },
    });
  });

  it('chưa đặt tên → báo lỗi tại ô, không gọi POST', async () => {
    const posted: unknown[] = [];
    renderPage(<StudioViewsPage />, (url, init) => {
      const u = url;
      const method = init?.method ?? 'GET';
      if (u.endsWith('/me')) return mockResponse({ user: USER });
      if (u.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
      if (u.endsWith('/workspace-views') && method === 'POST') {
        posted.push(init?.body ? JSON.parse(String(init.body)) : null);
        return mockResponse(makeViewSummary(), 201);
      }
      if (u.endsWith('/workspace-views')) return mockResponse({ items: [] });
      return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
    });
    const user = userEvent.setup();

    await screen.findByText('Chưa có bảng nào');
    await user.click(screen.getByRole('button', { name: 'Tạo bảng' }));
    await user.click(screen.getByRole('button', { name: 'Tạo và sửa tiếp' }));

    expect(await screen.findByText('Hãy đặt tên bảng.')).toBeInTheDocument();
    expect(posted).toHaveLength(0);
  });
});
