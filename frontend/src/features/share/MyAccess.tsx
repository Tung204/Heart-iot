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
import { formatDateTime } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import {
  createPermissionRequest,
  fetchPermissionRequests,
  withdrawPermissionRequest,
} from './api';
import { describePermissions } from './permissions';

type FlagKey = Exclude<keyof PermissionAsk, 'historyDays'>;

const FLAGS: ReadonlyArray<{ key: FlagKey; label: string; needs?: FlagKey }> = [
  { key: 'canViewMeasurements', label: 'Xem số đo' },
  { key: 'canViewAi', label: 'Hỏi trợ lý', needs: 'canViewMeasurements' },
  { key: 'canReceiveAlerts', label: 'Nhận cảnh báo ngã và SOS' },
  { key: 'canAcknowledge', label: 'Nhận hỗ trợ', needs: 'canReceiveAlerts' },
  { key: 'canResolve', label: 'Đóng cảnh báo', needs: 'canReceiveAlerts' },
];

const MAX_HISTORY_DAYS = 3650;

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

  return (
    <section aria-labelledby="my-access-heading" className="share-block">
      <h2 id="my-access-heading" className="page-section__title">
        Quyền của bạn
      </h2>
      <p>Hiện tại bạn: {describePermissions(current)}.</p>
      <p className="people-meta">
        Chỉ người quản lý đổi được quyền. Bạn có thể xin thêm; chưa có gì thay đổi cho tới khi họ đồng
        ý.
      </p>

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
          {missingFlags.length === 0 && current.historyDays >= MAX_HISTORY_DAYS ? (
            <p>Bạn đã có mọi quyền mà người thân có thể được cấp.</p>
          ) : (
            <AskForm subject={subject} flags={missingFlags} onSent={refresh} />
          )}
        </>
      )}
      {withdraw.isError ? (
        <Alert tone="error" title="Chưa rút được yêu cầu">
          {getApiErrorMessage(withdraw.error)}
        </Alert>
      ) : null}
    </section>
  );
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
      setFieldError('Chọn ít nhất một quyền, hoặc nhập số ngày lớn hơn hiện tại.');
      return;
    }
    if (!createPermissionRequestSchema.safeParse({ ask, note }).success) {
      setFieldError(`Số ngày phải là số nguyên từ 1 đến ${MAX_HISTORY_DAYS}.`);
      return;
    }
    setFieldError(undefined);
    send.mutate(ask);
  };

  return (
    <form className="people-surface people-form" onSubmit={handleSubmit} noValidate>
      <h3 className="people-surface__title">Xin thêm quyền</h3>
      <fieldset className="share-ask">
        <legend className="field__label">Bạn muốn</legend>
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
        {seesMeasurements ? (
          <div className="field">
            <label className="field__label" htmlFor="ask-history-days">
              Số ngày lịch sử muốn xem
            </label>
            <input
              id="ask-history-days"
              className="field__input"
              type="number"
              min={1}
              max={MAX_HISTORY_DAYS}
              value={historyDays}
              aria-describedby="ask-history-days-hint"
              onChange={(event) => {
                setFieldError(undefined);
                setHistoryDays(Number(event.target.value));
              }}
            />
            <p id="ask-history-days-hint" className="field__hint">
              {current.canViewMeasurements ? `Hiện tại ${current.historyDays} ngày. ` : ''}
              {subject.sharedFrom
                ? `Dữ liệu trước ${formatDateTime(subject.sharedFrom)} không xem được dù tăng số ngày.`
                : null}
            </p>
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
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <p className="field__hint">Ví dụ: vì sao bạn cần quyền này. Tối đa 200 ký tự.</p>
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
      </div>
    </form>
  );
}
