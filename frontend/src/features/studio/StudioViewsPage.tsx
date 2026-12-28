import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from '../../components/Alert';
import { Button, ButtonLink } from '../../components/Button';
import { Card } from '../../components/Card';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { PageLoader } from '../../components/PageLoader';
import { PageHeader } from '../../components/PageHeader';
import { StatusPill } from '../../components/StatusPill';
import { TextField } from '../../components/Field';
import { formatDateTime, formatRelativeTime } from '../../lib/format';
import { getApiErrorMessage } from '../../lib/api';
import { zodFieldErrorMap } from '../../lib/validation';
import { useMe } from '../auth/useAuth';
import { useSubjects } from '../subjects/useSubjects';
import { createWorkspaceView, createViewSchema, fetchWorkspaceViews, studioQueryKeys } from './api';
import { defaultViewConfig, viewKeyFromName } from './configForm';
import { SCOPE_LABELS, VIEW_STATUS_LABELS, VIEW_STATUS_TONES } from './labels';
import '../../styles/studio.css';

type Scope = 'user' | 'subject' | 'global';

/**
 * /app/studio — danh sách workspace view người dùng có quyền thấy:
 * - Hàng: tên, ai xem được, trạng thái và lần sửa gần nhất.
 * - Tạo view mới (scope subject bắt buộc chọn hồ sơ mình làm chủ; global chỉ admin).
 * - Chỉ hiện hành động quản lý/xem bản công bố theo quyền owner hoặc admin (global).
 * Lối vào ở cuối trang Sức khỏe; không thêm mục vào menu chính.
 */
