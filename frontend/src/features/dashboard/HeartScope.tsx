import { useMemo, useState, type PointerEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { MeasurementsResponse } from '@heart-iot/contracts/measurements';
import { Button } from '../../components/Button';
import { formatTime } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import { fetchMeasurements } from '../history/api';

const WIDTH = 720;
const HEIGHT = 236;
const M = { top: 16, right: 12, bottom: 28, left: 40 };
const DAY_MS = 24 * 3600 * 1000;
/** Trần số trang đọc cho 24 giờ (1000 mẫu/trang) — đủ cho chu kỳ gửi ≥30 giây. */
const MAX_PAGES = 3;

type ScopePoint = { t: number; bpm: number; iso: string };

/** Đọc đủ 24 giờ theo cursor (tối đa MAX_PAGES trang), gộp mẫu + khoảng thiếu. */
async function fetchDay(
  subjectId: string,
  range: { from: string; to: string },
  signal?: AbortSignal,
): Promise<Pick<MeasurementsResponse, 'items' | 'gaps' | 'coverage'>> {
  let cursor: string | undefined;
  const items: MeasurementsResponse['items'] = [];
  let first: MeasurementsResponse | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const response = await fetchMeasurements(
      subjectId,
      { ...range, cursor, limit: 1000 },
      signal,
    );
    first ??= response;
    items.push(...response.items);
    if (!response.nextCursor) break;
    cursor = response.nextCursor;
  }
  return { items, gaps: first?.gaps ?? [], coverage: first!.coverage };
}

/**
 * "Màn dao động ký" 24 giờ trên Sức khỏe (hướng B).
 * - Chỉ vẽ mẫu nhịp tim hợp lệ có mốc đo; không nội suy qua khoảng thiếu:
 *   hai mẫu cách nhau quá 3 chu kỳ gửi thì ngắt đường.
 * - Khoảng thiếu do server báo được gạch chéo, có chú giải bằng chữ.
 * - Rê chuột/chạm để đọc từng mẫu; bản thay thế đầy đủ là bảng ở Lịch sử đo.
 * - Chỉ render khi người xem được xem số đo (trang gọi quyết định).
 */
