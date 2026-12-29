import type { StudioData, StudioWidget, ViewConfig } from '@heart-iot/contracts/studio';
import { ALERT_STATE_LABELS, ALERT_TYPE_LABELS } from '../alerts/labels';
import { formatDateTime } from '../../lib/format';
import { FRESHNESS_LABELS, QUALITY_LABELS, TASK_STATUS_LABELS, dataSourceLabel } from './labels';
import '../../styles/studio.css';

/**
 * Render dữ liệu preview/published theo config — dùng chung cho trang chi tiết
 * (draft → preview) và trang xem dữ liệu. Chỉ hiển thị trường có trong dữ liệu,
 * không bịa thêm; không render HTML từ model/JSON người dùng (chỉ text).
 */

function readNumberOption(widget: StudioWidget, key: string, fallback: number): number {
  const value = widget.options?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Nhãn nguồn dữ liệu của preview/data — bắt buộc có mỗi lần render.
 * - `sample`: dữ liệu mẫu của bản xem trước, không thuộc hồ sơ nào.
 * - Ngược lại: dữ liệu của một hồ sơ ("Dữ liệu hồ sơ"), kèm "Dữ liệu mô phỏng"
 *   khi telemetry là tổng hợp. Không dùng nhãn "Dữ liệu thật".
 */
export function DataModeBadge({
  sample,
  subjectName,
  synthetic,
}: {
  sample: boolean;
  subjectName?: string;
  synthetic?: boolean;
}) {
  if (sample) {
    return <span className="pill pill--sand studio-datamode">Dữ liệu mẫu</span>;
  }
  return (
    <>
      <span className="pill pill--success studio-datamode">
        Số đo{subjectName ? ` · ${subjectName}` : ''}
      </span>
      {synthetic ? <span className="pill pill--warning studio-datamode">Dữ liệu mô phỏng</span> : null}
    </>
  );
}

function MetricBody({ widget, data }: { widget: StudioWidget; data: StudioData }) {
  const metrics = data.metrics;
  const field = widget.options?.field;
  if (field === 'batteryPercent') {
    const device = data.devices.find((item) => item.batteryPercent !== null);
    return (
      <div className="studio-metric">
        <p className="studio-metric__value">
          {device?.batteryPercent !== undefined && device?.batteryPercent !== null
            ? `${device.batteryPercent}%`
            : 'Chưa có thông tin'}
        </p>
        <p className="studio-metric__label">
          Pin vòng đeo{device ? ` · ${device.label}` : ''}
        </p>
      </div>
    );
  }
  return (
    <div className="studio-metric">
      <p className="studio-metric__value">
        {metrics?.heartRateBpm !== null && metrics?.heartRateBpm !== undefined
          ? `${metrics.heartRateBpm} nhịp/phút`
          : 'Chưa đo'}
      </p>
      <p className="studio-metric__label">
        {metrics
          ? `${QUALITY_LABELS[metrics.quality]} · ${FRESHNESS_LABELS[metrics.freshness]} · ${formatDateTime(metrics.measuredAt)}`
          : 'Chưa có số đo'}
      </p>
    </div>
  );
}

function ChartBody({ widget, data }: { widget: StudioWidget; data: StudioData }) {
  const limit = readNumberOption(widget, 'points', 30);
  const points = data.series.filter((point) => point.heartRateBpm !== null).slice(-limit);
  if (points.length === 0) {
    return <p className="studio-widget__empty">Chưa có số đo để vẽ.</p>;
  }

  const values = points.map((point) => point.heartRateBpm as number);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  // Tọa độ 0–100, kéo giãn theo khung; chữ nằm ngoài SVG nên không bị co theo.
  const x = (index: number) => (index * 100) / Math.max(1, points.length - 1);
  const y = (value: number) => 100 - ((value - (min - range * 0.1)) / (range * 1.2)) * 100;
  const polyline = points
    .map((point, index) => `${x(index).toFixed(2)},${y(point.heartRateBpm as number).toFixed(2)}`)
    .join(' ');

  const first = points.at(0);
  const last = points.at(-1);
  if (!first || !last) return <p className="studio-widget__empty">Chưa có số đo để vẽ.</p>;

  const firstTime = formatDateTime(first.measuredAt);
  const lastTime = formatDateTime(last.measuredAt);

  return (
    <div>
      <p className="studio-chart__range">
        {min} – {max} nhịp/phút
      </p>
      <svg
        className="studio-chart"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Biểu đồ ${widget.title}: từ ${firstTime} đến ${lastTime}`}
      >
        <polyline points={polyline} fill="none" className="studio-chart__line" />
      </svg>
      <p className="studio-chart__times" aria-hidden="true">
        <span>{firstTime}</span>
        <span>{lastTime}</span>
      </p>
      <details className="studio-more">
        <summary>Xem từng lần đo</summary>
        <div className="studio-table-wrap" tabIndex={0} role="group" aria-label="Bảng từng lần đo">
          <table className="studio-table">
            <thead>
              <tr>
                <th scope="col">Thời điểm</th>
                <th scope="col">Nhịp tim (nhịp/phút)</th>
                <th scope="col">Chất lượng</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point, index) => (
                <tr key={`${point.measuredAt}-${index}`}>
                  <td>{formatDateTime(point.measuredAt)}</td>
                  <td>{point.heartRateBpm}</td>
                  <td>{QUALITY_LABELS[point.quality]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

const NOT_SHARED = 'Bạn chưa được xem phần này.';

function AlertsBody({ widget, data }: { widget: StudioWidget; data: StudioData }) {
  const limit = Math.min(readNumberOption(widget, 'limit', 10), 10);
  const includeResolved = widget.options?.includeResolved === true;
  if (data.alerts === null) return <p className="studio-widget__empty">{NOT_SHARED}</p>;
  const items = includeResolved
    ? data.alerts
    : data.alerts.filter((alert) => alert.state !== 'resolved' && alert.state !== 'cancelled');
  if (items.length === 0) {
    return <p className="studio-widget__empty">Không có cảnh báo.</p>;
  }
  return (
    <ul className="studio-list">
      {items.slice(0, limit).map((alert) => (
        <li key={alert.id} className="studio-list__item">
          <span className="studio-list__title">
            {ALERT_TYPE_LABELS[alert.type]} · {ALERT_STATE_LABELS[alert.state]}
          </span>
          <span className="studio-list__meta">{formatDateTime(alert.detectedAt)}</span>
        </li>
      ))}
    </ul>
  );
}

function SummaryBody({ data }: { data: StudioData }) {
  const summary = data.summary;
  if (!summary) return <p className="studio-widget__empty">Chưa có gì để tóm tắt.</p>;
  const hr = (value: number | null) => (value === null ? '—' : `${value} nhịp/phút`);
  return (
    <dl className="studio-summary">
      <div>
        <dt>Từ – đến</dt>
        <dd>
          {formatDateTime(summary.windowStart)} – {formatDateTime(summary.windowEnd)}
        </dd>
      </div>
      <div>
        <dt>Nhịp tim trung bình</dt>
        <dd>{hr(summary.heartRateAvg)}</dd>
      </div>
      <div>
        <dt>Nhịp tim thấp nhất</dt>
        <dd>{hr(summary.heartRateMin)}</dd>
      </div>
      <div>
        <dt>Nhịp tim cao nhất</dt>
        <dd>{hr(summary.heartRateMax)}</dd>
      </div>
      <div>
        <dt>Cảnh báo</dt>
        <dd>
          {summary.alertsTotal === null
            ? NOT_SHARED
            : `${summary.alertsTotal} cảnh báo · ${summary.alertsResolved ?? 0} đã đóng`}
        </dd>
      </div>
      <div>
        <dt>Nguồn số đo</dt>
        <dd>{dataSourceLabel(summary.source) ?? summary.source}</dd>
      </div>
      {summary.lastSeenAt ? (
        <div>
          <dt>Gửi số đo gần nhất</dt>
          <dd>{formatDateTime(summary.lastSeenAt)}</dd>
        </div>
      ) : null}
    </dl>
  );
}

function TasksBody({ widget, data }: { widget: StudioWidget; data: StudioData }) {
  const limit = readNumberOption(widget, 'limit', 10);
  if (data.tasks === null) return <p className="studio-widget__empty">{NOT_SHARED}</p>;
  if (data.tasks.length === 0) {
    return <p className="studio-widget__empty">Không có việc sửa chữa.</p>;
  }
  return (
    <ul className="studio-list">
      {data.tasks.slice(0, limit).map((task) => (
        <li key={task.id} className="studio-list__item">
          <span className="studio-list__title">
            {task.title} · {TASK_STATUS_LABELS[task.status]}
          </span>
          <span className="studio-list__meta">
            {task.dueAt ? `Hạn ${formatDateTime(task.dueAt)}` : 'Không có hạn'}
          </span>
        </li>
      ))}
    </ul>
  );
}

function WidgetBody({ widget, data }: { widget: StudioWidget; data: StudioData }) {
  switch (widget.type) {
    case 'metric':
      return <MetricBody widget={widget} data={data} />;
    case 'chart':
      return <ChartBody widget={widget} data={data} />;
    case 'alerts':
      return <AlertsBody widget={widget} data={data} />;
    case 'summary':
      return <SummaryBody data={data} />;
    case 'tasks':
      return <TasksBody widget={widget} data={data} />;
  }
}

/** Preview của config trên một StudioData — bố cục theo layout stack|grid. */
export function WidgetPreview({ config, data }: { config: ViewConfig; data: StudioData }) {
  return (
    <div
      className={`studio-preview${config.layout === 'grid' ? ' studio-preview--grid' : ''}`}
      aria-label="Bản xem trước"
    >
      {config.widgets.map((widget) => (
        <section
          key={widget.id}
          className={`studio-widget studio-widget--span-${widget.span}`}
          aria-labelledby={`studio-widget-${widget.id}`}
        >
          <h3 id={`studio-widget-${widget.id}`} className="studio-widget__title">
            {widget.title}
          </h3>
          <WidgetBody widget={widget} data={data} />
        </section>
      ))}
    </div>
  );
}
