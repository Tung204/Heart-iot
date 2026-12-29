import { useMemo, useState, type PointerEvent } from 'react';
import type { IncidentList } from '@heart-iot/contracts/incidents';
import type { MeasurementGap, MeasurementSeriesPoint } from '@heart-iot/contracts/measurements';
import type { ReminderOccurrence } from '@heart-iot/contracts/reminders';
import { todayInTimeZone } from '../../lib/format';
import { ALERT_TYPE_LABELS } from '../alerts/labels';
import { REMINDER_STATUS_LABELS } from '../care/api';
import { clockToMinutes, minutesOfDay, minutesToClock } from './time';

const DAY = 1440;
const HOURS = [0, 6, 12, 18, 24];
/** Hai lần đo cách nhau quá mức này thì ngắt đường, không nối qua khoảng trống. */
const BREAK_MINUTES = 30;
/** Hai cảnh báo gần hơn mức này thì chung một nhãn, nếu không chữ sẽ đè lên nhau. */
const LABEL_MINUTES = 420;

interface Sample {
  minute: number;
  bpm: number;
}

const left = (minute: number) => `${(minute / DAY) * 100}%`;

function scale(samples: Sample[]): { min: number; max: number } {
  if (samples.length === 0) return { min: 40, max: 120 };
  let low = Infinity;
  let high = -Infinity;
  for (const { bpm } of samples) {
    if (bpm < low) low = bpm;
    if (bpm > high) high = bpm;
  }
  return { min: Math.max(20, Math.floor((low - 6) / 10) * 10), max: Math.ceil((high + 6) / 10) * 10 };
}

/**
 * Trục 24 giờ theo giờ của hồ sơ: đường nhịp tim, giờ nhắc và cảnh báo trên cùng một trục.
 * Chữ nằm ngoài SVG nên không bị co kéo. Đường ngắt ở khoảng thiếu, không nội suy.
 */