export function StudioViewsPage() {
  const me = useMe();
  const subjects = useSubjects();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const user = me.data?.user;
  const isAdmin = user?.role === 'admin';

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [scope, setScope] = useState<Scope>('user');
  const [subjectId, setSubjectId] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ fields: Record<string, string>; general: string[] }>({
    fields: {},
    general: [],
  });

  const views = useQuery({
    queryKey: studioQueryKeys.views,
    queryFn: ({ signal }) => fetchWorkspaceViews(signal),
  });

  const create = useMutation({
    mutationFn: () =>
      createWorkspaceView({
        key: viewKeyFromName(name),
        name,
        scope,
        subjectId: scope === 'subject' ? subjectId : undefined,
        config: defaultViewConfig(),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: studioQueryKeys.views });
      navigate(`/app/studio/${created.id}`);
    },
  });

  const ownedSubjects = (subjects.data ?? []).filter((item) => item.role === 'owner');

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    const parsed = createViewSchema.safeParse({
      key: viewKeyFromName(name),
      name,
      scope,
      subjectId: scope === 'subject' ? subjectId : undefined,
      config: defaultViewConfig(),
    });
    if (!parsed.success) {
      setFieldErrors(
        zodFieldErrorMap(parsed.error, { name, scope, subjectId }, {
          name: (_issue, value) => {
            if (String(value ?? '').trim() === '') return 'Hãy đặt tên bảng.';
            return 'Tên dài quá 120 ký tự.';
          },
          subjectId: () => 'Hãy chọn người được theo dõi.',
        }),
      );
      return;
    }
    setFieldErrors({ fields: {}, general: [] });
    create.mutate();
  };

  const canManage = (ownerUserId: string, viewScope: string) =>
    viewScope === 'global' ? isAdmin : ownerUserId === user?.id;

  const items = views.data?.items ?? [];

  return (
    <div className="studio-page">
      <nav className="studio-breadcrumb" aria-label="Đường dẫn">
        <Link to="/app/overview">Sức khỏe</Link>
      </nav>
      <PageHeader
        title="Bảng theo dõi"
        actions={
          <Button variant={creating ? 'secondary' : 'primary'} onClick={() => setCreating((value) => !value)}>
            {creating ? 'Đóng' : 'Tạo bảng'}
          </Button>
        }
      />

      {creating ? (
        <Card
          title="Tạo bảng mới"
          className="studio-create"
        >
          <form className="studio-create-form" onSubmit={handleCreate} noValidate>
            <TextField
              id="view-name"
              label="Tên bảng"
              required
              value={name}
              error={fieldErrors.fields.name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
            />
            <div className="field">
              <label className="field__label" htmlFor="view-scope">
                Ai xem được
              </label>
              <select
                id="view-scope"
                className="field__input"
                value={scope}
                onChange={(event) => {
                  setScope(event.target.value as Scope);
                  setSubjectId('');
                }}
              >
                <option value="user">Chỉ mình tôi</option>
                <option value="subject">Mọi người đang xem cùng một người thân</option>
                {isAdmin ? <option value="global">Mọi người dùng</option> : null}
              </select>
            </div>
            {scope === 'subject' ? (
              <div className="field">
                <label className="field__label" htmlFor="view-subject">
                  Người được theo dõi <span className="field__required" aria-hidden="true"> *</span>
                </label>
                {ownedSubjects.length === 0 ? (
                  <p className="field__hint">
                    Bạn chưa quản lý ai nên chưa tạo được loại này.
                  </p>
                ) : (
                  <select
                    id="view-subject"
                    className={`field__input${fieldErrors.fields.subjectId ? ' field__input--error' : ''}`}
                    aria-invalid={fieldErrors.fields.subjectId ? true : undefined}
                    aria-describedby={fieldErrors.fields.subjectId ? 'view-subject-error' : undefined}
                    value={subjectId}
                    onChange={(event) => setSubjectId(event.target.value)}
                  >
                    <option value="">Chọn một người</option>
                    {ownedSubjects.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.displayName}
                      </option>
                    ))}
                  </select>
                )}
                {fieldErrors.fields.subjectId ? (
                  <p className="field__error" id="view-subject-error" role="alert">
                    {fieldErrors.fields.subjectId}
                  </p>
                ) : null}
              </div>
            ) : null}
            {create.isError ? <Alert tone="error">{getApiErrorMessage(create.error)}</Alert> : null}
            {fieldErrors.general.length > 0 ? (
              <p className="field__error" role="alert">
                {fieldErrors.general.join(' ')}
              </p>
            ) : null}
            <div>
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? 'Đang tạo…' : 'Tạo và sửa tiếp'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <section className="studio-section" aria-labelledby="view-list-heading">
        <h2 id="view-list-heading" className="studio-section-title">
          Các bảng đã tạo
        </h2>
        {views.isPending ? (
          <PageLoader label="Đang tải các bảng…" />
        ) : views.isError ? (
          <ErrorState
            title="Không tải được các bảng"
            message={getApiErrorMessage(views.error)}
            onRetry={() => void views.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            title="Chưa có bảng nào"
            description="Tạo bảng để tự chọn số đo muốn xem cùng một chỗ."
          />
        ) : (
          <ul className="studio-view-list">
            {items.map((view) => {
              const publication = view.currentPublication;
              return (
                <li key={view.id} className="studio-view-row">
                  <div className="studio-view-row__main">
                    <p className="studio-view-row__title">
                      <span className="studio-view-row__name">{view.name}</span>
                      <StatusPill tone="neutral">{SCOPE_LABELS[view.scope]}</StatusPill>
                      <StatusPill tone={VIEW_STATUS_TONES[view.status]}>
                        {VIEW_STATUS_LABELS[view.status]}
                      </StatusPill>
                    </p>
                    <p className="studio-view-row__meta">
                      Sửa {formatRelativeTime(view.updatedAt) ?? formatDateTime(view.updatedAt)}
                    </p>
                  </div>
                  <div className="studio-view-row__actions">
                    {canManage(view.ownerUserId, view.scope) ? (
                      <ButtonLink to={`/app/studio/${view.id}`} variant="primary" size="sm">
                        Sửa
                      </ButtonLink>
                    ) : null}
                    {publication ? (
                      <ButtonLink to={`/app/studio/${view.id}/data`} variant="secondary" size="sm">
                        Xem
                      </ButtonLink>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
