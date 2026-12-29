import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { normalizeCarePermissions } from '@heart-iot/contracts';
import {
  createPermissionRequestSchema,
  describePermissionAsk,
  missingFromAsk,
  type PermissionAsk,
} from '@heart-iot/contracts/care';
import type { SubjectSummary } from '@heart-iot/contracts/subjects';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { ErrorState } from '../../components/ErrorState';
import { PageLoader } from '../../components/PageLoader';
import { getApiErrorMessage } from '../../lib/api';
import { formatDate, formatDateTime } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import {
  createPermissionRequest,
  fetchPermissionRequests,
  withdrawPermissionRequest,
} from './api';

type FlagKey = Exclude<keyof PermissionAsk, 'historyDays'>;

const FLAGS: ReadonlyArray<{ key: FlagKey; label: string; needs?: FlagKey }> = [
  { key: 'canViewMeasurements', label: 'Xem số đo' },
  { key: 'canViewAi', label: 'Hỏi trợ lý', needs: 'canViewMeasurements' },
  { key: 'canReceiveAlerts', label: 'Nhận cảnh báo ngã và SOS' },
  { key: 'canAcknowledge', label: 'Nhận hỗ trợ', needs: 'canReceiveAlerts' },
  { key: 'canResolve', label: 'Đóng cảnh báo', needs: 'canReceiveAlerts' },
];

const MAX_HISTORY_DAYS = 3650;

/** Chọn sẵn thay vì gõ số: người xin nghĩ theo tháng, năm. */
const HISTORY_CHOICES = [
  { days: 30, label: '30 ngày' },
  { days: 90, label: '3 tháng' },
  { days: 365, label: '1 năm' },
  { days: MAX_HISTORY_DAYS, label: 'Tất cả' },
];

/** Trang Chia sẻ dưới góc nhìn người thân: quyền đang có và xin thêm. */
export function MyAccess({ subject }: { subject: SubjectSummary }) {
  const queryClient = useQueryClient();
  const current = normalizeCarePermissions(subject.permissions);
  const requests = useQuery({
    queryKey: queryKeys.permissionRequests(subject.id),
    queryFn: ({ signal }) => fetchPermissionRequests(subject.id, signal),
    staleTime: 15_000,
  });
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.permissionRequests(subject.id) });
  const withdraw = useMutation({
    mutationFn: (requestId: string) => withdrawPermissionRequest(subject.id, requestId),
    onSettled: refresh,
  });

  const latest = requests.data?.items[0];
  const missingFlags = FLAGS.filter(({ key }) => !current[key]);

  const complete = missingFlags.length === 0 && current.historyDays >= MAX_HISTORY_DAYS;

  return (
    <div className={`columns columns--fill${complete ? ' columns--one' : ' my-access'}`}>
      <section aria-labelledby="my-access-heading" className="people-surface share-block">
        <h2 id="my-access-heading" className="page-section__title">
          Với {subject.displayName}, bạn được
        </h2>
        <ul className="access-list">
          {FLAGS.map(({ key, label }) => (
            <li key={key} className={current[key] ? undefined : 'is-missing'}>
              <span>{label}</span>
              <span className="access-list__state">
                {!current[key]
                  ? 'Chưa có'
                  : key === 'canViewMeasurements'
                    ? historyText(current.historyDays)
                    : 'Có'}
              </span>
            </li>
          ))}
        </ul>
        {current.canViewMeasurements && subject.sharedFrom ? (
          <p className="people-meta">
            Số đo xem được từ {formatDate(subject.sharedFrom)}, lúc bạn được mời.
          </p>
        ) : null}
      </section>

      {complete ? null : (
      <section aria-labelledby="ask-heading" className="people-surface share-block">
        <h2 id="ask-heading" className="page-section__title">
          Xin thêm quyền
        </h2>
      {requests.isPending ? (
        <PageLoader label="Đang tải yêu cầu…" />
      ) : requests.isError ? (
        <ErrorState
          headingLevel={3}
          title="Không tải được yêu cầu của bạn"
          message={getApiErrorMessage(requests.error)}
          onRetry={() => void requests.refetch()}
        />
      ) : latest?.status === 'pending' ? (
        <Alert tone="info" title="Đang chờ người quản lý trả lời">
          <p>
            Bạn xin: {describePermissionAsk(latest.ask).join(', ')}. Gửi lúc{' '}
            {formatDateTime(latest.createdAt)}.
          </p>
          <div className="people-actions">
            <Button
              variant="secondary"
              size="sm"
              disabled={withdraw.isPending}
              onClick={() => withdraw.mutate(latest.id)}
            >
              {withdraw.isPending ? 'Đang rút…' : 'Rút lại yêu cầu'}
            </Button>
          </div>
        </Alert>
      ) : (
        <>
          {latest?.status === 'declined' && latest.decidedAt ? (
            <Alert tone="info" title="Người quản lý chưa đồng ý yêu cầu gần nhất">
              Trả lời lúc {formatDateTime(latest.decidedAt)}. Hãy trao đổi trực tiếp trước khi xin
              lại.
            </Alert>
          ) : null}
          <AskForm subject={subject} flags={missingFlags} onSent={refresh} />
        </>
      )}
      {withdraw.isError ? (
        <Alert tone="error" title="Chưa rút được yêu cầu">
          {getApiErrorMessage(withdraw.error)}
        </Alert>
      ) : null}
      </section>
      )}
    </div>
  );
}

