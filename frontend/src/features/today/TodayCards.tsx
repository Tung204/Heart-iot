import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { IncidentList } from '@heart-iot/contracts/incidents';
import type { DailySummary, MeasurementSeriesResponse } from '@heart-iot/contracts/measurements';
import type { SubjectSummary } from '@heart-iot/contracts/subjects';
import type { DeviceStatus } from '@heart-iot/contracts/telemetry';
import { Button } from '../../components/Button';
import { BatterySegments, Gauge } from '../../components/Instrument';
import { StatusPill } from '../../components/StatusPill';
import { clampRangeToHistoryDays, formatMoment, formatRelativeTime } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import { fetchTodayReminders } from '../care/api';
import { fetchMeasurementSeries } from '../history/api';
import { DayTimeline } from './DayTimeline';
import { minutesOfDay } from './time';

type Incident = IncidentList['items'][number];

/** Từ 00:00 của hồ sơ tới bây giờ (hoặc trọn ngày hôm qua), kẹp theo quyền xem. Máy chủ đã gộp sẵn cho biểu đồ. */
function fetchDay(
  subject: SubjectSummary,
  previous: boolean,
  signal: AbortSignal,
): Promise<MeasurementSeriesResponse> {
  const now = Date.now();
  const midnight = now - (minutesOfDay(new Date(now).toISOString(), subject.timezone) * 60_000 + (now % 60_000));
  const sharedFrom =
    subject.role === 'caregiver' && subject.sharedFrom ? new Date(subject.sharedFrom).getTime() : null;
  const range = clampRangeToHistoryDays(
    previous ? midnight - 86_400_000 : midnight,
    now,
    subject.permissions.historyDays,
    sharedFrom,
  );
  const from = range.from;
  const to = previous ? new Date(midnight).toISOString() : range.to;
  return fetchMeasurementSeries(subject.id, { from, to, points: 288 }, signal);
}

/** Nhịp tim mới nhất hợp lệ trong các thiết bị đang xem được số đo. */
function latestHeartRate(devices: DeviceStatus[]): { bpm: number; at: string } | null {
  let latest: { bpm: number; at: string } | null = null;
  for (const device of devices) {
    if (device.lastHeartRateBpm === null || device.lastHeartRateQuality !== 'valid' || !device.lastMeasuredAt) continue;
    if (!latest || new Date(device.lastMeasuredAt) > new Date(latest.at)) {
      latest = { bpm: device.lastHeartRateBpm, at: device.lastMeasuredAt };
    }
  }
  return latest;
}

