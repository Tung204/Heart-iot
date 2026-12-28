import { useQueries } from '@tanstack/react-query';
import type { IncidentSummary } from '@heart-iot/contracts/incidents';
import type { SubjectSummary } from '@heart-iot/contracts/subjects';
import { Button, ButtonLink } from '../../components/Button';
import { isApiError } from '../../lib/api';
import { formatMoment } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import { fetchOpenAlerts } from '../dashboard/api';
import { ALERT_TYPE_LABELS, isAwaitingState } from './labels';

/** Chỉ hồ sơ đang xem có kết nối trực tiếp, nên hồ sơ khác phải hỏi lại định kỳ. */
const OTHER_ALERTS_POLL_MS = 30_000;
const OTHER_ALERTS_LIMIT = 20;

export interface OtherPeopleAlerts {
  /** Cảnh báo chưa ai nhận của những người không phải hồ sơ đang xem. */
  waiting: Array<{ subject: SubjectSummary; incident: IncidentSummary }>;
  /** Người chưa kiểm tra được cảnh báo: phải nói ra, không để im như "không có gì". */
  failed: Array<{ subject: SubjectSummary; retry: () => void }>;
}

/**
 * Cảnh báo của mọi người thân khác hồ sơ đang xem. Thiếu quyền nhận cảnh báo thì không gọi API.
 * Dùng chung query key với Hôm nay nên khi đổi hồ sơ không tải lại từ đầu.
 */
export function useOtherPeopleAlerts(
  subjects: readonly SubjectSummary[],
  activeId: string | null,
): OtherPeopleAlerts {
  const others = subjects.filter(
    (subject) =>
      subject.id !== activeId &&
      (subject.role === 'owner' || subject.permissions.canReceiveAlerts),
  );
  const results = useQueries({
    queries: others.map((subject) => ({
      queryKey: queryKeys.dashboardOpenAlerts(subject.id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        fetchOpenAlerts(subject.id, OTHER_ALERTS_LIMIT, signal),
      staleTime: 15_000,
      refetchInterval: OTHER_ALERTS_POLL_MS,
    })),
  });

  const waiting: OtherPeopleAlerts['waiting'] = [];
  const failed: OtherPeopleAlerts['failed'] = [];
  others.forEach((subject, index) => {
    const result = results[index]!;
    for (const incident of result.data?.items ?? []) {
      if (isAwaitingState(incident.state)) waiting.push({ subject, incident });
    }
    // 403/404: quyền vừa đổi, danh sách người thân sẽ tự cập nhật; không phải lỗi kết nối.
    const denied = isApiError(result.error) && [403, 404].includes(result.error.status);
    if (result.isError && !denied) failed.push({ subject, retry: () => void result.refetch() });
  });
  waiting.sort((a, b) => Date.parse(b.incident.detectedAt) - Date.parse(a.incident.detectedAt));
  return { waiting, failed };
}

/** Dải báo ở đầu mọi trang: người khác đang cần giúp dù bạn đang xem người này. */
export function OtherPeopleAlertsBanner({
  alerts,
  hiddenIncidentId,
}: {
  alerts: OtherPeopleAlerts;
  /** Đang mở đúng cảnh báo này thì không lặp lại. */
  hiddenIncidentId?: string;
}) {
  const waiting = alerts.waiting.filter(({ incident }) => incident.id !== hiddenIncidentId);
  return (
    <>
      {waiting.map(({ subject, incident }) => (
        <div key={incident.id} className="shell__banner shell__banner--danger" role="alert">
          <p className="shell__banner-text">
            <strong>{subject.displayName}</strong>
            <span>
              {ALERT_TYPE_LABELS[incident.type]} lúc{' '}
              {formatMoment(incident.detectedAt, subject.timezone)}. Chưa ai nhận.
            </span>
          </p>
          <div className="shell__banner-actions">
            <ButtonLink
              to={`/app/alerts/${incident.id}`}
              variant="secondary"
              aria-label={`Xem cảnh báo của ${subject.displayName}`}
            >
              Xem cảnh báo
            </ButtonLink>
          </div>
        </div>
      ))}
      {alerts.failed.map(({ subject, retry }) => (
        <div key={subject.id} className="shell__banner shell__banner--warning" role="status">
          <p className="shell__banner-text">
            Chưa kiểm tra được cảnh báo của <strong>{subject.displayName}</strong>.
          </p>
          <div className="shell__banner-actions">
            <Button variant="secondary" size="sm" onClick={retry}>
              Thử lại
            </Button>
          </div>
        </div>
      ))}
    </>
  );
}