function historyText(days: number): string {
  return days >= MAX_HISTORY_DAYS ? 'Tất cả' : `${days} ngày gần nhất`;
}

function AskForm({
  subject,
  flags,
  onSent,
}: {
  subject: SubjectSummary;
  flags: typeof FLAGS;
  onSent: () => Promise<void>;
}) {
  const current = normalizeCarePermissions(subject.permissions);
  const [wanted, setWanted] = useState<Partial<Record<FlagKey, boolean>>>({});
  const [historyDays, setHistoryDays] = useState(current.historyDays);
  const [note, setNote] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const seesMeasurements = current.canViewMeasurements || Boolean(wanted.canViewMeasurements);

  const choices = HISTORY_CHOICES.filter(({ days }) => days > current.historyDays);

  const send = useMutation({
    mutationFn: (ask: PermissionAsk) =>
      createPermissionRequest(subject.id, { ask, note: note.trim() || undefined }),
    onSettled: onSent,
  });

  const toggle = (key: FlagKey, checked: boolean) => {
    setFieldError(undefined);
    setWanted((previous) => {
      const next = { ...previous, [key]: checked };
      for (const flag of FLAGS) {
        // Quyền phụ thuộc đi cùng quyền gốc, để người xin thấy đúng thứ sẽ được gửi.
        if (checked && flag.key === key && flag.needs && !current[flag.needs]) {
          next[flag.needs] = true;
        }
        if (!checked && flag.needs === key) next[flag.key] = false;
      }
      return next;
    });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const selected = FLAGS.filter(({ key }) => wanted[key]).map(({ key }) => [key, true]);
    const ask = missingFromAsk(current, {
      ...(Object.fromEntries(selected) as PermissionAsk),
      ...(seesMeasurements && historyDays !== current.historyDays ? { historyDays } : {}),
    });
    if (Object.keys(ask).length === 0) {
      setFieldError(
        choices.length > 0
          ? 'Chọn ít nhất một quyền, hoặc xem lại số đo lâu hơn.'
          : 'Chọn ít nhất một quyền.',
      );
      return;
    }
    if (!createPermissionRequestSchema.safeParse({ ask, note }).success) {
      setFieldError('Lời nhắn dài quá, tối đa 200 ký tự.');
      return;
    }
    setFieldError(undefined);
    send.mutate(ask);
  };

  return (
    <form className="people-form" onSubmit={handleSubmit} noValidate>
      <fieldset className="share-ask">
        <legend className="visually-hidden">Bạn muốn</legend>
        {flags.map(({ key, label }) => (
          <label key={key} className="share-check">
            <input
              type="checkbox"
              checked={Boolean(wanted[key])}
              onChange={(event) => toggle(key, event.target.checked)}
            />
            {label}
          </label>
        ))}
        {seesMeasurements && choices.length > 0 ? (
          <div className="field">
            <label className="field__label" htmlFor="ask-history-days">
              Xem lại số đo
            </label>
            <select
              id="ask-history-days"
              className="field__input"
              value={historyDays}
              onChange={(event) => {
                setFieldError(undefined);
                setHistoryDays(Number(event.target.value));
              }}
            >
              <option value={current.historyDays}>
                {historyText(current.historyDays)}
                {current.canViewMeasurements ? ' (đang có)' : ''}
              </option>
              {choices.map(({ days, label }) => (
                <option key={days} value={days}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </fieldset>
      <div className="field">
        <label className="field__label" htmlFor="ask-note">
          Lời nhắn (không bắt buộc)
        </label>
        <textarea
          id="ask-note"
          className="field__input"
          rows={2}
          maxLength={200}
          placeholder="Vì sao bạn cần quyền này"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      {fieldError ? (
        <p className="field__error" role="alert">
          {fieldError}
        </p>
      ) : null}
      {send.isError ? (
        <Alert tone="error" title="Chưa gửi được yêu cầu">
          {getApiErrorMessage(send.error)}
        </Alert>
      ) : null}
      <div className="people-form__actions">
        <Button type="submit" disabled={send.isPending}>
          {send.isPending ? 'Đang gửi…' : 'Gửi yêu cầu'}
        </Button>
        <p className="people-meta">Người quản lý đồng ý thì mới có hiệu lực.</p>
      </div>
    </form>
  );
}
