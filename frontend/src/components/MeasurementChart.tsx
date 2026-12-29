import { memo, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MeasurementGap, MeasurementSeriesPoint } from '@heart-iot/contracts/measurements';
import { formatCompactDateTime, formatDate, formatTime } from '../lib/format';
import './MeasurementChart.css';

interface MeasurementChartProps {
  points: MeasurementSeriesPoint[];
  /** Độ rộng một ô: hai ô cách nhau quá xa thì ngắt đường. */
  bucketSeconds: number;
  gaps: MeasurementGap[];
  range: { from: string; to: string };
}

/** Bề rộng dùng khi chưa đo được khung (lần vẽ đầu, môi trường test). */
const DEFAULT_WIDTH = 720;
const MARGIN = { top: 16, right: 12, bottom: 36, left: 56 };

/** Một đơn vị SVG là một pixel màn hình, nên chữ trục giữ đúng cỡ ở mọi bề rộng. */
function layout(width: number) {
  const height = Math.round(Math.max(240, Math.min(360, width * 0.36)));
  return {
    width,
    height,
    plotWidth: width - MARGIN.left - MARGIN.right,
    plotHeight: height - MARGIN.top - MARGIN.bottom,
  };
}

const middle = (point: MeasurementSeriesPoint) =>
  (new Date(point.from).getTime() + new Date(point.to).getTime()) / 2;

/** Làm tròn biên trục Y ra bội số của 10 để nhãn dễ đọc. */
function computeBounds(points: MeasurementSeriesPoint[]): { min: number; max: number } {
  if (points.length === 0) return { min: 40, max: 160 };
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    if (point.minBpm < low) low = point.minBpm;
    if (point.maxBpm > high) high = point.maxBpm;
  }
  return {
    min: Math.max(20, Math.floor((low - 5) / 10) * 10),
    max: Math.min(300, Math.ceil((high + 5) / 10) * 10),
  };
}

/** Tách thành từng đoạn liền nhau: không kẻ đường qua chỗ không có số đo. */
function splitRuns(points: MeasurementSeriesPoint[], bucketSeconds: number): MeasurementSeriesPoint[][] {
  const runs: MeasurementSeriesPoint[][] = [];
  for (const point of points) {
    const run = runs.at(-1);
    const previous = run?.at(-1);
    const missing = previous
      ? new Date(point.from).getTime() - new Date(previous.to).getTime()
      : Number.POSITIVE_INFINITY;
    if (run && missing <= bucketSeconds * 2000) run.push(point);
    else runs.push([point]);
  }
  return runs;
}

/**
 * Biểu đồ nhịp tim vẽ bằng SVG, số liệu đã gộp ở máy chủ.
 * - Đường là trung bình của từng ô; dải nhạt là thấp nhất–cao nhất trong ô, nên một
 *   nhịp vọt ngắn vẫn thấy được ở khoảng 30 ngày.
 * - Đường ngắt ở chỗ thiếu số đo; khoảng thiếu được tô nền và ghi bằng chữ.
 * - Vẽ theo bề rộng thật của khung: điện thoại cũng thấy đủ khoảng thời gian và trục số,
 *   không phải cuộn ngang.
 * - Bảng số đo bên dưới là phương án thay thế cho trình đọc màn hình.
 */
