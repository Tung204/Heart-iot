import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StudioViewDetailPage } from './StudioViewDetailPage';
import type { SubjectSummary } from '@heart-iot/contracts/subjects';
import { stubFetch, SUBJECT } from '../../test/utils';
import {
  createStudioState,
  makePublication,
  makeViewSummary,
  PUB_1_ID,
  PUB_2_ID,
  STUDIO_VIEW_ID,
  studioDetailHandler,
  type StudioHandlerOptions,
  type StudioState,
} from './testFixtures';

function renderDetail(state: StudioState, options?: StudioHandlerOptions) {
  stubFetch(studioDetailHandler(state, options));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/app/studio/${STUDIO_VIEW_ID}`]}>
        <Routes>
          <Route path="/app/studio/:id" element={<StudioViewDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Chờ trang nạp xong: form soạn hiển thị khung ban đầu. */
async function waitForEditor() {
  await screen.findByLabelText('Bố cục');
  await screen.findByDisplayValue('Nhịp tim');
}

describe('StudioViewDetailPage — soạn config draft', () => {
  it('thêm widget, đổi thứ tự lên/xuống → PUT draft đúng thứ tự; xóa widget → config còn lại đúng', async () => {
    const state = createStudioState();
    renderDetail(state);
    const user = userEvent.setup();
    await waitForEditor();

    // Thêm widget thứ hai và đặt tiêu đề.
    await user.click(screen.getByRole('button', { name: 'Thêm khung' }));
    const titles = screen.getAllByLabelText(/^Tên khung/);
    expect(titles).toHaveLength(2);
    await user.type(titles[1]!, 'Biểu đồ nhịp tim');

    // Chuyển widget mới lên đầu.
    await user.click(screen.getByRole('button', { name: 'Chuyển khung Biểu đồ nhịp tim lên trên' }));

    // Lưu → body có widget-2 ở đầu, giữ nguyên thứ tự mảng (thứ tự layout có nghĩa).
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(state.calls.drafts).toHaveLength(1));
    const firstDraft = state.calls.drafts[0] as { config: { widgets: { id: string; title: string }[] }; baseRevision: number };
    expect(firstDraft.baseRevision).toBe(1);
    expect(firstDraft.config.widgets.map((widget) => widget.id)).toEqual(['widget-2', 'hr']);
    expect(firstDraft.config.widgets[0]!.title).toBe('Biểu đồ nhịp tim');

    // Chờ form đồng bộ lại từ bản đã lưu (widget-2 lên đầu) rồi xóa widget ban đầu.
    await waitFor(() =>
      expect(screen.getAllByLabelText(/^Tên khung/)[0]).toHaveValue('Biểu đồ nhịp tim'),
    );
    await user.click(screen.getByRole('button', { name: 'Xóa khung Nhịp tim' }));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(state.calls.drafts).toHaveLength(2));
    const secondDraft = state.calls.drafts[1] as { config: { widgets: { id: string }[] } };
    expect(secondDraft.config.widgets.map((widget) => widget.id)).toEqual(['widget-2']);
  });

  it('chọn loại và lựa chọn của khung → gửi đúng options, không phải viết JSON', async () => {
    const state = createStudioState();
    renderDetail(state);
    const user = userEvent.setup();
    await waitForEditor();

    await user.selectOptions(screen.getByLabelText('Loại'), 'alerts');
    await user.selectOptions(screen.getByLabelText('Số dòng'), '5 dòng');
    await user.selectOptions(screen.getByLabelText('Cảnh báo nào'), 'Tất cả');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(state.calls.drafts).toHaveLength(1));
    const draftInput = state.calls.drafts[0] as {
      config: { widgets: { type: string; options?: Record<string, unknown> }[] };
    };
    expect(draftInput.config.widgets[0]).toMatchObject({
      type: 'alerts',
      options: { limit: 5, includeResolved: true },
    });
  });

  it('đổi loại khung → bỏ lựa chọn của loại cũ', async () => {
    const state = createStudioState();
    renderDetail(state);
    const user = userEvent.setup();
    await waitForEditor();

    await user.selectOptions(screen.getByLabelText('Số cần xem'), 'Pin vòng đeo');
    await user.selectOptions(screen.getByLabelText('Loại'), 'chart');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(state.calls.drafts).toHaveLength(1));
    const draftInput = state.calls.drafts[0] as { config: { widgets: { options?: unknown }[] } };
    expect(draftInput.config.widgets[0]!.options).toBeUndefined();
  });

  it('tên khung bỏ trống → báo lỗi tại ô, không gửi', async () => {
    const state = createStudioState();
    renderDetail(state);
    const user = userEvent.setup();
    await waitForEditor();

    await user.clear(screen.getByLabelText(/^Tên khung/));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Vui lòng nhập giá trị.')).toBeInTheDocument();
    expect(state.calls.drafts).toHaveLength(0);
  });
});

describe('StudioViewDetailPage — preview', () => {
  it('preview mặc định hiện badge "Dữ liệu mẫu"; chọn hồ sơ → "Dữ liệu hồ sơ" + "Dữ liệu mô phỏng"', async () => {
    const state = createStudioState();
    renderDetail(state);
    const user = userEvent.setup();
    await waitForEditor();

    // Preview tự động (chế độ mẫu) khi nạp config draft — badge xuất hiện trong khung preview.
    expect(await screen.findByText('Dữ liệu mẫu', { selector: '.studio-datamode' })).toBeInTheDocument();

    // Chọn người là xem trước ngay bằng số đo của họ, kèm nhãn mô phỏng khi
    // telemetry là tổng hợp (D9: không dùng "Dữ liệu thật").
    await user.selectOptions(screen.getByLabelText('Xem trước với số đo của'), '1f2d3a4b-5c6d-4e7f-8a9b-0c1d2e3f4a5b');

    expect(await screen.findByText('Số đo · Bà Năm')).toBeInTheDocument();
    expect(screen.getByText('Dữ liệu mô phỏng')).toBeInTheDocument();
    expect(screen.queryByText(/Dữ liệu thật/)).not.toBeInTheDocument();
    const previews = state.calls.previews as { previewSubjectId?: string }[];
    expect(previews.at(-1)?.previewSubjectId).toBe('1f2d3a4b-5c6d-4e7f-8a9b-0c1d2e3f4a5b');
  });

  it('chưa lưu → nhắc bấm Lưu, khóa Công bố, không gọi POST previews', async () => {
    const state = createStudioState();
    renderDetail(state);
    const user = userEvent.setup();
    await waitForEditor();
    const previewCallsBefore = state.calls.previews.length;

    await user.clear(screen.getAllByLabelText(/^Tên khung/)[0]!);
    await user.type(screen.getAllByLabelText(/^Tên khung/)[0]!, 'Tiêu đề đã sửa');

    expect(await screen.findByText('Bấm Lưu để cập nhật phần xem trước.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Công bố' })).toBeDisabled();
    expect(state.calls.previews).toHaveLength(previewCallsBefore);
  });
});

describe('StudioViewDetailPage — xem trước sau khi lưu', () => {
  it('đang xem số đo của một người, lưu xong vẫn là số đo của người đó', async () => {
    const state = createStudioState();
    renderDetail(state);
    const user = userEvent.setup();
    await waitForEditor();

    await user.selectOptions(screen.getByLabelText('Xem trước với số đo của'), SUBJECT.id);
    expect(await screen.findByText('Số đo · Bà Năm')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Tên khung/), ' mới');
    const previewsBeforeSave = state.calls.previews.length;
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(state.calls.drafts).toHaveLength(1));
    expect(await screen.findByText('Số đo · Bà Năm')).toBeInTheDocument();
    expect(screen.queryByText('Dữ liệu mẫu', { selector: '.studio-datamode' })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        (state.calls.previews as { previewSubjectId?: string; draftRevision: number }[]).some(
          (call) => call.previewSubjectId === SUBJECT.id && call.draftRevision === 4,
        ),
      ).toBe(true),
    );
    // Sau khi lưu chỉ tải theo bản mới, không hỏi lại bản cũ (máy chủ sẽ trả 409).
    const afterSave = (state.calls.previews as { draftRevision: number }[]).slice(previewsBeforeSave);
    expect(afterSave.every((call) => call.draftRevision === 4)).toBe(true);
  });
});

describe('StudioViewDetailPage — publish', () => {
  it('công bố gửi đúng draftRevision/digest/baseRevision từ preview và note', async () => {
    const state = createStudioState();
    renderDetail(state);
    const user = userEvent.setup();
    await waitForEditor();

    // Nút công bố bật sau khi preview tự động thành công.
    const publishButton = await screen.findByRole('button', { name: 'Công bố' });
    expect(publishButton).not.toBeDisabled();

    await user.type(screen.getByLabelText(/Ghi chú/), 'Bản đầu tiên');
    await user.click(publishButton);

    await waitFor(() => expect(state.calls.publishes).toHaveLength(1));
    expect(state.calls.publishes[0]).toEqual({
      draftRevision: 3,
      digest: 'digest-r3-aaaa',
      baseRevision: 1,
      note: 'Bản đầu tiên',
    });
    expect(await screen.findByText(/Đã công bố bản 1/)).toBeInTheDocument();
  });

  it('409 APPROVAL_STALE → thông báo trạng thái hiện tại + nút tải lại, không tự publish lại', async () => {
    const state = createStudioState();
    renderDetail(state, {
      publishError: {
        code: 'APPROVAL_STALE',
        message: 'Bản đã duyệt không còn khớp trạng thái hiện tại, hãy preview lại.',
        details: {
          currentDraftRevision: 5,
          currentDraftDigest: 'digest-new-abcdef',
          currentBaseRevision: 2,
        },
      },
    });
    const user = userEvent.setup();
    await waitForEditor();

    const publishButton = await screen.findByRole('button', { name: 'Công bố' });
    await user.click(publishButton);

    expect(await screen.findByText('Bảng vừa được sửa ở nơi khác')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeInTheDocument();

    // Không tự gửi lại publish — chỉ đúng một lần gọi.
    expect(state.calls.publishes).toHaveLength(1);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(state.calls.publishes).toHaveLength(1);
  });
});

describe('StudioViewDetailPage — rollback', () => {
  it('rollback cần xác nhận và gửi đúng publicationId', async () => {
    const state = createStudioState();
    state.publications = [
      makePublication({ id: PUB_2_ID, revision: 2, digest: 'digest-r2-eeee', status: 'active' }),
      makePublication({ id: PUB_1_ID, revision: 1, digest: 'digest-r1-bbbb', status: 'superseded' }),
    ];
    renderDetail(state);
    const user = userEvent.setup();
    await waitForEditor();

    // Chỉ bản không còn dùng mới có nút Dùng lại.
    const rollbackButtons = await screen.findAllByRole('button', { name: 'Dùng lại' });
    expect(rollbackButtons).toHaveLength(1);

    // Bấm rollback → hộp xác nhận; chưa gửi gì.
    await user.click(rollbackButtons[0]!);
    expect(
      screen.getByText(/Dùng lại bản 1\?/),
    ).toBeInTheDocument();
    expect(state.calls.rollbacks).toHaveLength(0);

    // Xác nhận → gửi đúng publicationId của bản r1.
    await user.click(screen.getByRole('button', { name: 'Dùng bản này' }));
    await waitFor(() => expect(state.calls.rollbacks).toHaveLength(1));
    expect(state.calls.rollbacks[0]).toEqual({ publicationId: PUB_1_ID });
    expect(await screen.findByText(/Đã dùng lại bản 1, lưu thành bản 3/)).toBeInTheDocument();
  });
});

// P3-02 / Studio subject-scope phải có dòng nhận diện hồ sơ (pinned), lấy tên từ
// API chứ không hard-code; scope global/account không có dòng này.
describe('StudioViewDetailPage — dòng nhận diện hồ sơ', () => {
  it('scope subject → đúng một dòng "Đang theo dõi {tên}" trên H1, không select tự do', async () => {
    // Tên khác fixture mặc định để chứng minh lấy từ API view + danh sách hồ sơ.
    const subjectFromApi: SubjectSummary = {
      ...SUBJECT,
      id: '9f8e7d6c-5b4a-4392-8170-0f1e2d3c4b5a',
      displayName: 'Bà Trần Thị An',
      role: 'owner' as const,
      permissions: { ...SUBJECT.permissions, canViewMeasurements: true },
    };
    const state = createStudioState();
    state.view = makeViewSummary({ subjectId: subjectFromApi.id });
    renderDetail(state, { subjects: [subjectFromApi] });
    await waitForEditor();

    const context = await screen.findByRole('group', { name: 'Người được theo dõi' });
    expect(context).toHaveTextContent('Đang theo dõi Bà Trần Thị An');
    // Ghim theo view, không có select đổi hồ sơ tại đây.
    expect(within(context).queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getAllByRole('group', { name: 'Người được theo dõi' })).toHaveLength(1);

    // Dòng ngữ cảnh đứng trước H1 của trang.
    const heading = screen.getByRole('heading', { level: 1, name: 'Tổng quan hằng ngày' });
    expect(
      context.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('scope global → không có dòng nhận diện hồ sơ', async () => {
    const state = createStudioState();
    state.view = makeViewSummary({ scope: 'global', subjectId: null, key: 'toan-he-thong' });
    renderDetail(state);
    await waitForEditor();

    // Chờ danh sách hồ sơ đã tải xong (option của select preview) rồi mới kết luận.
    await screen.findByRole('option', { name: 'Bà Năm' });
    expect(
      screen.queryByRole('group', { name: 'Người được theo dõi' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/^Theo dõi:/)).not.toBeInTheDocument();
  });
});
