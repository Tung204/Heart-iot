import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AssistantDraft,
  AssistantTaskDraftInput,
} from '@heart-iot/contracts/assistant';
import type { CreateReminderInput } from '@heart-iot/contracts/reminders';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { PageLoader } from '../../components/PageLoader';
import { StatusPill } from '../../components/StatusPill';
import { getApiErrorMessage, isApiError, isConflictError, isNotFoundError } from '../../lib/api';
import { formatDateTime, formatTime } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import {
  REMINDER_KIND_LABELS,
  formatReminderRange,
  formatReminderTimes,
  formatWeekdays,
} from '../care/labels';
import { ReminderForm } from '../care/ReminderForm';
import { fetchSubjectDevices } from '../devices/api';
import { tasksQueryKeys } from '../tasks/api';
import {
  cancelAssistantDraft,
  confirmAssistantDraft,
  createAssistantDraft,
  createAssistantDraftFromText,
  createDraftRequestKey,
  fetchAssistantCapabilities,
  fetchAssistantDrafts,
  updateAssistantDraft,
} from './api';
import { TASK_KIND_LABELS, TaskDraftForm } from './TaskDraftForm';

type ComposerMode = 'closed' | 'reminder_text' | 'reminder_form' | 'task_form';

interface AssistantDraftsSectionProps {
  subjectId: string;
  subjectName: string;
  subjectTimezone: string;
  isOwner: boolean;
  /** Câu lệnh từ ô hỏi đáp được chủ hồ sơ chọn chuyển sang tạo nháp lịch nhắc. */
  incomingReminderText: string | null;
  onConsumeIncomingText: () => void;
}

/**
 * Hành động có kiểm soát của Trợ lý AI (V11a / FR-21).
 *
 * - Chỉ chủ hồ sơ mới thấy lối vào tạo nháp và tải nháp đang chờ (tránh 403).
 * - Nháp chỉ lưu bảng tạm, hết hạn sau 15 phút; chỉ khi bấm "Xác nhận lưu" mới
 *   tạo lịch nhắc hoặc việc bảo trì.
 * - Khối `<details>` ranh giới `can/cannot` lazy-load khi mở (cả chủ hồ sơ và
 *   người thân đều xem được).
 */
