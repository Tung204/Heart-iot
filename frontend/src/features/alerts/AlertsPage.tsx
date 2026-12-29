import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import type { IncidentSummary } from '@heart-iot/contracts/incidents';
import { Alert } from '../../components/Alert';
import { Button, ButtonLink } from '../../components/Button';
import { careGuide } from '@heart-iot/contracts/care-guides';
import { EmptyState } from '../../components/EmptyState';
import { GuideCard } from '../../components/GuideCard';
import { ErrorState } from '../../components/ErrorState';
import { PageHeader } from '../../components/PageHeader';
import { PageLoader } from '../../components/PageLoader';
import { StatusPill } from '../../components/StatusPill';
import { formatDateTime } from '../../lib/format';
import { getApiErrorMessage, isConflictError } from '../../lib/api';
import { queryKeys } from '../../lib/query';
import { useActiveSubject } from '../subjects/selection';
import { useSubjects } from '../subjects/useSubjects';
import { AlertPolicyCard } from '../alert-policy/AlertPolicyCard';
import { EmergencyContactCard } from '../contacts/EmergencyContactCard';
import { toTelHref } from '../contacts/phone';
import { primaryContactOf, useEmergencyContacts } from '../contacts/useEmergencyContacts';
import { useUnreadNotifications } from '../notifications/useUnreadNotifications';
import { NotificationsPage } from '../notifications/NotificationsPage';
import { isPushSupported } from '../push/push';
import { usePush } from '../push/usePush';
import { RequestAccessLink } from '../share/RequestAccessLink';
import { acknowledgeAlert, fetchAlerts } from './api';
import {
  ALERT_STATE_LABELS,
  ALERT_TYPE_LABELS,
  alertGuidance,
  alertStateTone,
  isActionableState,
  isAwaitingState,
  isHighSeverity,
} from './labels';
import '../../styles/alerts.css';

const PAGE_SIZE = 25;

type StateFilter = 'open' | 'closed';

/** Dấu "cần chú ý" — SVG nội bộ, không dùng emoji thay trạng thái. */
function AttentionIcon() {
  return (
    <svg
      className="alerts-row__flag"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 3.5 3.5 19h17z" />
      <path d="M12 9v4.5M12 16.5v.1" />
    </svg>
  );
}

/**
 * `/app/alerts` — cảnh báo của đúng hồ sơ đang theo dõi, và hộp thông báo
 * toàn tài khoản ở `?view=notifications` (cùng trang, cùng URL). Ba tab cùng một hàng:
 * Cần xử lý, Đã xong (`?view=closed`), Thông báo.
 *
 * Hành vi nghiệp vụ giữ nguyên:
 * - Đọc theo subject đang chọn; thiếu quyền nhận cảnh báo thì giải thích và
 *   không gọi API biết chắc bị cấm.
 * - Xác nhận nhanh cần **cả** `canReceiveAlerts` và `canAcknowledge`; POST mang
 *   `expectedVersion` của bản ghi. 409 → tải lại danh sách, không tự đoán.
 * - Lỗi tải lại/SSE hỏng giữ danh sách đã có kèm mốc cập nhật, không xoá cảnh
 *   báo cũ thành "không có cảnh báo".
 * - Thông báo đã nhận không xác nhận/đóng cảnh báo; mỗi hàng mở đúng incident.
 */
