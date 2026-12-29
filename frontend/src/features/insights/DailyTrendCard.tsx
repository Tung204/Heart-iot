import { useLayoutEffect, useRef } from 'react';
import type { DailyInsight, InsightsResponse } from '@heart-iot/contracts/insights';
import { Button } from '../../components/Button';
import { getApiErrorMessage } from '../../lib/api';
import { formatNumber } from '../../lib/format';
import { useInsights, type InsightRangeDays } from './useInsights';
import './insights.css';

function dateParts(date: string): { day: string; month: string; year: string } {
  const [year = '', month = '', day = ''] = date.split('-');
  return { day, month, year };
}

function formatDayShort(date: string): string {
  const { day, month } = dateParts(date);
  return `${day}/${month}`;
}

function formatDayFull(date: string): string {
  const { day, month, year } = dateParts(date);
  return `${day}/${month}/${year}`;
}

function dayAriaLabel(day: DailyInsight): string {
  const date = formatDayFull(day.date);
  if (!day.hasData) return `Ngày ${date}: chưa có dữ liệu`;
  if (!day.heartRate) return `Ngày ${date}: có lần đo nhưng không có nhịp tim hợp lệ`;
  return `Ngày ${date}: nhịp tim trung bình ${formatNumber(day.heartRate.avg)} nhịp/phút, thấp ${formatNumber(day.heartRate.min)}, cao ${formatNumber(day.heartRate.max)}, ${formatNumber(day.heartRate.validSamples)} lần đo hợp lệ`;
}

/** Biên trục theo bội số 10 quanh dải thực đo; không bắt đầu từ 0 vì đây không phải biểu đồ cột. */
function chartBounds(days: DailyInsight[]): { min: number; max: number } {
  const values = days.flatMap((day) => (day.heartRate ? [day.heartRate.min, day.heartRate.max] : []));
  if (values.length === 0) return { min: 40, max: 120 };
  return {
    min: Math.max(20, Math.floor((Math.min(...values) - 4) / 10) * 10),
    max: Math.ceil((Math.max(...values) + 4) / 10) * 10,
  };
}

function InsightChart({ data }: { data: InsightsResponse }) {
  const bounds = chartBounds(data.days);
  const percent = (bpm: number) => ((bpm - bounds.min) / (bounds.max - bounds.min)) * 100;
  // 14 hoặc 30 ngày có thể rộng hơn thẻ: mở sẵn ở ngày mới nhất, không phải ngày cũ nhất.
  const scroller = useRef<HTMLDivElement>(null);
  const lastDay = data.days.at(-1)?.date;
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, [data.days.length, lastDay]);
  return (
    <div className="insight-chart">
      <div
        className="insight-chart__scroll"
        ref={scroller}
        {...(data.days.length > 7
          ? { tabIndex: 0, role: 'group', 'aria-label': 'Biểu đồ theo ngày, có thể cuộn ngang để xem ngày cũ hơn' }
          : {})}
      >
        <ul className="insight-chart__list" aria-label="Nhịp tim trung bình theo ngày">
          {data.days.map((day) => {
            const heart = day.heartRate;
            return (
              <li key={day.date} className="insight-chart__col" aria-label={dayAriaLabel(day)}>
                <span className="insight-chart__value" aria-hidden="true">
                  {heart ? Math.round(heart.avg) : '—'}
                </span>
                <span className="insight-chart__track" aria-hidden="true">
                  {heart ? (
                    <>
                      <span
                        className="insight-chart__range"
                        style={{
                          bottom: `${percent(heart.min)}%`,
                          height: `${percent(heart.max) - percent(heart.min)}%`,
                        }}
                      />
                      <span className="insight-chart__avg" style={{ bottom: `${percent(heart.avg)}%` }} />
                    </>
                  ) : (
                    <span className="insight-chart__missing">—</span>
                  )}
                </span>
                <time className="insight-chart__date" dateTime={day.date} aria-hidden="true">
                  {formatDayShort(day.date)}
                </time>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="insight-chart__caption">
        Vạch đậm là trung bình, thanh nhạt từ thấp nhất đến cao nhất.
      </p>
    </div>
  );
}

/**
 * Nhịp tim theo từng ngày của khoảng đang xem trên Sức khỏe (FR-05).
 * - Dùng chung một lần tải với các ô số ở đầu trang.
 * - Ngày không có dữ liệu hiển thị "—", không vẽ 0; ghi chú lấy từ API, không suy diễn.
 */
export function DailyTrendCard({ subjectId, days }: { subjectId: string; days: InsightRangeDays }) {
  const query = useInsights(subjectId, days);
  // Phòng thủ: không vẽ số của hồ sơ khác hoặc của khoảng trước.
  const data =
    query.data && query.data.subjectId === subjectId && !query.isPlaceholderData ? query.data : undefined;

  return (
    <section className="panel insight-card" aria-labelledby="daily-trend-heading">
      <h2 id="daily-trend-heading" className="panel__title">
        Từng ngày
      </h2>
      {query.isError ? (
        <div className="insight-card__state" role="alert">
          <p>Chưa tải được số theo ngày. {getApiErrorMessage(query.error)}</p>
          <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </div>
      ) : !data ? (
        <p className="insight-card__status" role="status">
          Đang tải…
        </p>
      ) : (
        <>
          <InsightChart data={data} />
          {data.notes.length > 0 ? (
            <ul className="insight-notes">
              {data.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
