import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PreviewResult, PublicationSummary, StudioWidget, ViewConfig } from '@heart-iot/contracts/studio';
import { canonicalConfigJson } from '@heart-iot/contracts/studio';
import { Alert } from '../../components/Alert';
import { Button, ButtonLink } from '../../components/Button';
import { Card } from '../../components/Card';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { PageLoader } from '../../components/PageLoader';
import { PageHeader } from '../../components/PageHeader';
import { StatusPill } from '../../components/StatusPill';
import { TextField } from '../../components/Field';
import { formatDateTime } from '../../lib/format';
import { getApiErrorMessage, isApiError, isConflictError } from '../../lib/api';
import { useMe } from '../auth/useAuth';
import { SubjectContextLine } from '../subjects/SubjectSwitcher';
import { useSubjects } from '../subjects/useSubjects';
import {
  createPreview,
  fetchPublications,
  fetchWorkspaceView,
  publishView,
  rollbackView,
  studioQueryKeys,
  updateViewDraft,
} from './api';
import {
  emptyConfigFormErrors,
  nextWidgetId,
  validateConfigForm,
  WIDGET_OPTION_FIELDS,
  withOption,
  type ConfigFormErrors,
} from './configForm';
import {
  PUBLICATION_STATUS_LABELS,
  PUBLICATION_STATUS_TONES,
  SCOPE_LABELS,
  VIEW_STATUS_LABELS,
  VIEW_STATUS_TONES,
  WIDGET_TYPE_LABELS,
} from './labels';
import { DataModeBadge, WidgetPreview } from './widgets';
import '../../styles/studio.css';

const MAX_WIDGETS = 12;

/**
 * /app/studio/:id — soạn draft → xem trước → công bố → lịch sử/rollback.
 * - Config draft chỉ lấy được qua POST previews (GET view không trả config), nên
 *   trang tự preview (chế độ dữ liệu mẫu) để nạp config vào form soạn.
 * - Lưu draft là compare-and-set theo baseRevision; 409 → đề nghị tải lại, không ghi đè.
 * - Bản xem trước tự tải theo bản đã lưu và người đang chọn; POST previews chỉ đọc.
 * - Nút công bố chỉ bật khi bản xem trước khớp bản đã lưu và không còn gì chưa lưu.
 * - 409 → mời tải lại, không tự công bố lại.
 */