export function AssistantDraftsSection({
  subjectId,
  subjectName,
  subjectTimezone,
  isOwner,
  incomingReminderText,
  onConsumeIncomingText,
}: AssistantDraftsSectionProps) {
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<ComposerMode>('closed');
  const [commandText, setCommandText] = useState('');
  const [commandError, setCommandError] = useState<string | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [capsOpen, setCapsOpen] = useState(false);
  const [notice, setNotice] = useState<{
    tone: 'success' | 'info' | 'warning';
    title: string;
    message: string;
    link?: { to: string; label: string };
  } | null>(null);

  // Đổi hồ sơ phải reset toàn bộ trạng thái soạn/sửa nháp.
  useEffect(() => {
    setMode('closed');
    setCommandText('');
    setCommandError(null);
    setEditingDraftId(null);
    setNotice(null);
  }, [subjectId]);

  // Khôi phục nháp còn hạn khi mở /app — chỉ gọi cho chủ hồ sơ.
  const draftsQuery = useQuery({
    queryKey: queryKeys.assistantDrafts(subjectId),
    queryFn: ({ signal }) => fetchAssistantDrafts(subjectId, signal),
    enabled: isOwner && Boolean(subjectId),
    staleTime: 15_000,
  });

  // Chỉ tải thiết bị khi cần tạo/sửa nháp việc bảo trì hoặc khi đang có nháp task.
  const activeDrafts =
    draftsQuery.isError && isNotFoundError(draftsQuery.error) ? [] : (draftsQuery.data ?? []);
  const hasTaskDraft = activeDrafts.some((draft) => draft.capability === 'maintenance_task.create');
  const devicesQuery = useQuery({
    queryKey: queryKeys.subjectDevices(subjectId),
    queryFn: ({ signal }) => fetchSubjectDevices(subjectId, signal),
    enabled: isOwner && Boolean(subjectId) && (mode === 'task_form' || hasTaskDraft),
    staleTime: 30_000,
  });

  // Ranh giới can/cannot chỉ tải khi người dùng mở <details>.
  const capabilitiesQuery = useQuery({
    queryKey: queryKeys.assistantCapabilities(subjectId),
    queryFn: ({ signal }) => fetchAssistantCapabilities(subjectId, signal),
    enabled: Boolean(subjectId) && capsOpen,
    staleTime: 30_000,
  });

  const invalidateDrafts = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.assistantDrafts(subjectId) });
  };

  const fromText = useMutation({
    mutationFn: (text: string) =>
      createAssistantDraftFromText(subjectId, { text, requestKey: createDraftRequestKey() }),
    onSuccess: () => {
      setCommandText('');
      setCommandError(null);
      setMode('closed');
      setNotice({
        tone: 'info',
        title: 'Đã tạo nháp lịch nhắc',
        message: 'Hãy kiểm tra nội dung bên dưới và bấm Xác nhận lưu để áp dụng.',
      });
      invalidateDrafts();
    },
    onError: (error) => {
      setCommandError(getApiErrorMessage(error, 'Chưa hiểu đủ thông tin để tạo nháp lịch nhắc.'));
    },
  });

  const createStructured = useMutation({
    mutationFn: (
      payload:
        | { capability: 'care_reminder.create'; input: CreateReminderInput }
        | { capability: 'maintenance_task.create'; input: AssistantTaskDraftInput },
    ) => createAssistantDraft(subjectId, { ...payload, requestKey: createDraftRequestKey() }),
    onSuccess: (created) => {
      setMode('closed');
      setNotice({
        tone: 'info',
        title:
          created.capability === 'care_reminder.create'
            ? 'Đã tạo nháp lịch nhắc'
            : 'Đã tạo nháp việc bảo trì',
        message: 'Dữ liệu chưa được lưu chính thức. Hãy kiểm tra và bấm Xác nhận lưu.',
      });
      invalidateDrafts();
    },
  });

  const editDraft = useMutation({
    mutationFn: ({
      draftId,
      input,
    }: {
      draftId: string;
      input: CreateReminderInput | AssistantTaskDraftInput;
    }) => updateAssistantDraft(draftId, { input } as { input: CreateReminderInput } | { input: AssistantTaskDraftInput }),
    onSuccess: () => {
      setEditingDraftId(null);
      setNotice({
        tone: 'info',
        title: 'Đã cập nhật bản nháp',
        message: 'Nội dung nháp đã thay đổi; vẫn cần bấm Xác nhận lưu để áp dụng.',
      });
      invalidateDrafts();
    },
    onError: (error) => {
      if (isConflictError(error)) {
        setEditingDraftId(null);
        setNotice({
          tone: 'warning',
          title: 'Nháp không còn chỉnh sửa được',
          message: getApiErrorMessage(error, 'Nháp có thể đã hết hạn; hãy tạo nháp mới.'),
        });
        invalidateDrafts();
      }
    },
  });

  const confirm = useMutation({
    mutationFn: (draftId: string) => confirmAssistantDraft(draftId),
    onSuccess: (confirmed) => {
      setEditingDraftId(null);
      invalidateDrafts();
      if (confirmed.capability === 'care_reminder.create') {
        void queryClient.invalidateQueries({ queryKey: queryKeys.reminders(subjectId) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.remindersToday(subjectId) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.careAdherenceAll(subjectId) });
        setNotice({
          tone: 'success',
          title: 'Đã lưu lịch nhắc chăm sóc',
          message: `Lịch “${confirmed.preview.title}” đã được tạo cho ${subjectName}.`,
          link: { to: '/app/care', label: 'Mở Nhắc chăm sóc →' },
        });
      } else {
        void queryClient.invalidateQueries({ queryKey: tasksQueryKeys.all });
        setNotice({
          tone: 'success',
          title: 'Đã lưu việc bảo trì thiết bị',
          message: `Công việc “${confirmed.preview.title}” đã được tạo cho ${subjectName}.`,
          link: { to: '/app/tasks', label: 'Mở Công việc bảo trì →' },
        });
      }
    },
    onError: (error) => {
      if (isConflictError(error)) {
        setNotice({
          tone: 'warning',
          title: 'Không thể xác nhận nháp',
          message: getApiErrorMessage(error, 'Nháp đã hết hạn hoặc thay đổi; hãy tạo nháp mới.'),
        });
        invalidateDrafts();
      }
    },
  });

  const cancel = useMutation({
    mutationFn: (draftId: string) => cancelAssistantDraft(draftId),
    onSuccess: () => {
      setEditingDraftId(null);
      setNotice({
        tone: 'info',
        title: 'Đã hủy nháp',
        message: 'Không có lịch nhắc hay công việc nào được ghi vào hệ thống.',
      });
      invalidateDrafts();
    },
    onError: (error) => {
      if (isConflictError(error)) {
        invalidateDrafts();
      }
    },
  });

  // Nhận câu lệnh từ ô hỏi đáp khi chủ hồ sơ bấm nút chuyển nhanh.
  useEffect(() => {
    if (!incomingReminderText || !isOwner) return;
    setMode('reminder_text');
    setCommandText(incomingReminderText);
    setCommandError(null);
    setNotice(null);
    onConsumeIncomingText();
    fromText.mutate(incomingReminderText);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingReminderText, isOwner]);

  const handleCommandSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = commandText.trim();
    if (trimmed.length < 3) {
      setCommandError('Hãy nhập yêu cầu cụ thể hơn, ví dụ “Nhắc tôi uống thuốc lúc 8h hằng ngày”.');
      return;
    }
    setCommandError(null);
    fromText.mutate(trimmed);
  };

  const deviceLabel = (deviceId: string): string => {
    const found = devicesQuery.data?.items.find((item) => item.deviceId === deviceId);
    return found ? `${found.label} (${found.serial})` : deviceId;
  };

  const renderDraftPreview = (draft: AssistantDraft) => {
    if (draft.capability === 'care_reminder.create') {
      const p = draft.preview;
      return (
        <dl className="assistant-draft__dl">
          <div>
            <dt>Việc cần nhắc</dt>
            <dd>{p.title}</dd>
          </div>
          <div>
            <dt>Loại</dt>
            <dd>{REMINDER_KIND_LABELS[p.kind]}</dd>
          </div>
          <div>
            <dt>Giờ nhắc</dt>
            <dd>{formatReminderTimes(p.times)}</dd>
          </div>
          <div>
            <dt>Lặp lại</dt>
            <dd>{formatWeekdays(p.weekdays)}</dd>
          </div>
          <div>
            <dt>Khoảng ngày</dt>
            <dd>{formatReminderRange({ startsOn: p.startsOn, endsOn: p.endsOn ?? null })}</dd>
          </div>
          {p.note ? (
            <div>
              <dt>Ghi chú</dt>
              <dd>{p.note}</dd>
            </div>
          ) : null}
        </dl>
      );
    }

    const p = draft.preview;
    return (
      <dl className="assistant-draft__dl">
        <div>
          <dt>Công việc</dt>
          <dd>{p.title}</dd>
        </div>
        <div>
          <dt>Loại</dt>
          <dd>{TASK_KIND_LABELS[p.kind]}</dd>
        </div>
        <div>
          <dt>Thiết bị</dt>
          <dd>{deviceLabel(p.deviceId)}</dd>
        </div>
        <div>
          <dt>Ưu tiên</dt>
          <dd>{p.priority}</dd>
        </div>
        {p.dueAt ? (
          <div>
            <dt>Hạn xử lý</dt>
            <dd>{formatDateTime(p.dueAt)}</dd>
          </div>
        ) : null}
        {p.notes ? (
          <div>
            <dt>Ghi chú</dt>
            <dd>{p.notes}</dd>
          </div>
        ) : null}
      </dl>
    );
  };

  return (
    <div className="assistant-actions">
      {isOwner ? (
        <>
          <div className="assistant-actions__bar" role="group" aria-label="Tạo nháp hành động">
            <Button
              variant={mode === 'reminder_text' || mode === 'reminder_form' ? 'primary' : 'secondary'}
              size="sm"
              aria-expanded={mode === 'reminder_text' || mode === 'reminder_form'}
              onClick={() => {
                setCommandError(null);
                createStructured.reset();
                setMode((prev) =>
                  prev === 'reminder_text' || prev === 'reminder_form' ? 'closed' : 'reminder_text',
                );
              }}
            >
              Nháp lịch nhắc
            </Button>
            <Button
              variant={mode === 'task_form' ? 'primary' : 'secondary'}
              size="sm"
              aria-expanded={mode === 'task_form'}
              onClick={() => {
                setCommandError(null);
                createStructured.reset();
                setMode((prev) => (prev === 'task_form' ? 'closed' : 'task_form'));
              }}
            >
              Nháp việc bảo trì
            </Button>
          </div>

          {mode === 'reminder_text' ? (
            <div className="assistant-composer">
              <div className="assistant-composer__head">
                <h3 className="assistant-composer__title">Tạo nháp lịch nhắc từ câu ngắn</h3>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => {
                    setCommandError(null);
                    createStructured.reset();
                    setMode('reminder_form');
                  }}
                >
                  Dùng biểu mẫu
                </Button>
              </div>
              <form className="assistant-draft-form" onSubmit={handleCommandSubmit} noValidate>
                <label className="field__label" htmlFor="assistant-draft-command">
                  Yêu cầu nhắc chăm sóc cho {subjectName}
                </label>
                <input
                  id="assistant-draft-command"
                  className={`field__input${commandError ? ' field__input--error' : ''}`}
                  type="text"
                  placeholder="Ví dụ: Nhắc tôi uống thuốc lúc 8h hằng ngày"
                  maxLength={500}
                  value={commandText}
                  onChange={(event) => {
                    setCommandText(event.target.value);
                    setCommandError(null);
                  }}
                />
                <p className="field__hint">
                  Parser nhận câu mở đầu bằng “nhắc tôi / đặt lịch” kèm giờ (hằng ngày, thứ 2–6,
                  mai, đến hết ngày dd/mm). Không diễn giải liều thuốc.
                </p>
                {commandError ? (
                  <Alert tone="warning" title="Chưa tạo được nháp từ câu này">
                    <p>{commandError}</p>
                    <div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setCommandError(null);
                          setMode('reminder_form');
                        }}
                      >
                        Mở biểu mẫu lịch nhắc
                      </Button>
                    </div>
                  </Alert>
                ) : null}
                <div className="assistant-draft-form__actions">
                  <Button type="submit" size="sm" disabled={fromText.isPending}>
                    {fromText.isPending ? 'Đang tạo nháp…' : 'Tạo nháp xem trước'}
                  </Button>
                  <Button
                    variant="subtle"
                    size="sm"
                    disabled={fromText.isPending}
                    onClick={() => {
                      setMode('closed');
                      setCommandError(null);
                    }}
                  >
                    Đóng
                  </Button>
                </div>
              </form>
            </div>
          ) : null}

          {mode === 'reminder_form' ? (
            <div className="assistant-composer">
              <div className="assistant-composer__head">
                <h3 className="assistant-composer__title">Soạn nháp lịch nhắc bằng biểu mẫu</h3>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => {
                    createStructured.reset();
                    setMode('reminder_text');
                  }}
                >
                  Nhập câu ngắn
                </Button>
              </div>
              <ReminderForm
                mode="create"
                subjectTimezone={subjectTimezone}
                pending={createStructured.isPending}
                submitLabel="Tạo nháp xem trước"
                serverErrors={
                  createStructured.isError
                    ? {
                        fields: {},
                        general: [getApiErrorMessage(createStructured.error)],
                      }
                    : null
                }
                onSubmit={(input) =>
                  createStructured.mutate({ capability: 'care_reminder.create', input })
                }
                onCancel={() => {
                  createStructured.reset();
                  setMode('closed');
                }}
              />
            </div>
          ) : null}

          {mode === 'task_form' ? (
            <div className="assistant-composer">
              <h3 className="assistant-composer__title">Soạn nháp việc bảo trì thiết bị</h3>
              {devicesQuery.isPending ? (
                <PageLoader label="Đang tải danh sách thiết bị…" />
              ) : devicesQuery.isError ? (
                <Alert tone="error" title="Không tải được thiết bị của hồ sơ">
                  {getApiErrorMessage(devicesQuery.error)}
                </Alert>
              ) : (
                <TaskDraftForm
                  devices={devicesQuery.data?.items ?? []}
                  pending={createStructured.isPending}
                  submitLabel="Tạo nháp xem trước"
                  serverError={
                    createStructured.isError ? getApiErrorMessage(createStructured.error) : null
                  }
                  onSubmit={(input) =>
                    createStructured.mutate({ capability: 'maintenance_task.create', input })
                  }
                  onCancel={() => {
                    createStructured.reset();
                    setMode('closed');
                  }}
                />
              )}
            </div>
          ) : null}

          {notice ? (
            <Alert tone={notice.tone} title={notice.title} announce="status">
              <p>{notice.message}</p>
              {notice.link ? (
                <p>
                  <Link className="today-note-link" to={notice.link.to}>
                    {notice.link.label}
                  </Link>
                </p>
              ) : null}
            </Alert>
          ) : null}

          {confirm.isError && !isConflictError(confirm.error) ? (
            <Alert tone="error" title="Chưa xác nhận được nháp">
              {getApiErrorMessage(confirm.error)}
            </Alert>
          ) : null}

          {cancel.isError && !isConflictError(cancel.error) ? (
            <Alert tone="error" title="Chưa hủy được nháp">
              {getApiErrorMessage(cancel.error)}
            </Alert>
          ) : null}

          {activeDrafts.length > 0 ? (
            <section
              className="assistant-drafts"
              aria-label="Nháp chờ xác nhận"
            >
              <h3 className="assistant-drafts__heading">
                Nháp đang chờ xác nhận ({activeDrafts.length})
              </h3>
              <ul className="assistant-drafts__list">
                {activeDrafts.map((draft) => {
                  const editing = editingDraftId === draft.id;
                  const confirming = confirm.isPending && confirm.variables === draft.id;
                  const cancelling = cancel.isPending && cancel.variables === draft.id;
                  const busy = confirming || cancelling || editDraft.isPending;
                  const capLabel =
                    draft.capability === 'care_reminder.create'
                      ? 'Lịch nhắc chăm sóc'
                      : 'Việc bảo trì thiết bị';
                  return (
                    <li key={draft.id} className="assistant-draft">
                      <div className="assistant-draft__head">
                        <div className="assistant-draft__badges">
                          <StatusPill tone="sand">Nháp chưa lưu</StatusPill>
                          <span className="assistant-draft__cap">{capLabel}</span>
                        </div>
                        <span className="assistant-draft__exp">
                          Hết hạn lúc {formatTime(draft.expiresAt)}
                        </span>
                      </div>

                      {editing ? (
                        draft.capability === 'care_reminder.create' ? (
                          <ReminderForm
                            key={draft.id}
                            mode="edit"
                            subjectTimezone={subjectTimezone}
                            initial={{ ...draft.preview, id: draft.id }}
                            pending={editDraft.isPending}
                            submitLabel="Lưu chỉnh sửa nháp"
                            serverErrors={
                              editDraft.isError && !isConflictError(editDraft.error)
                                ? { fields: {}, general: [getApiErrorMessage(editDraft.error)] }
                                : null
                            }
                            onSubmit={(input) => editDraft.mutate({ draftId: draft.id, input })}
                            onCancel={() => {
                              editDraft.reset();
                              setEditingDraftId(null);
                            }}
                          />
                        ) : (
                          <TaskDraftForm
                            devices={devicesQuery.data?.items ?? []}
                            initial={draft.preview}
                            pending={editDraft.isPending}
                            submitLabel="Lưu chỉnh sửa nháp"
                            serverError={
                              editDraft.isError && !isConflictError(editDraft.error)
                                ? getApiErrorMessage(editDraft.error)
                                : null
                            }
                            onSubmit={(input) => editDraft.mutate({ draftId: draft.id, input })}
                            onCancel={() => {
                              editDraft.reset();
                              setEditingDraftId(null);
                            }}
                          />
                        )
                      ) : (
                        <>
                          {renderDraftPreview(draft)}
                          <p className="assistant-draft__hint">
                            Chưa ghi dữ liệu nghiệp vụ — chỉ lưu khi bạn bấm Xác nhận lưu.
                          </p>
                          <div className="assistant-draft__actions">
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() => confirm.mutate(draft.id)}
                            >
                              {confirming ? 'Đang lưu…' : 'Xác nhận lưu'}
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busy}
                              onClick={() => {
                                editDraft.reset();
                                setEditingDraftId(draft.id);
                              }}
                            >
                              Sửa nháp
                            </Button>
                            <Button
                              variant="subtle"
                              size="sm"
                              disabled={busy}
                              onClick={() => cancel.mutate(draft.id)}
                            >
                              {cancelling ? 'Đang hủy…' : 'Hủy nháp'}
                            </Button>
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}

      <details
        className="assistant-caps"
        onToggle={(event) => setCapsOpen(event.currentTarget.open)}
      >
        <summary className="assistant-caps__summary">
          Trợ lý có thể và không thể làm gì
        </summary>
        <div className="assistant-caps__body">
          {capabilitiesQuery.isPending ? (
            <PageLoader label="Đang tải phạm vi trợ lý…" />
          ) : capabilitiesQuery.isError ? (
            <p className="today-ask__hint">
              {isApiError(capabilitiesQuery.error)
                ? getApiErrorMessage(capabilitiesQuery.error)
                : 'Không tải được danh sách phạm vi của trợ lý.'}
            </p>
          ) : capabilitiesQuery.data ? (
            <>
              <div>
                <p className="assistant-caps__label">Có thể hỗ trợ (luôn có Xem trước – Xác nhận)</p>
                <ul className="assistant-caps__list">
                  {capabilitiesQuery.data.can.map((item) => (
                    <li key={item.id}>
                      <strong>{item.label}:</strong> {item.description}
                      {!item.available && item.unavailableReason ? (
                        <span className="assistant-caps__reason"> ({item.unavailableReason})</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="assistant-caps__label">Không được phép tự thực hiện</p>
                <ul className="assistant-caps__list">
                  {capabilitiesQuery.data.cannot.map((item) => (
                    <li key={item.id}>
                      <strong>{item.label}:</strong> {item.reason}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          ) : null}
        </div>
      </details>
    </div>
  );
}