export function HeartScope({ subjectId }: { subjectId: string }) {
  // Cố định khoảng khi mở trang để key cache ổn định; dữ liệu sức khỏe stale 30s.
  const [range] = useState(() => {
    const to = new Date();
    to.setSeconds(0, 0);
    return { from: new Date(to.getTime() - DAY_MS).toISOString(), to: to.toISOString() };
  });

  const query = useQuery({
    queryKey: [...queryKeys.measurements(subjectId, range), 'scope'] as const,
    queryFn: ({ signal }) => fetchDay(subjectId, range, signal),
    staleTime: 30_000,
  });

  const [hover, setHover] = useState<ScopePoint | null>(null);

  const geometry = useMemo(() => {
    const data = query.data;
    const start = new Date(range.from).getTime();
    const end = new Date(range.to).getTime();
    const plotW = WIDTH - M.left - M.right;
    const plotH = HEIGHT - M.top - M.bottom;
    const points: ScopePoint[] = (data?.items ?? [])
      .filter(
        (item) =>
          item.measuredAt !== null &&
          item.heartRateBpm !== null &&
          item.heartRateQuality === 'valid' &&
          !item.isQuarantined,
      )
      .map((item) => ({
        t: new Date(item.measuredAt as string).getTime(),
        bpm: item.heartRateBpm as number,
        iso: item.measuredAt as string,
      }))
      .filter((point) => point.t >= start && point.t <= end)
      .sort((a, b) => a.t - b.t);

    let min = 50;
    let max = 110;
    if (points.length > 0) {
      min = Math.min(...points.map((p) => p.bpm));
      max = Math.max(...points.map((p) => p.bpm));
      min = Math.max(20, Math.floor((min - 6) / 10) * 10);
      max = Math.min(300, Math.ceil((max + 6) / 10) * 10);
    }
    const x = (t: number) => M.left + ((t - start) / (end - start)) * plotW;
    const y = (bpm: number) => M.top + (1 - (bpm - min) / Math.max(1, max - min)) * plotH;

    // Ngắt đường khi hai mẫu liên tiếp cách nhau quá 3 chu kỳ gửi dự kiến.
    const interval = (data?.coverage.expectedIntervalSeconds ?? 300) * 1000;
    const segments: string[] = [];
    let current: string[] = [];
    points.forEach((point, index) => {
      const previous = points[index - 1];
      if (previous && point.t - previous.t > interval * 3) {
        if (current.length > 1) segments.push(current.join(' '));
        current = [];
      }
      current.push(`${x(point.t).toFixed(1)},${y(point.bpm).toFixed(1)}`);
    });
    if (current.length > 1) segments.push(current.join(' '));

    const gaps = (data?.gaps ?? [])
      .map((gap) => {
        const from = Math.max(start, new Date(gap.from).getTime());
        const to = Math.min(end, new Date(gap.to).getTime());
        return { key: `${gap.from}-${gap.to}`, x: x(from), w: Math.max(2, x(to) - x(from)), to };
      })
      .filter((gap) => gap.w > 0 && gap.to > start);

    const yTicks = [min, Math.round((min + max) / 2), max];
    const xTicks = [0, 6, 12, 18, 24].map((hours) => {
      const t = start + hours * 3600 * 1000;
      return { t, x: x(t), label: hours === 24 ? 'Bây giờ' : formatTime(new Date(t).toISOString()) };
    });
    const avg =
      points.length > 0 ? Math.round(points.reduce((sum, p) => sum + p.bpm, 0) / points.length) : null;
    const low = points.length > 0 ? Math.min(...points.map((p) => p.bpm)) : null;
    const high = points.length > 0 ? Math.max(...points.map((p) => p.bpm)) : null;

    return { points, segments, gaps, yTicks, xTicks, x, y, plotH, avg, low, high };
  }, [query.data, range.from, range.to]);

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (geometry.points.length === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * WIDTH;
    let best = geometry.points[0]!;
    for (const point of geometry.points) {
      if (Math.abs(geometry.x(point.t) - px) < Math.abs(geometry.x(best.t) - px)) best = point;
    }
    setHover(best);
  };

  const summary =
    geometry.points.length > 0
      ? `Nhịp tim 24 giờ qua: ${geometry.points.length} mẫu hợp lệ, trung bình ${geometry.avg}, thấp nhất ${geometry.low}, cao nhất ${geometry.high} nhịp mỗi phút${geometry.gaps.length > 0 ? `, ${geometry.gaps.length} khoảng thiếu dữ liệu` : ''}. Bảng từng lần đo ở trang Lịch sử đo.`
      : 'Nhịp tim 24 giờ qua: chưa có mẫu hợp lệ để vẽ.';

  return (
    <section className="health-scope" aria-labelledby="health-scope-heading">
      <div className="health-scope__head">
        <h2 id="health-scope-heading" className="health-region__title">
          Nhịp tim 24 giờ
        </h2>
        <p className="health-scope__legend" aria-hidden="true">
          <i className="health-scope__key health-scope__key--line" />
          Mẫu hợp lệ
          <i className="health-scope__key health-scope__key--gap" />
          Không có dữ liệu
        </p>
      </div>

      {query.isError ? (
        <div className="health-scope__screen health-scope__screen--message">
          <p>Chưa tải được biểu đồ 24 giờ.</p>
          <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
            Tải lại biểu đồ
          </Button>
        </div>
      ) : (
        <div className="health-scope__screen">
          <svg
            className="health-scope__svg"
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            role="img"
            aria-label={query.isPending ? 'Đang tải biểu đồ nhịp tim 24 giờ' : summary}
            onPointerMove={onPointerMove}
            onPointerLeave={() => setHover(null)}
          >
            <defs>
              <pattern
                id="health-scope-hatch"
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line x1="0" y1="0" x2="0" y2="6" className="health-scope__hatch" />
              </pattern>
            </defs>
            {geometry.xTicks.map((tick) => (
              <line
                key={`gx${tick.t}`}
                className="health-scope__grid"
                x1={tick.x}
                x2={tick.x}
                y1={M.top}
                y2={M.top + geometry.plotH}
              />
            ))}
            {geometry.yTicks.map((tick) => (
              <g key={`gy${tick}`}>
                <line
                  className="health-scope__grid"
                  x1={M.left}
                  x2={WIDTH - M.right}
                  y1={geometry.y(tick)}
                  y2={geometry.y(tick)}
                />
                <text className="health-scope__axis" x={M.left - 8} y={geometry.y(tick) + 3.5} textAnchor="end">
                  {tick}
                </text>
              </g>
            ))}
            {geometry.gaps.map((gap) => (
              <rect
                key={gap.key}
                className="health-scope__gap"
                x={gap.x}
                y={M.top}
                width={gap.w}
                height={geometry.plotH}
              />
            ))}
            {geometry.segments.map((segment, index) => (
              <polyline key={index} className="health-scope__line" points={segment} pathLength={1} />
            ))}
            {geometry.xTicks.map((tick, index) => (
              <text
                key={`lx${tick.t}`}
                className={`health-scope__axis${index === 4 ? ' health-scope__axis--now' : ''}`}
                x={tick.x}
                y={HEIGHT - 8}
                textAnchor={index === 0 ? 'start' : index === 4 ? 'end' : 'middle'}
              >
                {tick.label}
              </text>
            ))}
            {hover ? (
              <g className="health-scope__cursor">
                <line
                  x1={geometry.x(hover.t)}
                  x2={geometry.x(hover.t)}
                  y1={M.top}
                  y2={M.top + geometry.plotH}
                />
                <circle cx={geometry.x(hover.t)} cy={geometry.y(hover.bpm)} r="4.5" />
              </g>
            ) : null}
          </svg>
          {query.isPending ? (
            <p className="health-scope__overlay" aria-hidden="true">
              Đang đọc dữ liệu…
            </p>
          ) : geometry.points.length === 0 ? (
            <p className="health-scope__overlay">Chưa có mẫu nhịp tim hợp lệ trong 24 giờ qua.</p>
          ) : null}
          {hover ? (
            <p
              className="health-scope__tip"
              aria-hidden="true"
              style={{ left: `${(geometry.x(hover.t) / WIDTH) * 100}%` }}
            >
              {formatTime(hover.iso)} · <b>{hover.bpm}</b> BPM
            </p>
          ) : null}
        </div>
      )}

      {geometry.points.length > 0 ? (
        <dl className="health-scope__stats">
          <div>
            <dt>Trung bình</dt>
            <dd>{geometry.avg}</dd>
          </div>
          <div>
            <dt>Thấp nhất</dt>
            <dd>{geometry.low}</dd>
          </div>
          <div>
            <dt>Cao nhất</dt>
            <dd>{geometry.high}</dd>
          </div>
          <div>
            <dt>Mẫu hợp lệ</dt>
            <dd>{geometry.points.length}</dd>
          </div>
        </dl>
      ) : null}
    </section>
  );
}
