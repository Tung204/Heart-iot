import type { SubjectStatusResponse } from '@heart-iot/contracts/measurements';
import type { HeartRateQuality } from '@heart-iot/contracts';
import { BatterySegments, Digits, Gauge, useMotionAllowed, useStepCount } from '../../components/Instrument';
import { formatTime } from '../../lib/format';

type DeviceStatus = SubjectStatusResponse['devices'][number];

/** Cùng nhãn với trang Sức khỏe để một trạng thái chỉ có một tên gọi. */
const FRESHNESS = {
  live: { label: 'Trực tuyến', led: 'led--ok' },
  stale: { label: 'Chưa cập nhật gần đây', led: 'led--warn' },
  offline: { label: 'Ngoại tuyến', led: 'led--warn' },
  never: { label: 'Chưa từng kết nối', led: 'led--off' },
} as const;

/** Cùng nghĩa với nhãn chất lượng ở Lịch sử đo. */
const QUALITY_LABELS: Record<HeartRateQuality, string> = {
  valid: 'hợp lệ',
  poor_signal: 'tín hiệu kém',
  not_worn: 'không đeo',
  sensor_error: 'lỗi cảm biến',
};

const GAUGE_MIN = 40;
const GAUGE_MAX = 160;

/** Thiết bị có lần đo mới nhất; không có mốc đo thì lấy thiết bị đầu tiên. */
function pickDevice(devices: DeviceStatus[]): DeviceStatus | null {
  if (devices.length === 0) return null;
  return devices.reduce<DeviceStatus>((best, device) => {
    if (!device.lastMeasuredAt) return best;
    if (!best.lastMeasuredAt) return device;
    return new Date(device.lastMeasuredAt).getTime() > new Date(best.lastMeasuredAt).getTime()
      ? device
      : best;
  }, devices[0]!);
}

/**
 * Panel đo trên Hôm nay (hướng B): mặt số nhịp tim gần nhất + trạng thái kết nối
 * + pin. Chỉ đọc `/status` mà trang đã tải; không gọi API mới.
 * - Trang chỉ render khi người xem được xem số đo và dữ liệu không bị ẩn.
 * - Không hiện số khi chất lượng không hợp lệ: ghi rõ lý do thay vì bịa giá trị.
 * - Không thêm link/nút: hành động nằm ở dải trạng thái phía trên.
 */
export function TodayInstrument({ status }: { status: SubjectStatusResponse }) {
  const device = pickDevice(status.devices);
  const motion = useMotionAllowed();

  const quality = device?.lastHeartRateQuality ?? null;
  const bpm =
    device && device.lastHeartRateBpm !== null && (quality === null || quality === 'valid')
      ? device.lastHeartRateBpm
      : null;
  const shown = useStepCount(bpm, motion);
  const freshness = device ? FRESHNESS[device.freshness] : FRESHNESS.never;
  const measuredAt = device?.lastMeasuredAt ?? null;

  const srText = !device
    ? 'Chưa gắn thiết bị đo cho hồ sơ này.'
    : bpm !== null
      ? `Nhịp tim gần nhất ${bpm} nhịp mỗi phút${measuredAt ? `, đo lúc ${formatTime(measuredAt)}` : ''}. Kết nối: ${freshness.label.toLowerCase()}.`
      : `Chưa có nhịp tim hợp lệ${quality && quality !== 'valid' ? ` (${QUALITY_LABELS[quality]})` : ''}. Kết nối: ${freshness.label.toLowerCase()}.`;

  return (
    <section className="today-gauge" aria-label="Số đo gần nhất">
      <p className="visually-hidden">{srText}</p>

      <div className="today-gauge__head" aria-hidden="true">
        <span className="today-gauge__title">Nhịp tim gần nhất</span>
        <span className="today-gauge__state">
          <i className={`led ${freshness.led}`} />
          {freshness.label}
        </span>
      </div>

      <Gauge value={bpm} min={GAUGE_MIN} max={GAUGE_MAX} majorStep={20} minorStep={5}>
        <Digits value={shown} className="today-gauge__digits" />
        <span className="today-gauge__unit">
          {bpm !== null
            ? 'BPM'
            : quality && quality !== 'valid'
              ? QUALITY_LABELS[quality]
              : 'chưa có số đo'}
        </span>
      </Gauge>

      <dl className="today-gauge__facts">
        <div>
          <dt>Đo lúc</dt>
          <dd>{measuredAt ? `${formatTime(measuredAt)} · ${formatDayMonth(measuredAt)}` : '—'}</dd>
        </div>
        <div>
          <dt>Pin</dt>
          <dd className="today-gauge__battery">
            <BatterySegments percent={device?.batteryPercent ?? null} />
            <span>{device?.batteryPercent != null ? `${device.batteryPercent}%` : 'chưa có thông tin'}</span>
          </dd>
        </div>
        <div className="today-gauge__device">
          <dt>Thiết bị</dt>
          <dd>{device ? `${device.label || 'Thiết bị'} · ${device.serial}` : 'Chưa gắn'}</dd>
        </div>
      </dl>
    </section>
  );
}

/** "22/12" theo giờ máy — cùng múi giờ với `formatTime` đứng trước. */
function formatDayMonth(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
}