export const MeasurementChart = memo(function MeasurementChart({
  points,
  bucketSeconds,
  gaps,
  range,
}: MeasurementChartProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState(DEFAULT_WIDTH);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const measure = () => {
      if (element.clientWidth > 0) setFrameWidth(Math.max(240, element.clientWidth));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const hatchId = useId();
  const chart = useMemo(() => {
    const { width, height, plotWidth, plotHeight } = layout(frameWidth);
    const start = new Date(range.from).getTime();
    const end = new Date(range.to).getTime();
    const span = Math.max(1, end - start);
    const bounds = computeBounds(points);
    const x = (time: number) =>
      MARGIN.left + Math.max(0, Math.min(1, (time - start) / span)) * plotWidth;
    const y = (bpm: number) =>
      MARGIN.top + (1 - (bpm - bounds.min) / Math.max(1, bounds.max - bounds.min)) * plotHeight;
    const at = (point: MeasurementSeriesPoint, bpm: number) =>
      `${x(middle(point)).toFixed(1)},${y(bpm).toFixed(1)}`;

    const runs = splitRuns(points, bucketSeconds).map((run) => ({
      key: run[0]!.from,
      single: run.length === 1 ? run[0]! : null,
      line: run.map((point) => at(point, point.avgBpm)).join(' '),
      band: [
        ...run.map((point) => at(point, point.maxBpm)),
        ...[...run].reverse().map((point) => at(point, point.minBpm)),
      ].join(' '),
    }));
    const showDate = span > 12 * 3600 * 1000;
    // Khung hẹp chỉ đủ chỗ cho hai nhãn đầu và cuối.
    const ratios: readonly (0 | 0.5 | 1)[] = width < 480 ? [0, 1] : [0, 0.5, 1];
    const xTicks = ratios.map((ratio) => {
      const iso = new Date(start + span * ratio).toISOString();
      return {
        ratio,
        label: showDate ? formatCompactDateTime(iso) : formatTime(iso),
        anchor: ratio === 0 ? 'start' : ratio === 1 ? 'end' : 'middle',
      } as const;
    });
    const missing = gaps
      .map((gap) => ({ from: new Date(gap.from).getTime(), to: new Date(gap.to).getTime() }))
      .filter((gap) => gap.to > start && gap.from < end)
      .map((gap) => ({ x: x(gap.from), width: Math.max(2, x(gap.to) - x(gap.from)) }));
    let low = Number.POSITIVE_INFINITY;
    let high = Number.NEGATIVE_INFINITY;
    for (const point of points) {
      low = Math.min(low, point.minBpm);
      high = Math.max(high, point.maxBpm);
    }
    return { bounds, x, y, runs, xTicks, missing, low, high, width, height, plotWidth, plotHeight };
  }, [points, bucketSeconds, gaps, range.from, range.to, frameWidth]);

  const { bounds, x, y, width, height, plotWidth, plotHeight } = chart;
  const label =
    points.length > 0
      ? `Biểu đồ nhịp tim, thấp nhất ${chart.low}, cao nhất ${chart.high} nhịp/phút. Từng lần đo nằm ở bảng số đo bên dưới.`
      : 'Biểu đồ nhịp tim: chưa có lần đo hợp lệ để vẽ.';

  return (
    <figure className="measure-chart">
      <div className="measure-chart__frame" ref={frame}>
        <svg className="measure-chart__svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
          <defs>
            <pattern id={hatchId} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <path d="M0 0V7" className="measure-chart__hatch" />
            </pattern>
          </defs>
          {chart.missing.map((gap) => (
            <rect
              key={`${gap.x}-${gap.width}`}
              x={gap.x}
              y={MARGIN.top}
              width={gap.width}
              height={plotHeight}
              className="measure-chart__gap"
              fill={`url(#${hatchId})`}
            />
          ))}
          {[bounds.min, Math.round((bounds.min + bounds.max) / 2), bounds.max].map((tick) => (
            <g key={tick}>
              <line
                x1={MARGIN.left}
                x2={width - MARGIN.right}
                y1={y(tick)}
                y2={y(tick)}
                className="measure-chart__grid"
              />
              <text x={MARGIN.left - 8} y={y(tick) + 4} textAnchor="end" className="measure-chart__tick">
                {tick}
              </text>
            </g>
          ))}
          <text
            x={16}
            y={MARGIN.top + plotHeight / 2}
            textAnchor="middle"
            className="measure-chart__axis"
            transform={`rotate(-90 16 ${MARGIN.top + plotHeight / 2})`}
          >
            nhịp/phút
          </text>
          {chart.xTicks.map((tick) => (
            <text
              key={tick.ratio}
              x={MARGIN.left + tick.ratio * plotWidth}
              y={height - 8}
              textAnchor={tick.anchor}
              className="measure-chart__tick"
            >
              {tick.label}
            </text>
          ))}
          {chart.runs.map((run) =>
            run.single ? (
              <circle
                key={run.key}
                cx={x(middle(run.single))}
                cy={y(run.single.avgBpm)}
                r={3}
                className="measure-chart__dot"
              />
            ) : (
              <g key={run.key}>
                <polygon points={run.band} className="measure-chart__area" />
                <polyline points={run.line} fill="none" className="measure-chart__line" />
              </g>
            ),
          )}
          {points.length === 0 ? (
            <text x={width / 2} y={height / 2} textAnchor="middle" className="measure-chart__empty">
              Chưa có lần đo nhịp tim hợp lệ
            </text>
          ) : null}
        </svg>
      </div>
      <figcaption className="measure-chart__caption">
        <span>
          {formatDate(range.from)} – {formatDate(range.to)}. Đường là nhịp tim trung bình, dải nhạt là
          thấp nhất đến cao nhất.
          {gaps.length > 0 ? ' Chỗ gạch chéo là lúc không có dữ liệu.' : ''}
        </span>
      </figcaption>
    </figure>
  );
});
