import type { ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button, ButtonLink } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { PageLoader } from '../../components/PageLoader';
import { formatMoment, formatRelativeTime, todayInTimeZone } from '../../lib/format';
import { isApiError } from '../../lib/api';
import { queryKeys } from '../../lib/query';
import { ALERT_TYPE_LABELS, alertGuidance, isAwaitingState } from '../alerts/labels';
import { useMe } from '../auth/useAuth';
import { LastNight } from '../care/LastNight';
import { TodayRemindersCard } from '../care/TodayRemindersCard';
import { toTelHref } from '../contacts/phone';
import { primaryContactOf, useEmergencyContacts } from '../contacts/useEmergencyContacts';
import { fetchDailySummary, fetchOpenAlerts, fetchSubjectStatus } from '../dashboard/api';
import { useActiveSubject } from '../subjects/selection';
import { useSubjects } from '../subjects/useSubjects';
import { GettingStarted } from './GettingStarted';
import { AskCard, DeviceCard, HeartCard, StepsCard } from './TodayCards';
import './today.css';

/** Cùng cỡ danh sách với badge điều hướng để hai nơi dùng chung một lần tải. */
const OPEN_ALERTS_LIMIT = 20;
/** Màn Hôm nay thường được để mở: tự làm mới mỗi phút khi tab đang hiện. */
const REFRESH_MS = 60_000;

/** 403 là trạng thái quyền, không phải lỗi kỹ thuật: không mời người dùng thử lại vô ích. */
function isForbiddenError(error: unknown): boolean {
  return isApiError(error) && (error.status === 403 || error.code === 'FORBIDDEN');
}

const ALERTS_FORBIDDEN_TEXT = 'Bạn chưa được nhận cảnh báo của người này.';
const MEASUREMENTS_FORBIDDEN_TEXT = 'Bạn chưa được xem số đo của người này.';

/** Ngưỡng dự phòng khi policy chưa tải được; server vẫn quyết định freshness. */
const OFFLINE_FALLBACK_SECONDS = 300;

type TodayStatus = {
  tone: 'calm' | 'alert' | 'helping' | 'device' | 'muted' | 'error';
  text: string;
  incidentId?: string;
  /** Dòng phụ cho tín hiệu an toàn (ví dụ thiết bị ngoại tuyến) khi dải chính là cảnh báo. */
  detail?: string;
  action?: ReactNode;
};

const SIGNAL_ICONS: Record<TodayStatus['tone'], ReactNode> = {
  calm: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  alert: <path d="M12 7v6M12 16.8v.2" />,
  helping: <path d="M8 12.5h8M12 8.5v8" />,
  device: <path d="M12 7v6M12 16.8v.2" />,
  error: <path d="M12 7v6M12 16.8v.2" />,
  muted: <path d="M7 12h.1M12 12h.1M17 12h.1" />,
};

function longDate(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', { timeZone, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  } catch {
    return '';
  }
}

/**
 * `/app` — Hôm nay: người được theo dõi có ổn không, và còn việc gì cần làm.
 * - Dải tình trạng đứng đầu, không chờ số đo; hành động chính nằm ngay trong dải.
 * - Trục 24 giờ gộp nhịp tim, giờ nhắc và cảnh báo để thấy chúng xảy ra lúc nào.
 * - Thiếu quyền số đo thì không gọi API số đo và không hiện số 0 giả.
 * - Trợ lý là trang riêng; lỗi trợ lý không ảnh hưởng màn này.
 */
