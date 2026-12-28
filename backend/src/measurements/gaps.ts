import type { MeasurementGap } from '@heart-iot/contracts/measurements';

/**
 * Khoảng thiếu dữ liệu — một định nghĩa cho mọi nơi (timeline, tổng kết ngày,
 * bản tin, trợ lý, đếm bước).
 *
 * Rớt vài gói tin Wi-Fi không phải là "khoảng thiếu": thiết bị gửi mỗi 15 giây
 * nên nếu tính từng gói, một ngày bình thường cũng thành hàng trăm khoảng và
 * không ai đọc nữa. Chỉ tính khi mất liền ít nhất 5 phút **và** quá 4 nhịp gửi
 * (chính sách demo, chưa hiệu chuẩn trên thiết bị thật).
 */
export const GAP_INTERVALS = 4;
export const MIN_GAP_MS = 5 * 60_000;

export function gapThresholdMs(intervalSeconds: number): number {
  return Math.max(MIN_GAP_MS, intervalSeconds * GAP_INTERVALS * 1000);
}

/** `measuredAts` tăng dần. Cả khoảng không có mẫu → một khoảng phủ toàn bộ. */
export function computeGaps(
  from: Date,
  to: Date,
  intervalSeconds: number,
  measuredAts: readonly Date[],
  excludedUnsyncedCount: number,
): MeasurementGap[] {
  if (to.getTime() <= from.getTime()) return [];
  if (measuredAts.length === 0) {
    return [
      {
        from: from.toISOString(),
        to: to.toISOString(),
        reason: excludedUnsyncedCount > 0 ? 'clock_unsynced' : 'no_data',
      },
    ];
  }
  const thresholdMs = gapThresholdMs(intervalSeconds);
  const gaps: MeasurementGap[] = [];
  let previous = from;
  for (const current of [...measuredAts, to]) {
    if (current.getTime() - previous.getTime() > thresholdMs) {
      gaps.push({ from: previous.toISOString(), to: current.toISOString(), reason: 'no_data' });
    }
    previous = current;
  }
  return gaps;
}