export function HeartCard({
  subject,
  today,
  yesterday,
  waiting,
  devices,
  devicesPending,
  summary,
  alerts,
}: {
  subject: SubjectSummary;
  today: string;
  /** Hôm nay chưa có số đo mà hôm qua có: vẽ hôm qua. null thì vẽ hôm nay. */
  yesterday: string | null;
  /** Còn đang xem hôm qua có số đo không: chưa được nói là chưa đo. */
  waiting: boolean;
  devices: DeviceStatus[];
  /** Chưa biết trạng thái thiết bị: không được nói là chưa có lần đo. */
  devicesPending: boolean;
  summary: DailySummary | null;
  alerts: Incident[];
}) {
  const day = useQuery({
    queryKey: queryKeys.measurements(subject.id, { from: yesterday ?? today, to: 'day-timeline' }),
    queryFn: ({ signal }) => fetchDay(subject, yesterday !== null, signal),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const reminders = useQuery({
    queryKey: queryKeys.remindersToday(subject.id),
    queryFn: ({ signal }) => fetchTodayReminders(subject.id, signal),
    staleTime: 15_000,
  });
  const latest = latestHeartRate(devices);
  const heart = summary?.heartRate ?? null;

  return (
    <section className="panel today-heart" aria-labelledby="today-heart-heading">
      <div className="panel__head">
        <h2 id="today-heart-heading" className="panel__title">
          {yesterday ? 'Nhịp tim hôm qua' : 'Nhịp tim'}
        </h2>
        {summary?.source === 'synthetic' ? <StatusPill tone="sand">Dữ liệu mô phỏng</StatusPill> : null}
        <Link className="panel__link" to="/app/overview">
          Xem 7 ngày
        </Link>
      </div>

      <div className="today-heart__body">
      <div className="today-heart__dial">
        <Gauge value={latest?.bpm ?? null} min={40} max={160} majorStep={20} minorStep={5}>
          <p className="today-heart__now">
            {latest ? (
              <>
                <strong>{latest.bpm}</strong> nhịp/phút
              </>
            ) : devicesPending ? 'Đang tải số đo…' : 'Chưa có số đo'}
          </p>
        </Gauge>
        {latest ? <p className="today-heart__at">Đo lúc {formatMoment(latest.at, subject.timezone)}</p> : null}
        {heart ? (
          <dl className="today-heart__range">
            <div>
              <dt>Thấp nhất</dt>
              <dd>{Math.round(heart.min)}</dd>
            </div>
            <div>
              <dt>Trung bình</dt>
              <dd>{Math.round(heart.avg)}</dd>
            </div>
            <div>
              <dt>Cao nhất</dt>
              <dd>{Math.round(heart.max)}</dd>
            </div>
          </dl>
        ) : null}
      </div>

      {day.isPending || waiting ? (
        <p className="panel__note" role="status">
          Đang tải biểu đồ ngày…
        </p>
      ) : day.isError ? (
        <div className="today-heart__error" role="alert">
          <p>Chưa tải được biểu đồ ngày.</p>
          <Button variant="secondary" size="sm" onClick={() => void day.refetch()}>
            Tải lại biểu đồ
          </Button>
        </div>
      ) : (
        <>
          <DayTimeline
            date={yesterday ?? today}
            past={yesterday !== null}
            timezone={subject.timezone}
            points={day.data.points}
            gaps={day.data.gaps}
            reminders={yesterday ? [] : (reminders.data?.items ?? [])}
            alerts={alerts}
          />
        </>
      )}
      </div>
    </section>
  );
}

export function StepsCard({
  summary,
  yesterday,
  failed,
}: {
  summary: DailySummary | null;
  /** Có giá trị khi hôm nay chưa có số đo nào. */
  yesterday: DailySummary | null;
  failed: boolean;
}) {
  const showYesterday = yesterday !== null && yesterday.steps.completeness !== 'unavailable';
  const steps = (showYesterday ? yesterday : summary)?.steps ?? null;
  return (
    <section className="panel today-tile today-steps" aria-labelledby="today-steps-heading">
      <h2 id="today-steps-heading" className="panel__title">
        Vận động
      </h2>
      {steps && steps.completeness !== 'unavailable' ? (
        <p className="today-tile__value">
          <strong>{steps.total.toLocaleString('vi-VN')}</strong> bước{showYesterday ? ' hôm qua' : ''}
        </p>
      ) : (
        <p className="today-tile__empty">
          {failed ? 'Chưa tải được số bước.' : summary ? 'Hôm nay chưa có số bước.' : 'Đang tải…'}
        </p>
      )}
      {steps?.completeness === 'partial' ? (
        <p className="panel__note">Thực tế có thể nhiều hơn.</p>
      ) : null}
    </section>
  );
}

const CONNECTION_LABELS: Record<DeviceStatus['freshness'], string> = {
  live: 'Đang kết nối',
  stale: 'Chưa có số đo mới',
  offline: 'Mất kết nối',
  never: 'Chưa từng kết nối',
};

export function DeviceCard({ devices }: { devices: DeviceStatus[] }) {
  return (
    <section className="panel today-tile" aria-labelledby="today-device-heading">
      <div className="panel__head">
        <h2 id="today-device-heading" className="panel__title">
          Vòng đeo
        </h2>
        <Link className="panel__link" to="/app/devices">
          Chi tiết
        </Link>
      </div>
      <ul className="today-devices">
        {devices.map((device) => (
          <li key={device.deviceId}>
            <p className="today-devices__name">{device.label || device.serial}</p>
            <p className="panel__note">
              {CONNECTION_LABELS[device.freshness]}
              {device.lastSeenAt ? ` · ${formatRelativeTime(device.lastSeenAt)}` : ''}
            </p>
            {device.batteryPercent !== null ? (
              <p className="today-battery">
                <BatterySegments percent={device.batteryPercent} />
                Pin {device.batteryPercent}%
              </p>
            ) : (
              <p className="panel__note">Chưa có thông tin pin</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

const QUESTIONS = ['Hôm nay đã uống thuốc chưa?', 'Nhịp tim 7 ngày qua thế nào?'];

/** Chưa có số đo thì hỏi số liệu không ra gì: gợi ý những câu trả lời được ngay. */
const FIRST_QUESTIONS = ['Cách phòng ngã trong nhà', 'Cách đo huyết áp tại nhà'];

export function AskCard({ subject, hasData = true }: { subject: SubjectSummary; hasData?: boolean }) {
  const owner = subject.role === 'owner';
  const showQuestions =
    (owner || subject.permissions.canViewAi) && subject.permissions.canViewMeasurements !== false;
  if (!owner && !showQuestions) return null;
  return (
    <section className="panel today-tile" aria-labelledby="today-ask-heading">
      <h2 id="today-ask-heading" className="panel__title">
        Hỏi trợ lý
      </h2>
      <ul className="today-asks">
        {showQuestions && (hasData ? QUESTIONS : FIRST_QUESTIONS).map((question) => (
          <li key={question}>
            <Link to={`/app/assistant?q=${encodeURIComponent(question)}`} state={{ send: true }}>{question}</Link>
          </li>
        ))}
        {owner ? (
          <li>
            <Link to="/app/assistant">Đặt lịch nhắc bằng lời</Link>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