export function TodayPage() {
  const me = useMe();
  const subjects = useSubjects();
  const activeSubject = useActiveSubject(subjects.data);
  const subjectId = activeSubject?.id ?? null;
  const timezone = activeSubject?.timezone ?? 'Asia/Ho_Chi_Minh';
  const today = todayInTimeZone(timezone);

  const canViewMeasurements = activeSubject
    ? activeSubject.permissions.canViewMeasurements !== false
    : false;
  const canReceiveAlerts = activeSubject
    ? activeSubject.role === 'owner' || activeSubject.permissions.canReceiveAlerts
    : false;

  const status = useQuery({
    queryKey: subjectId ? queryKeys.subjectStatus(subjectId) : ['subjects', 'none', 'status'],
    queryFn: ({ signal }) => (subjectId ? fetchSubjectStatus(subjectId, signal) : null),
    enabled: Boolean(subjectId) && canViewMeasurements,
    staleTime: 15_000,
    refetchInterval: REFRESH_MS,
  });

  const summary = useQuery({
    queryKey: subjectId
      ? queryKeys.dailySummary(subjectId, today)
      : ['subjects', 'none', 'daily-summary', today],
    queryFn: ({ signal }) => (subjectId ? fetchDailySummary(subjectId, today, signal) : null),
    enabled: Boolean(subjectId) && canViewMeasurements,
    staleTime: 30_000,
    refetchInterval: REFRESH_MS,
  });

  /**
   * Sáng sớm chưa có số đo nào của hôm nay: xem lại hôm qua thay vì để khung trống.
   * Chờ biết chắc hôm nay trống mới hỏi, để ngày thường không tốn thêm request.
   */
  const todayEmpty =
    summary.data != null &&
    summary.data.heartRate === null &&
    summary.data.steps.completeness === 'unavailable';
  const yesterday = todayInTimeZone(timezone, new Date(Date.now() - 86_400_000));
  const yesterdaySummary = useQuery({
    queryKey: subjectId
      ? queryKeys.dailySummary(subjectId, yesterday)
      : ['subjects', 'none', 'daily-summary', yesterday],
    queryFn: ({ signal }) => (subjectId ? fetchDailySummary(subjectId, yesterday, signal) : null),
    enabled: Boolean(subjectId) && canViewMeasurements && todayEmpty,
    staleTime: 10 * 60_000,
    retry: false,
  });
  const lastDay = todayEmpty ? (yesterdaySummary.data ?? null) : null;

  const openAlerts = useQuery({
    queryKey: subjectId
      ? queryKeys.dashboardOpenAlerts(subjectId)
      : (['subjects', 'none', 'alerts', 'today'] as const),
    queryFn: ({ signal }) =>
      subjectId ? fetchOpenAlerts(subjectId, OPEN_ALERTS_LIMIT, signal) : null,
    enabled: Boolean(subjectId) && canReceiveAlerts,
    staleTime: 15_000,
  });

  // Chỉ tải liên hệ khi thật sự có cảnh báo mở và người xem có quyền nhận cảnh báo:
  // không thêm request vô ích cho màn Hôm nay bình thường.
  const openAlertItems = openAlerts.data?.items ?? [];
  const contacts = useEmergencyContacts(subjectId ?? '', {
    enabled: Boolean(subjectId) && canReceiveAlerts && openAlertItems.length > 0,
  });
  const primaryContact = primaryContactOf(contacts.data?.items);

  // Admin không có hồ sơ: /app không có dữ liệu để hiển thị, về trang quản trị.
  if (me.data?.user.role === 'admin' && subjects.isSuccess && subjects.data.length === 0) {
    return <Navigate to="/app/admin" replace />;
  }

  const devices = status.data?.devices ?? [];
  const healthDataHidden = devices.some((device) => device.healthDataVisible === false);
  const latestSeen = devices.reduce<string | null>((latest, device) => {
    if (!device.lastSeenAt) return latest;
    if (!latest) return device.lastSeenAt;
    return new Date(device.lastSeenAt).getTime() > new Date(latest).getTime()
      ? device.lastSeenAt
      : latest;
  }, null);

  /**
   * Hai tín hiệu khác nhau, không gộp câu:
   * - ngoại tuyến: `online=false`/`freshness=offline` (hoặc lastSeen quá ngưỡng) →
   *   “Thiết bị ngoại tuyến · dữ liệu cuối {lastSeenAt}”.
   * - dữ liệu cũ: thiết bị vẫn online nhưng `freshness=stale` →
   *   “Chưa có số đo mới · lần đo cuối {lastMeasuredAt}”.
   * Dùng `asOf` của server làm mốc "bây giờ" để kết quả ổn định, không phụ thuộc
   * đồng hồ trình duyệt; freshness do server tính vẫn là tín hiệu chính.
   * Khi nhiều thiết bị, chỉ lấy mốc của chính nhóm thiết bị đang cảnh báo —
   * không lấy mốc của thiết bị khỏe hơn để câu cảnh báo tự mâu thuẫn.
   */
  const deviceWarning = (() => {
    if (!status.data || !canViewMeasurements || healthDataHidden) return null;
    const thresholdSeconds =
      status.data.policy.value.offlineAfterSeconds ?? OFFLINE_FALLBACK_SECONDS;
    const asOfMs = new Date(status.data.asOf).getTime();
    const devicesWithSeen = status.data.devices.filter(
      (device) => device.lastSeenAt !== null,
    );
    if (devicesWithSeen.length === 0) return null;

    const offlineDevices = devicesWithSeen.filter(
      (device) =>
        device.online === false ||
        device.freshness === 'offline' ||
        asOfMs - new Date(device.lastSeenAt as string).getTime() > thresholdSeconds * 1000,
    );
    if (offlineDevices.length > 0) {
      const latestOfflineSeen = offlineDevices.reduce((latest, device) => {
        const seen = device.lastSeenAt as string;
        return new Date(seen).getTime() > new Date(latest).getTime() ? seen : latest;
      }, offlineDevices[0]!.lastSeenAt as string);
      const label =
        offlineDevices.length > 1
          ? `${offlineDevices.length} vòng đeo mất kết nối`
          : 'Vòng đeo mất kết nối';
      return `${label} từ ${formatMoment(latestOfflineSeen, timezone)}.`;
    }

    const staleDevices = status.data.devices.filter(
      (device) => device.freshness === 'stale' && device.online !== false,
    );
    if (staleDevices.length > 0) {
      const measured = staleDevices
        .map((device) => device.lastMeasuredAt)
        .filter((value): value is string => value !== null);
      if (measured.length === 0) return 'Chưa có số đo mới.';
      const latestMeasured = measured.reduce((latest, value) =>
        new Date(value).getTime() > new Date(latest).getTime() ? value : latest,
      );
      return `Chưa có số đo mới từ ${formatMoment(latestMeasured, timezone)}.`;
    }

    return null;
  })();

  /** Trạng thái đo khi không có cảnh báo nào cần báo (hoặc không xem được cảnh báo). */
  const measurementStatus = (): TodayStatus => {
    if (!canViewMeasurements || healthDataHidden) {
      return { tone: 'muted', text: MEASUREMENTS_FORBIDDEN_TEXT };
    }
    if (status.isPending) {
      return { tone: 'muted', text: 'Đang tải…' };
    }
    if (status.isError) {
      if (isForbiddenError(status.error)) {
        return { tone: 'muted', text: MEASUREMENTS_FORBIDDEN_TEXT };
      }
      return {
        tone: 'error',
        text: 'Chưa tải được tình trạng.',
        action: (
          <Button variant="secondary" size="sm" onClick={() => void status.refetch()}>
            Thử lại
          </Button>
        ),
      };
    }
    if (!latestSeen) {
      return {
        tone: 'muted',
        text: 'Vòng đeo chưa gửi dữ liệu',
        action: (
          <ButtonLink to="/app/devices" variant="secondary" size="sm">
            Kiểm tra vòng đeo
          </ButtonLink>
        ),
      };
    }
    return {
      tone: 'calm',
      text: 'Không có cảnh báo',
      detail: `Vòng đeo gửi dữ liệu ${formatRelativeTime(latestSeen)}.`,
    };
  };

  const buildStatus = (): TodayStatus => {
    // Thiếu quyền nhận cảnh báo là trạng thái quyền, không phải "không có cảnh báo".
    if (!canReceiveAlerts) {
      return { tone: 'muted', text: ALERTS_FORBIDDEN_TEXT };
    }
    if (openAlerts.isPending) {
      return { tone: 'muted', text: 'Đang kiểm tra cảnh báo…' };
    }
    if (openAlerts.isError) {
      if (isForbiddenError(openAlerts.error)) {
        return { tone: 'muted', text: ALERTS_FORBIDDEN_TEXT };
      }
      return {
        tone: 'error',
        text: 'Chưa tải được cảnh báo.',
        action: (
          <Button variant="secondary" size="sm" onClick={() => void openAlerts.refetch()}>
            Thử lại
          </Button>
        ),
      };
    }
    const count = openAlertItems.length;
    if (count > 0) {
      // Ca chưa ai nhận luôn đứng trước ca đã có người hỗ trợ, dù ca kia mới hơn.
      const waiting = openAlertItems.filter((item) => isAwaitingState(item.state));
      const first = waiting[0] ?? openAlertItems[0]!;
      const others = count - 1;
      const helper = first.acknowledgedBy?.displayName;
      const what = `${ALERT_TYPE_LABELS[first.type]} lúc ${formatMoment(first.detectedAt, timezone)}`;
      const guidance = waiting.length > 0 ? alertGuidance(first.state) : null;
      const rest = others > 0 ? `Còn ${others}${openAlerts.data?.nextCursor ? '+' : ''} cảnh báo khác đang mở.` : null;
      return {
        tone: waiting.length > 0 ? 'alert' : 'helping',
        incidentId: first.id,
        text: what,
        detail: [waiting.length > 0 ? null : `${helper ?? 'Đã có người'} đang hỗ trợ.`, guidance, rest, deviceWarning].filter(Boolean).join(' ') || undefined,
        action: (
          <div className="today-signal__actions">
            {primaryContact ? (
              <a
                className="button button--primary button--md"
                href={toTelHref(primaryContact.phone)}
                aria-label={`Gọi ${primaryContact.name}`}
              >
                Gọi
              </a>
            ) : null}
            <ButtonLink to="/app/alerts" variant={primaryContact ? 'secondary' : 'primary'}>
              Xem cảnh báo
            </ButtonLink>
          </div>
        ),
      };
    }
    if (deviceWarning) {
      return {
        tone: 'device',
        text: deviceWarning,
        action: (
          <ButtonLink to="/app/devices" variant="secondary" size="sm">
            Kiểm tra vòng đeo
          </ButtonLink>
        ),
      };
    }
    return measurementStatus();
  };

  const signal = buildStatus();
  const measurementsBlocked =
    !canViewMeasurements || healthDataHidden || isForbiddenError(status.error) || isForbiddenError(summary.error);

  /** Chưa từng có số đo nào: biểu đồ và số bước đều trống nên chỉ còn các bước chuẩn bị. */
  const neverMeasured =
    !measurementsBlocked && status.isSuccess && !latestSeen && todayEmpty && !yesterdaySummary.isPending && !lastDay?.heartRate;
  const starting = neverMeasured && activeSubject?.role === 'owner';

  return (
    <div className="today-page">
      <PageHeader title="Hôm nay" actions={<p className="today-page__date">{longDate(timezone)}</p>} />

      {subjects.isPending ? (
        <PageLoader label="Đang tải…" />
      ) : subjects.isError ? null /* Dòng hồ sơ của khung đã báo lỗi và có nút thử lại. */ : !activeSubject ? (
        <EmptyState
          art="user"
          title="Chưa có ai để theo dõi"
          description="Thêm người cần theo dõi để xem số đo, cảnh báo và đặt lịch nhắc cho họ."
          action={<ButtonLink to="/app/subjects">Thêm người</ButtonLink>}
        />
      ) : (
        <>
          {/* Vòng đeo chưa gửi gì đã là bước đầu tiên bên dưới, không nói hai lần. */}
          {starting && signal.tone === 'muted' ? null : (
          <section className={`today-signal today-signal--${signal.tone}`} aria-label="Trạng thái hôm nay">
            <svg className="today-signal__icon" viewBox="0 0 24 24" aria-hidden="true">
              {SIGNAL_ICONS[signal.tone]}
            </svg>
            <div className="today-signal__body">
              <p className="today-signal__text">
                {signal.incidentId ? (
                  <Link to={`/app/alerts/${signal.incidentId}`} className="today-signal__link">
                    {signal.text}
                  </Link>
                ) : signal.text}
              </p>
              {signal.detail ? <p className="today-signal__detail">{signal.detail}</p> : null}
            </div>
            {signal.action ? <div className="today-signal__action">{signal.action}</div> : null}
          </section>
          )}

          <LastNight key={activeSubject.id} subject={activeSubject} />

          <div className="today-grid today-grid--main">
            {starting ? <GettingStarted subject={activeSubject} hasDevice={devices.length > 0} /> : null}
            {neverMeasured && !starting ? (
              <section className="panel today-heart" aria-label="Nhịp tim">
                <EmptyState art="heart" title="Chưa có số đo" description="Số đo hiện ở đây khi vòng đeo gửi về." />
              </section>
            ) : null}
            {measurementsBlocked || neverMeasured ? null : (
              <HeartCard
                key={activeSubject.id}
                subject={activeSubject}
                today={today}
                yesterday={lastDay?.heartRate ? yesterday : null}
                waiting={todayEmpty && yesterdaySummary.isPending}
                devices={devices}
                devicesPending={!status.data}
                summary={lastDay?.heartRate ? lastDay : (summary.data ?? null)}
                alerts={openAlertItems}
              />
            )}
            <TodayRemindersCard subject={activeSubject} />
            {neverMeasured ? <AskCard subject={activeSubject} hasData={false} /> : null}
          </div>
          {neverMeasured && devices.length === 0 ? null : (
          <div className="today-grid">
            {measurementsBlocked || neverMeasured ? null : <StepsCard
              summary={todayEmpty && yesterdaySummary.isPending ? null : (summary.data ?? null)}
              yesterday={lastDay} failed={summary.isError} />}
            {devices.length > 0 ? <DeviceCard devices={devices} /> : null}
            {neverMeasured ? null : <AskCard subject={activeSubject} />}
          </div>
          )}
        </>
      )}
    </div>
  );
}