export function AlertsPage() {
  const subjects = useSubjects();
  const activeSubject = useActiveSubject(subjects.data);
  const [searchParams] = useSearchParams();
  const view = searchParams.get('view');
  const inbox = view === 'notifications';
  const stateFilter: StateFilter = view === 'closed' ? 'closed' : 'open';
  const push = usePush();
  const canSetUpPush =
    !isPushSupported() || ['on', 'off', 'blocked'].includes(push.state.data?.kind ?? '');

  const queryClient = useQueryClient();
  const [conflictAlertId, setConflictAlertId] = useState<string | null>(null);
  const [ackFailure, setAckFailure] = useState<{ alertId: string; message: string } | null>(
    null,
  );
  // Không xác nhận một chạm từ danh sách — mở bước hỏi lại trước khi gọi API.
  const [confirmingAlertId, setConfirmingAlertId] = useState<string | null>(null);

  const { unreadCount } = useUnreadNotifications();
  const viewerPermissions = activeSubject?.permissions ?? null;
  // Quyền nhận cảnh báo: chủ hồ sơ luôn nhận; người thân cần cờ canReceiveAlerts.
  const canReceiveAlerts = Boolean(
    activeSubject && (activeSubject.role === 'owner' || viewerPermissions?.canReceiveAlerts),
  );
  const canAcknowledge = canReceiveAlerts && Boolean(viewerPermissions?.canAcknowledge);

  const alerts = useInfiniteQuery({
    queryKey: queryKeys.subjectAlerts(activeSubject?.id ?? 'none', stateFilter),
    queryFn: ({ signal, pageParam }) =>
      activeSubject
        ? fetchAlerts(
            activeSubject.id,
            { state: stateFilter, cursor: pageParam, limit: PAGE_SIZE },
            signal,
          )
        : null,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
    enabled: Boolean(activeSubject) && canReceiveAlerts && !inbox,
    staleTime: 15_000,
  });

  const contacts = useEmergencyContacts(activeSubject?.id ?? '', {
    enabled: canReceiveAlerts && !inbox,
  });
  const callFirst = primaryContactOf(contacts.data?.items);

  const acknowledge = useMutation({
    mutationFn: ({ alertId, version }: { alertId: string; version: number }) =>
      acknowledgeAlert(alertId, { expectedVersion: version }),
    onSuccess: () => {
      setConflictAlertId(null);
      setAckFailure(null);
      if (activeSubject) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.subjectAlerts(activeSubject.id, stateFilter),
        });
      }
    },
    onError: (error, variables) => {
      if (isConflictError(error)) {
        setAckFailure(null);
        setConflictAlertId(variables.alertId);
        // Tải lại ngay để phân biệt "đã có người xác nhận" với "dữ liệu cũ".
        void alerts.refetch();
        return;
      }
      // Lỗi mạng/5xx không được im lặng: hiện thông báo + giữ nguyên danh sách.
      setConflictAlertId(null);
      setAckFailure({ alertId: variables.alertId, message: getApiErrorMessage(error) });
    },
  });

  const items = alerts.data?.pages.flatMap((page) => page?.items ?? []) ?? [];
  const hasItems = items.length > 0;
  // Số gọi đã nằm ngay trong thẻ cảnh báo thì không lặp lại khung liên hệ bên cạnh.
  const callInList = callFirst !== null && items.some((item) => isAwaitingState(item.state));
  const updatedAt = alerts.dataUpdatedAt
    ? formatDateTime(new Date(alerts.dataUpdatedAt).toISOString())
    : null;
  const conflictAcknowledgedBy = conflictAlertId
    ? (items.find((item) => item.id === conflictAlertId)?.acknowledgedBy ?? null)
    : null;

  const handleAcknowledge = (item: IncidentSummary) => {
    setConfirmingAlertId(null);
    setConflictAlertId(null);
    setAckFailure(null);
    acknowledge.mutate({ alertId: item.id, version: item.version });
  };

  /** Chi tiết nhận ngữ cảnh quay lại để "Về danh sách" đúng chỗ đã đi. */
  const detailLinkState = inbox
    ? { alertsView: 'notifications' as const, alertsFilter: stateFilter }
    : { alertsView: 'alerts' as const, alertsFilter: stateFilter };

  return (
    <div className="alerts-page">
      <PageHeader
        title="Cảnh báo"
        className="alerts-page__head"
        tabs={
      <nav className="segments alerts-tabs" aria-label="Chế độ xem cảnh báo">
        <Link
          className="segments__item alerts-tabs__link"
          to="/app/alerts"
          aria-current={!inbox && stateFilter === 'open' ? 'page' : undefined}
        >
          Cần xử lý
        </Link>
        <Link
          className="segments__item alerts-tabs__link"
          to="/app/alerts?view=closed"
          aria-current={!inbox && stateFilter === 'closed' ? 'page' : undefined}
        >
          Đã xong
        </Link>
        <Link
          className="segments__item alerts-tabs__link"
          to="/app/alerts?view=notifications"
          aria-current={inbox ? 'page' : undefined}
        >
          Thông báo
          {unreadCount > 0 ? (
            <>
              <span className="alerts-tabs__count" aria-hidden="true">
                {unreadCount}
              </span>
              <span className="visually-hidden">, {unreadCount} chưa đọc</span>
            </>
          ) : null}
        </Link>
      </nav>
        }
      />

      {inbox ? (
        <NotificationsPage headingLevel={2} />
      ) : subjects.isError ? (
        <ErrorState
          title="Không tải được danh sách người thân"
          headingLevel={2}
          message={getApiErrorMessage(subjects.error)}
          onRetry={() => void subjects.refetch()}
        />
      ) : subjects.isPending ? (
        <PageLoader label="Đang tải…" />
      ) : !activeSubject ? (
        <EmptyState
          art="user"
          title="Chưa có ai để theo dõi"
          headingLevel={2}
          description="Thêm người thân để nhận cảnh báo của họ."
          action={<ButtonLink to="/app/subjects">Thêm người</ButtonLink>}
        />
      ) : !canReceiveAlerts ? (
        <Alert tone="info" title="Bạn chưa được nhận cảnh báo của người này">
          <p>Hãy xin người quản lý cho nhận cảnh báo.</p>
          <RequestAccessLink />
        </Alert>
      ) : (
        <div className="columns columns--fill">
          <div className="columns__main">
          <div className="panel alerts-main">

          {conflictAlertId ? (
            <Alert
              tone="warning"
              title={
                conflictAcknowledgedBy
                  ? 'Cảnh báo đã có người xác nhận'
                  : 'Danh sách có thể chưa cập nhật'
              }
            >
              {conflictAcknowledgedBy
                ? `${conflictAcknowledgedBy.displayName} đã xác nhận đang hỗ trợ cảnh báo này. Danh sách vừa được cập nhật — bạn không cần xác nhận lại.`
                : 'Cảnh báo đã thay đổi ở nơi khác trong lúc bạn thao tác. Danh sách dưới đây có thể cũ — hãy tải lại để xem trạng thái mới nhất.'}
              {!conflictAcknowledgedBy ? (
                <div>
                  <Button variant="secondary" size="sm" onClick={() => void alerts.refetch()}>
                    Tải lại danh sách
                  </Button>
                </div>
              ) : null}
            </Alert>
          ) : null}

          {ackFailure ? (
            <Alert tone="error" title="Chưa xác nhận được cảnh báo">
              {ackFailure.message} Cảnh báo vẫn giữ nguyên trạng thái. Kiểm tra kết nối và thử
              lại.
              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={acknowledge.isPending}
                  onClick={() => {
                    const target = items.find((item) => item.id === ackFailure.alertId);
                    if (target) {
                      handleAcknowledge(target);
                    } else {
                      void alerts.refetch();
                    }
                  }}
                >
                  Thử lại
                </Button>
              </div>
            </Alert>
          ) : null}

          {alerts.isError && hasItems ? (
            <Alert tone="warning" announce="status" title="Không cập nhật được danh sách">
              Đang hiển thị cảnh báo đã tải{updatedAt ? ` lúc ${updatedAt}` : ''}.{' '}
              {getApiErrorMessage(alerts.error)}
              <div>
                <Button variant="secondary" size="sm" onClick={() => void alerts.refetch()}>
                  Thử lại
                </Button>
              </div>
            </Alert>
          ) : null}

          {alerts.isPending ? (
            <PageLoader label="Đang tải cảnh báo…" />
          ) : alerts.isError && !hasItems ? (
            <ErrorState
              title="Không tải được cảnh báo"
              headingLevel={2}
              message={getApiErrorMessage(alerts.error)}
              onRetry={() => void alerts.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              art="calm"
              title={
                stateFilter === 'open'
                  ? 'Không có cảnh báo'
                  : 'Chưa có cảnh báo nào đã xong'
              }
              headingLevel={2}
              description={
                stateFilter === 'open'
                  ? 'Khi vòng đeo nghi có ngã hoặc người đeo bấm SOS, cảnh báo hiện ở đây.'
                  : 'Cảnh báo đã xử lý hoặc được hủy sẽ nằm ở đây.'
              }
            />
          ) : (
            <>
              <ul
                className="alerts-list"
                aria-label={`Danh sách cảnh báo ${
                  stateFilter === 'open' ? 'đang mở' : 'đã đóng'
                }`}
              >
                {items.map((item) => {
                  const attention = isHighSeverity(item) && isActionableState(item.state);
                  const canAct = isAwaitingState(item.state);
                  const awaitingSomeone = !item.acknowledgedBy;
                  return (
                    <li
                      key={item.id}
                      className={`alerts-row${attention ? ' alerts-row--attention' : ''}`}
                    >
                      <div className="alerts-row__main">
                        <p className="alerts-row__title">
                          <Link
                            className="alerts-row__link"
                            to={`/app/alerts/${item.id}`}
                            state={detailLinkState}
                          >
                            {attention ? <AttentionIcon /> : null}
                            {ALERT_TYPE_LABELS[item.type]}
                          </Link>
                          <StatusPill tone={alertStateTone(item.state)}>
                            {ALERT_STATE_LABELS[item.state]}
                          </StatusPill>
                        </p>
                        <p className="alerts-row__meta">
                          {item.timeEstimated ? 'Khoảng ' : ''}
                          {formatDateTime(item.detectedAt)}
                          {item.late ? ' · nhận trễ' : ''}
                          {item.acknowledgedBy ? (
                            <>
                              {' '}
                              · {item.acknowledgedBy.displayName} đã nhận hỗ trợ
                            </>
                          ) : null}
                        </p>
                        {item.state === 'unconfirmed' ? (
                          <p className="alerts-row__urgent">{alertGuidance(item.state)}</p>
                        ) : null}
                        {item.resolutionReason ? (
                          <p className="alerts-row__meta">Kết quả: {item.resolutionReason}</p>
                        ) : null}
                        {item.startedBeforeShare ? (
                          <p className="alerts-row__hint">
                            Bắt đầu trước khi bạn được chia sẻ quyền — vẫn đang mở
                          </p>
                        ) : null}
                        {canAct && awaitingSomeone && !canAcknowledge ? (
                          <p className="alerts-row__hint">
                            Bạn chỉ được xem, không nhận hỗ trợ được.
                          </p>
                        ) : null}
                      </div>
                      <div className="alerts-row__side">
                        <div className="alerts-row__actions">
                          {canAct && callFirst ? (
                            <a
                              className="button button--danger button--sm"
                              href={toTelHref(callFirst.phone)}
                              aria-label={`Gọi ${callFirst.name}`}
                            >
                              Gọi
                            </a>
                          ) : null}
                          {canAct && awaitingSomeone && canAcknowledge ? (
                            confirmingAlertId === item.id ? (
                              <div
                                className="alerts-row__confirm"
                                role="group"
                                aria-label="Xác nhận hỗ trợ cảnh báo"
                              >
                                <p className="alerts-row__confirm-question">
                                  Bạn đã liên hệ và đang hỗ trợ?
                                </p>
                                <div className="alerts-row__confirm-actions">
                                  <Button
                                    size="sm"
                                    disabled={acknowledge.isPending}
                                    onClick={() => handleAcknowledge(item)}
                                  >
                                    Có, tôi đang hỗ trợ
                                  </Button>
                                  <Button
                                    variant="subtle"
                                    size="sm"
                                    disabled={acknowledge.isPending}
                                    onClick={() => setConfirmingAlertId(null)}
                                  >
                                    Hủy
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <Button
                                variant={callFirst ? 'secondary' : 'primary'}
                                size="sm"
                                disabled={acknowledge.isPending}
                                onClick={() => setConfirmingAlertId(item.id)}
                              >
                                Tôi đang hỗ trợ
                              </Button>
                            )
                          ) : null}
                          <ButtonLink
                            to={`/app/alerts/${item.id}`}
                            state={detailLinkState}
                            variant="subtle"
                            size="sm"
                          >
                            Xem chi tiết
                          </ButtonLink>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {alerts.hasNextPage ? (
                <div className="alerts-page__more">
                  <Button
                    variant="secondary"
                    onClick={() => void alerts.fetchNextPage()}
                    disabled={alerts.isFetchingNextPage}
                  >
                    {alerts.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm cảnh báo'}
                  </Button>
                </div>
              ) : null}
            </>
          )}

          {/* Đang có người nghi ngã mà chưa ai nhận: việc cần làm nằm ngay dưới cảnh báo. */}
          {stateFilter === 'open' && items.some((item) => item.type === 'fall' && isAwaitingState(item.state)) ? (
            <GuideCard guide={careGuide('sau-nga')} heading="Nếu đúng là bị ngã" />
          ) : null}

          <p className="alerts-updated">
            {/* Có khung “Báo trên máy này” ở bên cạnh thì không nói lại điều đó ở đây. */}
            {canSetUpPush || push.state.data?.kind === 'on' ? '' : 'Cảnh báo chỉ hiện khi đang mở ứng dụng. '}
            Nguy cấp thì gọi 115, ứng dụng không tự gọi.
            {updatedAt && hasItems ? ` Cập nhật ${updatedAt}.` : ''}
          </p>
          </div>
          </div>
          <aside className="columns__side" aria-label="Khi có cảnh báo">
            {callInList ? null : (
              <EmergencyContactCard
                subjectId={activeSubject.id}
                isOwner={activeSubject.role === 'owner'}
                hint={false}
              />
            )}
            {activeSubject.role === 'owner' ? <AlertPolicyCard subjectId={activeSubject.id} /> : null}
            {/* Máy chủ chưa bật thông báo đẩy thì không có gì để bấm: bỏ khung, câu dưới danh sách nói thay. */}
            {canSetUpPush ? (
            <section className="panel" aria-labelledby="alerts-device-heading">
              <h2 id="alerts-device-heading" className="panel__title">
                Báo trên máy này
              </h2>
              <p className="panel__note">
                {push.state.data?.kind === 'on'
                  ? 'Đang bật. Máy này nhận cảnh báo cả khi đóng ứng dụng.'
                  : 'Chỉ báo khi đang mở ứng dụng.'}
              </p>
              {push.state.data?.kind === 'on' ? null : (
                <ButtonLink to="/app/settings" variant="secondary" size="sm">
                  Bật thông báo
                </ButtonLink>
              )}
            </section>
            ) : null}
          </aside>
        </div>
      )}
    </div>
  );
}