export function StudioViewDetailPage() {
  const { id = '' } = useParams();
  const me = useMe();
  const subjects = useSubjects();
  const queryClient = useQueryClient();

  const user = me.data?.user;

  const view = useQuery({
    queryKey: studioQueryKeys.view(id),
    queryFn: ({ signal }) => fetchWorkspaceView(id, signal),
    enabled: Boolean(id),
  });
  const publications = useQuery({
    queryKey: studioQueryKeys.publications(id),
    queryFn: ({ signal }) => fetchPublications(id, signal),
    enabled: Boolean(id),
  });

  const isAdmin = user?.role === 'admin';
  const manageable = view.data
    ? view.data.ownerUserId === user?.id || (view.data.scope === 'global' && isAdmin)
    : false;

  // --- Nạp config draft qua preview chế độ mẫu (đọc draftRevision hiện tại). ---
  const draftConfigQuery = useQuery({
    queryKey: ['studio', 'views', id, 'draft-config', view.data?.draftRevision ?? 0] as const,
    queryFn: ({ signal }) =>
      createPreview(id, { draftRevision: view.data?.draftRevision as number }, signal),
    enabled: Boolean(id) && manageable && (view.data?.draftRevision ?? 0) >= 1,
    staleTime: 0,
  });

  // --- Trạng thái form soạn ---
  const [draft, setDraft] = useState<ViewConfig | null>(null);
  const [savedConfig, setSavedConfig] = useState<ViewConfig | null>(null);
  const [configErrors, setConfigErrors] = useState<ConfigFormErrors>(emptyConfigFormErrors());
  const [reloadToken, setReloadToken] = useState(0);
  const [previewSubjectId, setPreviewSubjectId] = useState('');
  const [note, setNote] = useState('');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [rollbackTarget, setRollbackTarget] = useState<PublicationSummary | null>(null);
  const [rollbackNotice, setRollbackNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!draftConfigQuery.data) return;
    const config = draftConfigQuery.data.config;
    setDraft(config);
    setSavedConfig(config);
    setConfigErrors(emptyConfigFormErrors());
  }, [draftConfigQuery.data?.digest, reloadToken]);

  const formResult = draft ? validateConfigForm(draft.layout, draft.widgets) : null;
  const dirty = Boolean(
    draft &&
      savedConfig &&
      formResult?.config &&
      canonicalConfigJson(formResult.config) !== canonicalConfigJson(savedConfig),
  );

  // --- Xem trước: dữ liệu mẫu, hoặc số đo của người đang chọn. ---
  const subjectPreview = useQuery({
    queryKey: ['studio', 'views', id, 'preview', view.data?.draftRevision ?? 0, previewSubjectId] as const,
    queryFn: ({ signal }) =>
      createPreview(id, { draftRevision: view.data?.draftRevision as number, previewSubjectId }, signal),
    enabled: Boolean(id) && manageable && (view.data?.draftRevision ?? 0) >= 1 && previewSubjectId !== '',
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  // Đã chọn người nào thì chỉ hiện số đo của người đó, không tạm hiện dữ liệu mẫu dưới tên họ.
  const shownPreview: PreviewResult | null =
    (previewSubjectId ? subjectPreview.data : draftConfigQuery.data) ?? null;

  const saveDraft = useMutation({
    mutationFn: () => {
      if (!formResult?.config || !view.data) throw new Error('Chưa đủ dữ liệu để lưu.');
      return updateViewDraft(id, { config: formResult.config, baseRevision: view.data.baseRevision });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(studioQueryKeys.view(id), updated);
      setSavedConfig(formResult?.config ?? null);
      setSaveNotice('Đã lưu.');
      void queryClient.invalidateQueries({ queryKey: studioQueryKeys.views, exact: true });
    },
    onError: (error) => {
      if (isConflictError(error)) setStale(true);
    },
  });

  const publish = useMutation({
    mutationFn: () => {
      const current = shownPreview;
      if (!current || !view.data) throw new Error('Chưa có bản xem trước để công bố.');
      return publishView(id, {
        draftRevision: current.draftRevision,
        digest: current.digest,
        baseRevision: view.data.baseRevision,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
    },
    onSuccess: (result) => {
      queryClient.setQueryData(studioQueryKeys.view(id), result.view);
      setPublishNotice(`Đã công bố bản ${result.publication.revision}.`);
      setNote('');
      void queryClient.invalidateQueries({ queryKey: studioQueryKeys.publications(id) });
      void queryClient.invalidateQueries({ queryKey: studioQueryKeys.views, exact: true });
    },
    onError: (error) => {
      if (isApiError(error) && error.code === 'APPROVAL_STALE') {
        setStale(true);
      } else {
        setPublishNotice(null);
      }
    },
  });

  const rollback = useMutation({
    mutationFn: () => {
      if (!rollbackTarget) throw new Error('Chưa chọn bản để dùng lại.');
      return rollbackView(id, { publicationId: rollbackTarget.id });
    },
    onSuccess: (result) => {
      setRollbackTarget(null);
      setRollbackNotice(
        `Đã dùng lại bản ${rollbackTarget?.revision ?? '?'}, lưu thành bản ${result.publication.revision}.`,
      );
      queryClient.setQueryData(studioQueryKeys.view(id), result.view);
      void queryClient.invalidateQueries({ queryKey: studioQueryKeys.publications(id) });
      void queryClient.invalidateQueries({ queryKey: studioQueryKeys.views, exact: true });
    },
  });

  const handleReload = () => {
    setStale(false);
    setRollbackNotice(null);
    setPublishNotice(null);
    setSaveNotice(null);
    setReloadToken((token) => token + 1);
    void view.refetch();
    void publications.refetch();
  };

  // --- Thao tác form widget ---
  const updateWidget = (index: number, patch: Partial<StudioWidget>) => {
    setDraft((current) =>
      current
        ? {
            ...current,
            widgets: current.widgets.map((widget, i) => (i === index ? { ...widget, ...patch } : widget)),
          }
        : current,
    );
  };

  const addWidget = () => {
    setDraft((current) => {
      if (!current || current.widgets.length >= MAX_WIDGETS) return current;
      return {
        ...current,
        widgets: [...current.widgets, { id: nextWidgetId(current.widgets), type: 'metric', title: '', span: 1 }],
      };
    });
  };

  const removeWidget = (index: number) => {
    setDraft((current) =>
      current ? { ...current, widgets: current.widgets.filter((_, i) => i !== index) } : current,
    );
  };

  const moveWidget = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    setDraft((current) => {
      if (!current || target < 0 || target >= current.widgets.length) return current;
      const widgets = [...current.widgets];
      const moving = widgets[index];
      const other = widgets[target];
      if (!moving || !other) return current;
      widgets[index] = other;
      widgets[target] = moving;
      return { ...current, widgets };
    });
  };

  const handleSave = () => {
    setSaveNotice(null);
    setStale(false);
    if (!formResult || !formResult.config) {
      setConfigErrors(formResult?.errors ?? emptyConfigFormErrors());
      return;
    }
    setConfigErrors(emptyConfigFormErrors());
    saveDraft.mutate();
  };

  const publishEnabled = Boolean(
    shownPreview &&
      view.data &&
      shownPreview.draftRevision === view.data.draftRevision &&
      formResult?.config &&
      !dirty,
  );

  // --- Render ---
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

  // View scope subject ghim theo đối tượng của view (subjectId từ API view). Tên
  // lấy từ danh sách hồ sơ API — không hard-code, không cho đổi tự do ở đây.
  const viewSubject =
    viewData.scope === 'subject'
      ? (subjects.data?.find((item) => item.id === viewData.subjectId) ?? null)
      : null;
  const subjectContext = viewSubject ? (
    <SubjectContextLine scope="pinned" subject={viewSubject} />
  ) : null;

  const breadcrumb = (
    <nav className="studio-breadcrumb" aria-label="Đường dẫn">
      <Link to="/app/overview">Sức khỏe</Link>
      <span aria-hidden="true">›</span>
      <Link to="/app/studio">Bảng theo dõi</Link>
    </nav>
  );

  const publication = viewData.currentPublication;

  if (!manageable) {
    return (
      <div className="studio-page">
        {breadcrumb}
        <PageHeader title={viewData.name} context={subjectContext} />
        {publication ? (
          <div className="studio-inline-action">
            <ButtonLink to={`/app/studio/${id}/data`}>Xem bảng</ButtonLink>
          </div>
        ) : (
          <EmptyState title="Bảng này chưa công bố" />
        )}
      </div>
    );
  }

  const widgetErrors = configErrors.widgets;
  const summarySource = shownPreview?.data.summary?.source;
  // Nhãn “Dữ liệu mẫu” đã nói đủ, không lặp lại thành cảnh báo.
  const previewWarnings = (shownPreview?.warnings ?? []).filter((line) => !line.startsWith('Dữ liệu mẫu'));
  const published = publications.data?.items ?? [];

  return (
    <div className="studio-page">
      {breadcrumb}
      <PageHeader
        title={viewData.name}
        context={subjectContext}
        actions={
          publication ? (
            <ButtonLink to={`/app/studio/${id}/data`} variant="secondary">
              Xem bảng
            </ButtonLink>
          ) : null
        }
      />
      <p className="studio-meta-line">
        <StatusPill tone="neutral">{SCOPE_LABELS[viewData.scope]}</StatusPill>
        <StatusPill tone={VIEW_STATUS_TONES[viewData.status]}>
          {VIEW_STATUS_LABELS[viewData.status]}
        </StatusPill>
      </p>

      {stale ? (
        <Alert tone="warning" title="Bảng vừa được sửa ở nơi khác">
          <p>Tải lại để lấy bản mới nhất. Phần bạn chưa lưu ở đây sẽ mất.</p>
          <div className="studio-inline-action">
            <Button variant="secondary" size="sm" onClick={handleReload}>
              Tải lại
            </Button>
          </div>
        </Alert>
      ) : null}
      {saveNotice ? <Alert tone="success">{saveNotice}</Alert> : null}
      {publishNotice ? <Alert tone="success">{publishNotice}</Alert> : null}
      {rollbackNotice ? <Alert tone="success">{rollbackNotice}</Alert> : null}

      <div className="studio-workbench">
        <section className="panel" aria-labelledby="draft-heading">
          <h2 id="draft-heading" className="panel__title">
            Các khung trong bảng
          </h2>

          {draftConfigQuery.isError ? (
            <ErrorState
              title="Không tải được nội dung bảng"
              message={getApiErrorMessage(draftConfigQuery.error)}
              onRetry={() => void draftConfigQuery.refetch()}
            />
          ) : !draft ? (
            <PageLoader label="Đang tải nội dung…" />
          ) : (
            <div className="studio-editor">
              <div className="field studio-layout-field">
                <label className="field__label" htmlFor="studio-layout">
                  Bố cục
                </label>
                <select
                  id="studio-layout"
                  className="field__input"
                  aria-invalid={configErrors.layout ? true : undefined}
                  value={draft.layout}
                  onChange={(event) =>
                    setDraft((current) => (current ? { ...current, layout: event.target.value as 'stack' | 'grid' } : current))
                  }
                >
                  <option value="stack">Một cột</option>
                  <option value="grid">Nhiều cột</option>
                </select>
                {configErrors.layout ? (
                  <p className="field__error" role="alert">
                    {configErrors.layout}
                  </p>
                ) : null}
              </div>

              <ol className="studio-widget-list">
                {draft.widgets.map((widget, index) => {
                  const errors = widgetErrors[index] ?? null;
                  return (
                    <li key={`${widget.id}-${index}`} className="studio-widget-editor">
                      <div className="studio-widget-editor__head">
                        <p className="studio-widget-editor__label">
                          Khung {index + 1}
                        </p>
                        <div className="studio-widget-editor__actions">
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={index === 0}
                            aria-label={`Chuyển khung ${widget.title || index + 1} lên trên`}
                            onClick={() => moveWidget(index, -1)}
                          >
                            ↑ Lên
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={index === draft.widgets.length - 1}
                            aria-label={`Chuyển khung ${widget.title || index + 1} xuống dưới`}
                            onClick={() => moveWidget(index, 1)}
                          >
                            ↓ Xuống
                          </Button>
                          <Button
                            variant="danger-quiet"
                            size="sm"
                            aria-label={`Xóa khung ${widget.title || index + 1}`}
                            onClick={() => removeWidget(index)}
                          >
                            Xóa
                          </Button>
                        </div>
                      </div>
                      <div className="studio-widget-editor__fields">
                        <TextField
                          id={`widget-${index}-title`}
                          label="Tên khung"
                          required
                          value={widget.title}
                          error={errors?.title ?? errors?.id}
                          onChange={(event) => updateWidget(index, { title: event.target.value })}
                          maxLength={80}
                        />
                        <div className="field">
                          <label className="field__label" htmlFor={`widget-${index}-type`}>
                            Loại
                          </label>
                          <select
                            id={`widget-${index}-type`}
                            className="field__input"
                            value={widget.type}
                            onChange={(event) =>
                              // Lựa chọn của loại cũ không dùng được cho loại mới.
                              updateWidget(index, {
                                type: event.target.value as StudioWidget['type'],
                                options: undefined,
                              })
                            }
                          >
                            {Object.entries(WIDGET_TYPE_LABELS).map(([type, label]) => (
                              <option key={type} value={type}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                        {WIDGET_OPTION_FIELDS[widget.type].map((field) => {
                          const selected = field.choices.findIndex(
                            (choice) => choice.value === widget.options?.[field.key],
                          );
                          const current = widget.options?.[field.key];
                          return (
                            <div className="field" key={field.key}>
                              <label className="field__label" htmlFor={`widget-${index}-${field.key}`}>
                                {field.label}
                              </label>
                              <select
                                id={`widget-${index}-${field.key}`}
                                className="field__input"
                                value={selected}
                                onChange={(event) =>
                                  updateWidget(
                                    index,
                                    withOption(widget, field.key, field.choices[Number(event.target.value)]?.value),
                                  )
                                }
                              >
                                {selected === -1 ? (
                                  <option value={-1}>
                                    {current === undefined ? 'Tự chọn' : `Đang đặt: ${String(current)}`}
                                  </option>
                                ) : null}
                                {field.choices.map((choice, choiceIndex) => (
                                  <option key={choice.label} value={choiceIndex}>
                                    {choice.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        })}
                        {draft.layout === 'grid' ? (
                          <div className="field">
                            <label className="field__label" htmlFor={`widget-${index}-span`}>
                              Độ rộng
                            </label>
                            <select
                              id={`widget-${index}-span`}
                              className="field__input"
                              value={widget.span}
                              onChange={(event) =>
                                updateWidget(index, { span: Number(event.target.value) as 1 | 2 | 3 })
                              }
                            >
                              <option value={1}>Hẹp</option>
                              <option value={2}>Vừa</option>
                              <option value={3}>Rộng</option>
                            </select>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>

              {configErrors.general.length > 0 ? (
                <Alert tone="error" title="Chưa lưu được">
                  {configErrors.general.join(' ')}
                </Alert>
              ) : null}
              {saveDraft.isError && !stale ? (
                <Alert tone="error">{getApiErrorMessage(saveDraft.error)}</Alert>
              ) : null}

              <div className="studio-actions-row">
                <Button
                  variant="secondary"
                  onClick={addWidget}
                  disabled={draft.widgets.length >= MAX_WIDGETS}
                >
                  Thêm khung
                </Button>
                <Button onClick={handleSave} disabled={saveDraft.isPending}>
                  {saveDraft.isPending ? 'Đang lưu…' : 'Lưu'}
                </Button>
              </div>
            </div>
          )}
        </section>

        <div className="studio-column">
          <section className="panel" aria-labelledby="preview-heading">
            <div className="studio-preview__head">
              <h2 id="preview-heading" className="panel__title">
                Xem trước
              </h2>
              <div className="field">
                <label className="visually-hidden" htmlFor="preview-subject">
                  Xem trước với số đo của
                </label>
                <select
                  id="preview-subject"
                  className="field__input"
                  value={previewSubjectId}
                  onChange={(event) => setPreviewSubjectId(event.target.value)}
                >
                  <option value="">Dữ liệu mẫu</option>
                  {(subjects.data ?? []).map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.displayName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {dirty ? <Alert tone="info">Bấm Lưu để cập nhật phần xem trước.</Alert> : null}
            {previewSubjectId && subjectPreview.isError ? (
              <ErrorState
                title="Chưa xem trước được"
                message={getApiErrorMessage(subjectPreview.error)}
                onRetry={() => void subjectPreview.refetch()}
              />
            ) : null}
            {previewSubjectId && subjectPreview.isPending ? <PageLoader label="Đang tải số đo…" /> : null}
            {shownPreview ? (
              <div className="studio-preview-block">
                <div className="studio-data-head">
                  <DataModeBadge
                    sample={shownPreview.data.sample}
                    subjectName={shownPreview.data.subject?.displayName}
                    synthetic={!shownPreview.data.sample && summarySource === 'synthetic'}
                  />
                </div>
                {previewWarnings.length > 0 ? (
                  <Alert tone="warning" title="Lưu ý">
                    <ul className="studio-warning-list">
                      {previewWarnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </Alert>
                ) : null}
                <WidgetPreview config={shownPreview.config} data={shownPreview.data} />
              </div>
            ) : null}
          </section>

          <section className="panel" aria-labelledby="publish-heading">
            <h2 id="publish-heading" className="panel__title">
              Công bố
            </h2>
            <TextField
              id="publish-note"
              label="Ghi chú (tùy chọn)"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={300}
            />
            <Button onClick={() => publish.mutate()} disabled={!publishEnabled || publish.isPending}>
              {publish.isPending ? 'Đang công bố…' : 'Công bố'}
            </Button>
            {publish.isError && !stale ? (
              <Alert tone="error" title="Không công bố được">
                {getApiErrorMessage(publish.error)}
              </Alert>
            ) : null}
          </section>
        </div>
      </div>

      {publications.isError ? (
        <ErrorState
          title="Không tải được các bản đã công bố"
          message={getApiErrorMessage(publications.error)}
          onRetry={() => void publications.refetch()}
        />
      ) : published.length > 0 ? (
        <details className="more" open={rollbackTarget !== null || undefined}>
          <summary>
            Các bản đã công bố <small>{published.length}</small>
          </summary>
          <ul className="studio-publication-list">
            {published.map((item) => (
              <li key={item.id} className="studio-publication">
                <div className="studio-publication__main">
                  <p className="studio-publication__title">
                    Bản {item.revision}
                    <StatusPill tone={PUBLICATION_STATUS_TONES[item.status]}>
                      {PUBLICATION_STATUS_LABELS[item.status]}
                    </StatusPill>
                  </p>
                  <p className="studio-publication__meta">
                    {formatDateTime(item.publishedAt)} · {item.publishedBy.displayName}
                    {item.note ? ` · ${item.note}` : ''}
                  </p>
                </div>
                {item.status !== 'active' ? (
                  rollbackTarget?.id === item.id ? (
                    <div className="studio-confirm" role="group" aria-label={`Xác nhận dùng lại bản ${item.revision}`}>
                      <p>Dùng lại bản {item.revision}? Bản đang dùng vẫn được giữ trong danh sách này.</p>
                      <div className="studio-actions-row">
                        <Button size="sm" disabled={rollback.isPending} onClick={() => rollback.mutate()}>
                          {rollback.isPending ? 'Đang đổi…' : 'Dùng bản này'}
                        </Button>
                        <Button
                          variant="subtle"
                          size="sm"
                          disabled={rollback.isPending}
                          onClick={() => setRollbackTarget(null)}
                        >
                          Hủy
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button variant="secondary" size="sm" onClick={() => setRollbackTarget(item)}>
                      Dùng lại
                    </Button>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {rollback.isError ? (
        <Alert tone="error" title="Không dùng lại được bản cũ">
          {getApiErrorMessage(rollback.error)}
        </Alert>
      ) : null}
    </div>
  );
}
