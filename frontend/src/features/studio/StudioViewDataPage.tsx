import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert } from '../../components/Alert';
import { ButtonLink } from '../../components/Button';
import { Card } from '../../components/Card';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { PageLoader } from '../../components/PageLoader';
import { PageHeader } from '../../components/PageHeader';
import { StatusPill } from '../../components/StatusPill';
import { formatDateTime } from '../../lib/format';
import { getApiErrorMessage } from '../../lib/api';
import { useSubjects } from '../subjects/useSubjects';
import { fetchViewData, fetchWorkspaceView, studioQueryKeys } from './api';
import { SCOPE_LABELS } from './labels';
import { DataModeBadge, WidgetPreview } from './widgets';
import '../../styles/studio.css';

/**
 * /app/studio/:id/data — render **bản công bố đang hoạt động**.
 * API chỉ trả publication active, không trả draft config; draft chỉ xem qua
 * “Xem trước” ở trang quản lý, có nhãn riêng. View chưa công bố → thông báo rõ,
 * không lấp bằng dữ liệu mẫu.
 * Scope user/global cần chọn hồ sơ có quyền (query subjectId); scope subject
 * mặc định dùng subjectId của view.
 */
export function StudioViewDataPage() {
  const { id = '' } = useParams();
  const subjects = useSubjects();

  const view = useQuery({
    queryKey: studioQueryKeys.view(id),
    queryFn: ({ signal }) => fetchWorkspaceView(id, signal),
    enabled: Boolean(id),
  });

  const defaultSubjectId = view.data?.scope === 'subject' ? view.data.subjectId ?? '' : '';
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const effectiveSubjectId = selectedSubjectId ?? defaultSubjectId;

  const published = Boolean(view.data?.currentPublication);

  const data = useQuery({
    queryKey: studioQueryKeys.viewData(id, effectiveSubjectId),
    queryFn: ({ signal }) => fetchViewData(id, effectiveSubjectId || null, signal),
    enabled: Boolean(id) && published && Boolean(effectiveSubjectId),
    staleTime: 15_000,
  });

  if (view.isPending) return <PageLoader label="Đang tải bảng…" />;
  if (view.isError) {
    return (
      <ErrorState
        title="Không tải được bảng"
        message={getApiErrorMessage(view.error)}
        onRetry={() => void view.refetch()}
      />
    );
  }
  const viewData = view.data;
  if (!viewData) return null;

  const breadcrumb = (
    <nav className="studio-breadcrumb" aria-label="Đường dẫn">
      <Link to="/app/overview">Sức khỏe</Link>
      <span aria-hidden="true">›</span>
      <Link to="/app/studio">Bảng theo dõi</Link>
      <span aria-hidden="true">›</span>
      <Link to={`/app/studio/${id}`}>{viewData.name}</Link>
    </nav>
  );

  if (!published) {
    return (
      <div className="studio-page">
        {breadcrumb}
        <PageHeader title={viewData.name} />
        <EmptyState
          title="Bảng này chưa công bố"
          description="Hãy mở phần sửa, xem trước rồi bấm Công bố."
          action={<ButtonLink to={`/app/studio/${id}`}>Sửa bảng</ButtonLink>}
        />
      </div>
    );
  }

  const needsSubjectPick = !effectiveSubjectId;
  const scopeLacksSubject = viewData.scope === 'subject' && !effectiveSubjectId;

  // Ưu tiên publication trong chính response dữ liệu: đó là bản mà config/digest
  // đang render, nên revision + digest trên trang luôn khớp payload.
  const dataPublication = data.data?.view.currentPublication ?? null;
  const publication = dataPublication ?? viewData.currentPublication;
  const renderedRevision =
    data.data?.view.currentPublication?.revision ?? publication?.revision ?? null;

  // Owner/admin nhận draftDigest từ GET view. Khác digest bản công bố nghĩa là
  // có bản nháp chưa công bố (ví dụ sau rollback) — nêu rõ, không trộn vào trang này.
  const hasUnpublishedDraft = Boolean(
    viewData.draftDigest &&
      viewData.currentPublication &&
      viewData.draftDigest !== viewData.currentPublication.digest,
  );

  const summarySource = data.data?.data.summary?.source;
  const subjectName = data.data?.data.subject?.displayName;

  return (
    <div className="studio-page">
      {breadcrumb}
      <PageHeader
        title={viewData.name}
        actions={
          <ButtonLink to={`/app/studio/${id}`} variant="secondary">
            Sửa bảng
          </ButtonLink>
        }
      />
      {hasUnpublishedDraft ? (
        <Alert tone="info" title="Có bản sửa chưa công bố">
          <p>Trang này vẫn hiện bản đã công bố.</p>
          <div className="studio-inline-action">
            <ButtonLink to={`/app/studio/${id}`} variant="secondary" size="sm">
              Xem bản đang sửa
            </ButtonLink>
          </div>
        </Alert>
      ) : null}

      {viewData.scope !== 'subject' ? (
        <div className="field studio-subject-picker">
          <label className="field__label" htmlFor="data-subject">
            Số đo của
          </label>
          <select
            id="data-subject"
            className="field__input"
            value={effectiveSubjectId}
            onChange={(event) => setSelectedSubjectId(event.target.value)}
          >
            <option value="">Chọn một người</option>
            {(subjects.data ?? []).map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.displayName}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {needsSubjectPick ? (
        scopeLacksSubject ? (
          <Alert tone="warning" title="Bảng chưa gắn với ai">
            Không có người được theo dõi nên chưa có số đo để hiện.
          </Alert>
        ) : (
          <Alert tone="info" title="Chưa chọn người xem">
            Chọn một người ở trên để xem số đo.
          </Alert>
        )
      ) : null}

      {!needsSubjectPick && data.isPending ? (
        <PageLoader label="Đang tải số đo…" />
      ) : null}
      {!needsSubjectPick && data.isError ? (
        <ErrorState
          title="Không tải được số đo"
          message={getApiErrorMessage(data.error)}
          onRetry={() => void data.refetch()}
        />
      ) : null}
      {data.data ? (
        <Card>
          <div className="studio-data-head">
            <DataModeBadge
              sample={data.data.data.sample}
              subjectName={subjectName}
              synthetic={!data.data.data.sample && summarySource === 'synthetic'}
            />
            <span className="studio-datamode studio-datamode--note">
              Bản {renderedRevision} · tải lúc {formatDateTime(data.data.checkedAt)}
            </span>
          </div>
          <div className="studio-preview">
            <WidgetPreview config={data.data.config} data={data.data.data} />
          </div>
        </Card>
      ) : null}
    </div>
  );
}
