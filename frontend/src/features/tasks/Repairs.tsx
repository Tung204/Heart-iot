import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { MaintenanceTaskSummary } from '@heart-iot/contracts/tasks';
import type { SubjectSummary } from '@heart-iot/contracts/subjects';
import type { DeviceStatus } from '@heart-iot/contracts/telemetry';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { TextField } from '../../components/Field';
import { StatusPill } from '../../components/StatusPill';
import { formatDate, formatRelativeTime } from '../../lib/format';
import { getApiErrorMessage, isConflictError } from '../../lib/api';
import { zodFieldErrorMap } from '../../lib/validation';
import { useReturnFocus } from '../../lib/useReturnFocus';
import { closeMaintenanceTask, closeTaskSchema, fetchMaintenanceTasks, tasksQueryKeys } from './api';
import { ReportProblem } from './ReportProblem';
import './tasks.css';

const PAGE_SIZE = 20;

function useTasks(status: 'open' | 'closed', subjectId: string | null, enabled = true) {
  return useInfiniteQuery({
    queryKey: tasksQueryKeys.list(status, subjectId),
    queryFn: ({ signal, pageParam }) =>
      fetchMaintenanceTasks(
        { status, subjectId: subjectId ?? undefined, cursor: pageParam, limit: PAGE_SIZE },
        signal,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled,
    staleTime: 15_000,
  });
}

/**
 * Việc cần sửa của vòng đeo, nằm ngay dưới vòng đeo:
 * - Chủ hồ sơ báo hỏng và đánh dấu đã sửa; người thân chỉ xem.
 * - `subject = null`: vòng đeo chưa gắn với ai, chỉ quản trị thấy; trống thì ẩn cả mục.
 */
export function Repairs({
  subject,
  devices = [],
}: {
  subject: SubjectSummary | null;
  devices?: DeviceStatus[];
}) {
  const subjectId = subject?.id ?? null;
  const canManage = subject === null || subject.role === 'owner';
  const canReport = subject?.role === 'owner' && devices.length > 0;
  const headingId = useId();
  const reportRef = useRef<HTMLButtonElement | null>(null);
  const returnFocus = useReturnFocus(reportRef);
  const [reporting, setReporting] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const open = useTasks('open', subjectId);
  const done = useTasks('closed', subjectId, showDone);
  const pick = (query: typeof open) =>
    (query.data?.pages ?? [])
      .flatMap((page) => page.items)
      .filter((task) => subject !== null || task.subjectId === null);
  const items = pick(open);
  const doneItems = pick(done);

  if (subject === null && items.length === 0) return null;

  const closeReport = () => {
    setReporting(false);
    returnFocus();
  };

  return (
    <section className="panel repairs" aria-labelledby={headingId}>
      <div className="devices-block__head">
        <h2 id={headingId} className="panel__title">
          {subject === null ? 'Vòng đeo chưa gắn cần sửa' : 'Cần sửa'}
        </h2>
        {canReport && !reporting ? (
          <Button
            ref={reportRef}
            variant="secondary"
            size="sm"
            onClick={() => {
              setNotice(null);
              setReporting(true);
            }}
          >
            Báo hỏng
          </Button>
        ) : null}
      </div>

      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {reporting && subject ? (
        <ReportProblem
          subjectId={subject.id}
          devices={devices}
          onCancel={closeReport}
          onSent={(title) => {
            setNotice(`Đã ghi: ${title}.`);
            closeReport();
          }}
        />
      ) : null}

      {open.isError && items.length === 0 ? (
        <Alert tone="error" title="Không tải được danh sách cần sửa">
          {getApiErrorMessage(open.error)}
          <div>
            <Button variant="secondary" size="sm" onClick={() => void open.refetch()}>
              Thử lại
            </Button>
          </div>
        </Alert>
      ) : items.length > 0 ? (
        <ul className="people-list" aria-label="Việc cần sửa">
          {items.map((task) => (
            <TaskRow key={task.id} task={task} canClose={canManage} onClosed={setNotice} />
          ))}
        </ul>
      ) : open.isSuccess && !reporting ? (
        <p className="people-meta">Không có gì cần sửa.</p>
      ) : null}
      {open.hasNextPage ? (
        <Button
          variant="secondary"
          disabled={open.isFetchingNextPage}
          onClick={() => void open.fetchNextPage()}
        >
          {open.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm việc cần sửa'}
        </Button>
      ) : null}

      <details className="repairs__done" onToggle={(event) => setShowDone(event.currentTarget.open)}>
        <summary>Đã sửa trước đây</summary>
        {done.isError ? (
          <p role="alert">{getApiErrorMessage(done.error)}</p>
        ) : doneItems.length > 0 ? (
          <ul className="people-list" aria-label="Đã sửa">
            {doneItems.map((task) => (
              <TaskRow key={task.id} task={task} canClose={false} onClosed={setNotice} />
            ))}
          </ul>
        ) : (
          <p className="people-meta">{done.isSuccess ? 'Chưa sửa lần nào.' : 'Đang tải…'}</p>
        )}
        {done.hasNextPage ? (
          <Button
            variant="secondary"
            disabled={done.isFetchingNextPage}
            onClick={() => void done.fetchNextPage()}
          >
            {done.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm việc đã sửa'}
          </Button>
        ) : null}
      </details>
    </section>
  );
}

/** Một việc: tên, ghi chú, và nút “Đã sửa xong” mở ô ghi đã làm gì ngay trong dòng. */
function TaskRow({
  task,
  canClose,
  onClosed,
}: {
  task: MaintenanceTaskSummary;
  canClose: boolean;
  onClosed: (notice: string) => void;
}) {
  const queryClient = useQueryClient();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const inputId = useId();
  /** Chỉ kéo con trỏ về nút khi người dùng vừa hủy, không phải lúc mới mở trang. */
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (!closing && restoreFocus.current) {
      restoreFocus.current = false;
      triggerRef.current?.focus();
    }
  }, [closing]);

  const close = useMutation({
    mutationFn: () => closeMaintenanceTask(task.id, { reason }),
    onSuccess: () => {
      onClosed(`Đã xong: ${task.title}.`);
      void queryClient.invalidateQueries({ queryKey: tasksQueryKeys.all });
    },
  });
  const conflict = close.isError && isConflictError(close.error);

  const cancel = () => {
    restoreFocus.current = true;
    setClosing(false);
    setReason('');
    setError(undefined);
    close.reset();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (close.isPending) return;
    const parsed = closeTaskSchema.safeParse({ reason });
    if (!parsed.success) {
      const { fields } = zodFieldErrorMap(parsed.error, { reason }, {
        reason: (issue, value) => {
          if (String(value ?? '').trim() === '') return 'Vui lòng ghi đã làm gì.';
          if (issue.code === 'too_small') return 'Ghi ít nhất 3 ký tự.';
          return 'Ghi ngắn hơn (tối đa 500 ký tự).';
        },
      });
      setError(fields.reason);
      return;
    }
    setError(undefined);
    close.mutate();
  };

  const urgent = task.priority >= 70 && task.closedAt === null;
  return (
    <li className="people-row">
      <div className="people-row__identity">
        <p className="people-row__name">
          <span>{task.title}</span>
          {urgent ? <StatusPill tone="brick">Gấp</StatusPill> : null}
        </p>
        <p className="people-meta">
          {task.closedAt
            ? `Xong ${formatDate(task.closedAt)}${task.closeReason ? ` · ${task.closeReason}` : ''}`
            : `Báo ${formatRelativeTime(task.createdAt) ?? formatDate(task.createdAt)}${
                task.dueAt ? ` · cần xong trước ${formatDate(task.dueAt)}` : ''
              }`}
        </p>
        {task.notes ? <p className="people-meta">{task.notes}</p> : null}
      </div>
      {canClose && !closing ? (
        <div className="people-row__actions">
          <Button ref={triggerRef} variant="secondary" size="sm" onClick={() => setClosing(true)}>
            Đã sửa xong
          </Button>
        </div>
      ) : null}
      {closing ? (
        <form
          className="people-confirm"
          aria-label={`Đã sửa xong ${task.title}`}
          onSubmit={submit}
          onKeyDown={(event: KeyboardEvent) => {
            if (event.key !== 'Escape' || close.isPending) return;
            event.stopPropagation();
            cancel();
          }}
          noValidate
        >
          <TextField
            id={inputId}
            label="Đã làm gì?"
            hint="Ví dụ: đã sạc đầy, đã thay dây."
            autoFocus
            required
            value={reason}
            error={error}
            onChange={(event) => setReason(event.target.value)}
          />
          {close.isError ? (
            <Alert tone={conflict ? 'warning' : 'error'} title={conflict ? 'Việc này đã đổi' : 'Chưa lưu được'}>
              {getApiErrorMessage(close.error)}
              {conflict ? (
                <div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void queryClient.invalidateQueries({ queryKey: tasksQueryKeys.all })}
                  >
                    Tải lại
                  </Button>
                </div>
              ) : null}
            </Alert>
          ) : null}
          <div className="people-confirm__actions">
            <Button type="submit" size="sm" disabled={close.isPending}>
              {close.isPending ? 'Đang lưu…' : 'Xong'}
            </Button>
            <Button variant="subtle" size="sm" disabled={close.isPending} onClick={cancel}>
              Hủy
            </Button>
          </div>
        </form>
      ) : null}
    </li>
  );
}