export function DayTimeline({
  date,
  timezone,
  points,
  gaps,
  reminders,
  alerts,
  nowMinute,
  past = false,
}: {
  /** Ngày địa phương YYYY-MM-DD của trục. */
  date: string;
  timezone: string;
  /** Nhịp tim đã gộp theo ô vài phút; ô không có lần đo hợp lệ thì vắng mặt. */
  points: MeasurementSeriesPoint[];
  gaps: MeasurementGap[];
  reminders: ReminderOccurrence[];
  alerts: IncidentList['items'];
  /** Chỉ dùng cho hình minh họa; mặc định là giờ hiện tại của hồ sơ. */
  nowMinute?: number;
  /** Ngày đã qua: không có vạch “bây giờ”. */
  past?: boolean;
}) {
  const [hover, setHover] = useState<Sample | null>(null);

  const chart = useMemo(() => {
    const onDay = (iso: string) => todayInTimeZone(timezone, new Date(iso)) === date;
    const samples: Sample[] = [];
    let count = 0;
    for (const point of points) {
      if (!onDay(point.from)) continue;
      count += point.validSamples;
      samples.push({ minute: minutesOfDay(point.from, timezone), bpm: Math.round(point.avgBpm) });
    }
    const bounds = scale(samples);
    const y = (bpm: number) => 100 - ((bpm - bounds.min) / (bounds.max - bounds.min)) * 100;
    const runs: Sample[][] = [];
    for (const sample of samples) {
      const run = runs.at(-1);
      const previous = run?.at(-1);
      if (run && previous && sample.minute - previous.minute <= BREAK_MINUTES) run.push(sample);
      else runs.push([sample]);
    }
    const lines = runs.map((run) => run.map((s) => `${s.minute},${y(s.bpm).toFixed(2)}`).join(' '));
    const areas = runs.map(
      (run, index) => `${run[0]!.minute},100 ${lines[index]} ${run.at(-1)!.minute},100`,
    );
    const missing = gaps
      .map((gap) => ({
        from: onDay(gap.from) ? minutesOfDay(gap.from, timezone) : 0,
        to: onDay(gap.to) ? minutesOfDay(gap.to, timezone) : DAY,
      }))
      .filter((gap) => gap.to > gap.from);
    const incidents = alerts
      .filter((item) => onDay(item.detectedAt))
      .map((item) => ({ id: item.id, type: item.type, minute: minutesOfDay(item.detectedAt, timezone) }))
      .sort((a, b) => a.minute - b.minute)
      .reduce<Array<{ id: string; type: IncidentList['items'][number]['type']; minutes: number[] }>>(
        (groups, item) => {
          const last = groups.at(-1);
          if (last && item.minute - last.minutes[0]! < LABEL_MINUTES) last.minutes.push(item.minute);
          else groups.push({ id: item.id, type: item.type, minutes: [item.minute] });
          return groups;
        },
        [],
      );
    return { samples, count, bounds, y, lines, areas, missing, incidents };
  }, [points, gaps, alerts, date, timezone]);

  const now = nowMinute ?? minutesOfDay(new Date().toISOString(), timezone);

  const track = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0 || chart.samples.length === 0) return;
    const minute = ((event.clientX - box.left) / box.width) * DAY;
    let nearest = chart.samples[0]!;
    for (const sample of chart.samples) {
      if (Math.abs(sample.minute - minute) < Math.abs(nearest.minute - minute)) nearest = sample;
    }
    setHover(Math.abs(nearest.minute - minute) <= BREAK_MINUTES ? nearest : null);
  };

  const label =
    chart.samples.length > 0
      ? `Nhịp tim từ ${minutesToClock(chart.samples[0]!.minute)} đến ${minutesToClock(chart.samples.at(-1)!.minute)}, ${chart.count} lần đo hợp lệ.`
      : 'Chưa có lần đo nhịp tim hợp lệ hôm nay.';

  return (
    <figure className="day-line">
      <div className="day-line__plot" onPointerMove={track} onPointerDown={track} onPointerLeave={() => setHover(null)}>
        {chart.missing.map((gap) => (
          <span key={gap.from} className="day-line__gap" style={{ left: left(gap.from), width: left(gap.to - gap.from) }} />
        ))}
        <svg viewBox={`0 0 ${DAY} 100`} preserveAspectRatio="none" role="img" aria-label={label}>
          {HOURS.map((hour) => (
            <line key={hour} x1={hour * 60} x2={hour * 60} y1={0} y2={100} className="day-line__grid" />
          ))}
          {chart.areas.map((area) => (
            <polygon key={area} points={area} className="day-line__area" />
          ))}
          {chart.lines.map((line) => (
            <polyline key={line} points={line} className="day-line__line" />
          ))}
        </svg>
        {chart.samples.length > 0 ? (
          <>
            <span className="day-line__bound day-line__bound--max" aria-hidden="true">
              {chart.bounds.max}
            </span>
            <span className="day-line__bound day-line__bound--min" aria-hidden="true">
              {chart.bounds.min}
            </span>
          </>
        ) : (
          <p className="day-line__empty">
            <span>Hôm nay chưa đo được nhịp tim</span>
          </p>
        )}
        {chart.incidents.flatMap((group) =>
          group.minutes.map((minute, index) => (
            <span key={`${group.id}-${index}`} className="day-line__alert" style={{ left: left(minute) }}>
              {index === group.minutes.length - 1 ? (
                <span className={minute > DAY * 0.6 ? 'is-flipped' : undefined}>
                  {group.minutes.length === 1
                    ? `${ALERT_TYPE_LABELS[group.type]} ${minutesToClock(minute)}`
                    : `${group.minutes.length} cảnh báo, gần nhất ${minutesToClock(minute)}`}
                </span>
              ) : null}
            </span>
          )),
        )}
        {past ? null : <span className="day-line__now" style={{ left: left(now) }} aria-hidden="true" />}
        {hover ? (
          <span
            className="day-line__point"
            style={{ left: left(hover.minute), top: `${chart.y(hover.bpm)}%` }}
            aria-hidden="true"
          >
            <span className={hover.minute > DAY * 0.75 ? 'is-flipped' : undefined}>
              {hover.bpm} nhịp/phút · {minutesToClock(hover.minute)}
            </span>
          </span>
        ) : null}
      </div>

      {reminders.length > 0 ? (
        <ul className="day-line__reminders" aria-label="Giờ nhắc hôm nay">
          {reminders.map((item) => (
            <li
              key={`${item.reminder.id}-${item.time}`}
              className={`day-line__reminder day-line__reminder--${item.status}`}
              style={{ left: left(clockToMinutes(item.time)) }}
              title={`${item.time} ${item.reminder.title} · ${REMINDER_STATUS_LABELS[item.status]}`}
            >
              <span className="visually-hidden">
                {item.time} {item.reminder.title}, {REMINDER_STATUS_LABELS[item.status]}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="day-line__hours" aria-hidden="true">
        {HOURS.map((hour) => (
          <span key={hour} style={{ left: left(hour * 60) }}>
            {String(hour).padStart(2, '0')}:00
          </span>
        ))}
      </div>

      <figcaption className="day-line__legend">
        {reminders.length > 0 ? (
          <span>
            <i className="day-line__key day-line__key--reminder" /> Giờ nhắc (tô đặc: đã làm)
          </span>
        ) : null}
        {chart.missing.length > 0 ? (
          <span>
            <i className="day-line__key day-line__key--gap" /> Không có số đo
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
