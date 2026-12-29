import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AssistantDraft } from '@heart-iot/contracts/assistant';
import type { CreateReminderInput } from '@heart-iot/contracts/reminders';
import { Alert } from '../../components/Alert';
import { Button, ButtonLink } from '../../components/Button';
import { StatusPill } from '../../components/StatusPill';
import { getApiErrorMessage, isApiError } from '../../lib/api';
import { formatDayKey, timeZoneLabel } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import { formatMinutes } from '../care/timing';
import { ReminderForm } from '../care/ReminderForm';
import { formatWeekdays, REMINDER_KIND_LABELS } from '../care/labels';
import {
  cancelAssistantDraft, confirmAssistantDraft, fetchAssistantDraft, updateReminderDraft,
} from './api';

export type ReminderDraft = Extract<AssistantDraft, { capability: 'care_reminder.create' }>;
type Operation = { kind: 'confirm' | 'cancel' | 'refresh' } | { kind: 'edit'; input: CreateReminderInput };

/** Nháp là dữ liệu server. Form chỉ sửa nháp, không gọi API tạo lịch trực tiếp. */
export function ReminderDraftCard({ initial, timezone, available }: {
  initial: ReminderDraft;
  timezone: string;
  available: boolean;
}) {
  const [draft, setDraft] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const mounted = useRef(false);
  const lock = useRef(false);
  const previewRef = useRef<HTMLHeadingElement>(null);
  const client = useQueryClient();

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const updateClock = () => setNow(Date.now());
    const timer = window.setTimeout(updateClock, Math.max(0, Date.parse(draft.expiresAt) - Date.now()));
    document.addEventListener('visibilitychange', updateClock);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, [draft.expiresAt]);

  const action = useMutation({
    mutationFn: (operation: Operation) => {
      switch (operation.kind) {
        case 'confirm': return confirmAssistantDraft(draft.id, draft.previewDigest);
        case 'cancel': return cancelAssistantDraft(draft.id);
        case 'refresh': return fetchAssistantDraft(draft.id);
        case 'edit': return updateReminderDraft(draft.id, operation.input);
      }
    },
    onSuccess: (next) => {
      if (next.subjectId !== initial.subjectId || next.capability !== 'care_reminder.create') return;
      if (next.status === 'confirmed') {
        void client.invalidateQueries({ queryKey: queryKeys.reminders(initial.subjectId) });
        void client.invalidateQueries({ queryKey: queryKeys.careAdherenceAll(initial.subjectId) });
        void client.invalidateQueries({ queryKey: ['subjects', initial.subjectId, 'visit-report'] });
      }
      if (!mounted.current) return;
      setDraft(next);
      setEditing(false);
      setNeedsRefresh(false);
      setNow(Date.now());
      // Focus trở lại phần đã xem sau khi lưu form; không cuộn cả trang.
      previewRef.current?.focus({ preventScroll: true });
    },
    onError: (error, operation) => {
      if (!mounted.current) return;
      // 409 có thể là nháp bị sửa/hủy ở nơi khác. PATCH mất phản hồi cũng cần
      // đọc lại trước khi xác nhận để không lưu nội dung người dùng chưa thấy.
      if ((isApiError(error) && error.status === 409) || operation.kind === 'edit') {
        setNeedsRefresh(true);
      }
    },
    onSettled: () => { lock.current = false; },
  });

  const denied = isApiError(action.error) && (action.error.status === 403 || action.error.status === 404);
  const expired = draft.status === 'expired' || (draft.status === 'draft' && now >= Date.parse(draft.expiresAt));
  const editable = available && !denied && !expired && draft.status === 'draft';
  const run = (operation: Operation) => {
    if (lock.current || !available || denied) return;
    if (operation.kind !== 'refresh' && (!editable || Date.now() >= Date.parse(draft.expiresAt))) {
      setNow(Date.now());
      return;
    }
    if (needsRefresh && operation.kind !== 'refresh') return;
    lock.current = true;
    action.mutate(operation);
  };

  if (denied) return <Alert tone="warning" title="Không còn truy cập được nháp">Quyền truy cập hoặc trạng thái hồ sơ đã thay đổi.</Alert>;
  const status = draft.status === 'confirmed' ? 'Đã lưu lịch' : draft.status === 'cancelled' ? 'Đã hủy nháp' : expired ? 'Nháp đã hết hạn' : 'Chờ xác nhận';
  const expiresLabel = new Intl.DateTimeFormat('vi-VN', {
    timeZone: timezone, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit',
  }).format(new Date(draft.expiresAt));

  return (
    <section className="reminder-draft" aria-label={`Lịch nhắc: ${draft.preview.title}`}>
      <div className="reminder-draft__head">
        <span className="reminder-draft__kind">Lịch nhắc · {REMINDER_KIND_LABELS[draft.preview.kind]}</span>
        <StatusPill tone={draft.status === 'confirmed' ? 'teal' : 'sand'}>{status}</StatusPill>
      </div>
      <h3 ref={previewRef} tabIndex={-1} className="reminder-draft__title">{draft.preview.title}</h3>
      <p className="reminder-draft__times">{draft.preview.times.join(' · ')}</p>
      <p className="reminder-draft__weekdays">{formatWeekdays(draft.preview.weekdays)}</p>
      <dl className="reminder-draft__details">
        <div><dt>Bắt đầu</dt><dd>{formatDayKey(draft.preview.startsOn)}</dd></div>
        <div><dt>Kết thúc</dt><dd>{draft.preview.endsOn ? formatDayKey(draft.preview.endsOn) : 'Không đặt ngày kết thúc'}</dd></div>
        <div><dt>Giờ theo</dt><dd>{timeZoneLabel(timezone)}</dd></div>
        {draft.preview.overdueAfterMinutes ? <div><dt>Báo quá giờ</dt><dd>Sau {formatMinutes(draft.preview.overdueAfterMinutes)}</dd></div> : null}
        <div><dt>Sau khi lưu</dt><dd>{draft.preview.active ? 'Bật lịch nhắc' : 'Tạm tắt lịch nhắc'}</dd></div>
      </dl>
      {draft.preview.note ? <p className="reminder-draft__note">{draft.preview.note}</p> : null}
      {draft.status === 'draft' && !expired ? <p className="field__hint">Chưa lưu lịch. Xác nhận trước {expiresLabel}.</p> : null}
      {expired ? <p role="status">Nháp đã hết hạn. Gửi lại yêu cầu để xem lịch mới.</p> : null}
      {draft.status === 'cancelled' ? <p role="status">Nháp đã hủy; không tạo lịch nhắc.</p> : null}
      {draft.status === 'confirmed' ? <div className="reminder-draft__actions"><p role="status">Đã lưu lịch nhắc.</p><ButtonLink to="/app/care" variant="secondary" size="sm">Xem lịch nhắc</ButtonLink></div> : null}
      {action.isError ? <Alert tone="error" title="Chưa hoàn tất thao tác">{getApiErrorMessage(action.error)}</Alert> : null}
      {needsRefresh && available ? <div className="reminder-draft__actions"><p>Đọc lại nháp để kiểm tra nội dung và trạng thái trước khi tiếp tục.</p><Button variant="secondary" disabled={action.isPending} onClick={() => run({ kind: 'refresh' })}>Tải lại nháp</Button></div> : null}
      {editing && editable && !needsRefresh ? (
        <ReminderForm
          mode="edit"
          initial={{ ...draft.preview, id: draft.id }}
          subjectTimezone={timezone}
          pending={action.isPending}
          submitLabel="Cập nhật bản nháp"
          onSubmit={(input) => run({ kind: 'edit', input })}
          onCancel={() => { setEditing(false); previewRef.current?.focus(); }}
        />
      ) : editable && !needsRefresh ? (
        <div className="reminder-draft__actions">
          <Button disabled={action.isPending} onClick={() => run({ kind: 'confirm' })}>{action.isPending && action.variables?.kind === 'confirm' ? 'Đang lưu…' : 'Xác nhận lưu lịch'}</Button>
          <Button variant="secondary" disabled={action.isPending} onClick={() => { action.reset(); setEditing(true); }}>Sửa lịch</Button>
          <Button variant="subtle" disabled={action.isPending} onClick={() => run({ kind: 'cancel' })}>{action.isPending && action.variables?.kind === 'cancel' ? 'Đang hủy…' : 'Hủy nháp'}</Button>
        </div>
      ) : null}
    </section>
  );
}
