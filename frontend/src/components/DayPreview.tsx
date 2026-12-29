import type { MeasurementSeriesPoint } from '@heart-iot/contracts/measurements';
import { DayTimeline } from '../features/today/DayTimeline';
import '../features/today/today.css';
import '../styles/day-preview.css';

const PREVIEW_DATE = '2026-01-05';
const PREVIEW_NOW = 17 * 60 + 20;

/** Đường nhịp tim minh họa: thấp khi ngủ, cao hơn lúc đi bộ sáng và chiều. */
const PREVIEW_POINTS: MeasurementSeriesPoint[] = Array.from({ length: PREVIEW_NOW / 10 }, (_, index) => {
  const minute = index * 10;
  const bump = (center: number, width: number, height: number) =>
    height * Math.exp(-(((minute - center) / width) ** 2));
  const bpm =
    59 + (minute > 330 ? 9 : 0) + bump(400, 45, 14) + bump(960, 55, 17) + 2.4 * Math.sin(index * 1.7) + 1.6 * Math.sin(index * 0.6);
  const at = (offset: number) => new Date(Date.UTC(2026, 0, 5, 0, minute + offset)).toISOString();
  return { from: at(0), to: at(10), avgBpm: bpm, minBpm: bpm - 3, maxBpm: bpm + 3, validSamples: 1 };
});

/** Một ngày trong ứng dụng, dùng đúng trục 24 giờ thật. Luôn ghi rõ là hình minh họa. */
export function DayPreview() {
  return (
    <figure className="day-preview">
      <figcaption className="day-preview__head">
        <strong>Nhịp tim hôm nay</strong>
        <span>Hình minh họa</span>
      </figcaption>
      <DayTimeline
        date={PREVIEW_DATE}
        timezone="UTC"
        points={PREVIEW_POINTS}
        gaps={[]}
        reminders={[]}
        alerts={[]}
        nowMinute={PREVIEW_NOW}
      />
      <ul className="day-preview__events" role="list">
        <li>
          <time>07:00</time> Uống thuốc <span>Đã làm</span>
        </li>
        <li>
          <time>16:00</time> Đi bộ nhẹ buổi chiều <span>Đã làm</span>
        </li>
      </ul>
    </figure>
  );
}
