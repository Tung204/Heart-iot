import type { TelemetryRow } from '../database/schema';
import { gapThresholdMs } from './gaps';

/**
 * Đếm bước — một quy tắc cho tổng kết ngày, xu hướng, phiếu đi khám, nhắc vận
 * động và trợ lý (docs/04 "Tổng bước theo ngày").
 *
 * `steps_since_boot` là bộ đếm **tích lũy** của một lần khởi động, nên mất mạng
 * vài tiếng rồi gửi lại vẫn biết chính xác đã đi thêm bao nhiêu bước:
 * - hai mẫu cùng lần khởi động, cùng ngày: cộng chênh lệch, bất kể cách nhau bao lâu;
 * - mẫu đầu của một lần khởi động: `measured_at - uptime_ms` cho biết máy bật lúc
 *   nào; bật trong ngày (và sau khi hồ sơ này nhận máy) thì cả bộ đếm thuộc ngày đó.
 *
 * Không đoán khi không chắc. Các trường hợp sau không cộng và đánh dấu `partial`:
 * - khoảng mất dữ liệu bắc qua nửa đêm: không biết bước thuộc ngày nào;
 * - máy bật từ trước ngày này mà mẫu đầu tiên lại đến muộn;
 * - bộ đếm giảm giữa chừng;
 * - máy tắt hoặc không gửi gì trong một khoảng dài.
 */

export type StepSample = Pick<
  TelemetryRow,
  'assignmentId' | 'bootId' | 'measuredAt' | 'uptimeMs' | 'metrics' | 'quality'
>;

/** Nửa mở `[from, to)`, không chồng nhau, cũ → mới. `to` của ngày hiện tại là "bây giờ". */
export type StepBucket = { key: string; from: Date; to: Date };

export type StepTotal = {
  total: number;
  completeness: 'complete' | 'partial' | 'unavailable';
  /** Có ít nhất một mẫu mà cảm biến chuyển động hoạt động. */
  observed: boolean;
  /** Bộ đếm giảm trong cùng lần khởi động. */
  reset: boolean;
  /** Có bước nhưng không biết thuộc khoảng nào nên không cộng. */
  unassigned: boolean;
  /** Có lúc máy tắt/không gửi gì, bộ đếm không bắc qua được. */
  missing: boolean;
};

export const STEP_NOTES = {
  reset: 'Bộ đếm bước của thiết bị bị đặt lại giữa chừng, một phần bước có thể thiếu.',
  unassigned: 'Có bước đi trong lúc mất dữ liệu nhưng không rõ thuộc ngày nào nên chưa cộng.',
  missing: 'Có lúc thiết bị tắt hoặc không gửi dữ liệu; bước đi trong lúc đó không được đếm.',
  unavailable: 'Không có dữ liệu bước chân.',
} as const;

export function stepNotes(total: StepTotal): string[] {
  if (!total.observed) return [STEP_NOTES.unavailable];
  return [
    ...(total.reset ? [STEP_NOTES.reset] : []),
    ...(total.unassigned ? [STEP_NOTES.unassigned] : []),
    ...(total.missing ? [STEP_NOTES.missing] : []),
  ];
}

export function countSteps(
  buckets: readonly StepBucket[],
  samples: readonly StepSample[],
  options: {
    intervalSeconds: number;
    /** Lúc hồ sơ nhận thiết bị, theo `assignmentId`: không nhận bước của chủ trước. */
    assignmentStartedAt: ReadonlyMap<string, Date>;
  },
): StepTotal[] {
  const thresholdMs = gapThresholdMs(options.intervalSeconds);
  const totals: StepTotal[] = buckets.map(() => ({
    total: 0,
    completeness: 'unavailable',
    observed: false,
    reset: false,
    unassigned: false,
    missing: false,
  }));

  const usable = samples
    .filter((sample) => sample.measuredAt !== null && sample.quality.motion !== 'sensor_error')
    .map((sample) => ({
      at: sample.measuredAt!.getTime(),
      counter: sample.metrics.steps_since_boot,
      bootAt: sample.measuredAt!.getTime() - sample.uptimeMs,
      assignmentId: sample.assignmentId,
      // Cùng máy qua tay người khác rồi quay lại vẫn là một boot; tách theo lần gán.
      run: `${sample.assignmentId}\n${sample.bootId}`,
    }))
    .sort((a, b) => a.at - b.at || a.counter - b.counter);

  const lastByRun = new Map<string, { at: number; counter: number; bucket: number }>();
  /** Mẫu gần nhất của từng bucket, để thấy lúc không máy nào gửi gì. */
  const lastInBucket = new Map<number, { at: number; run: string }>();
  let bucket = 0;

  for (const sample of usable) {
    while (bucket < buckets.length && sample.at >= buckets[bucket]!.to.getTime()) bucket += 1;
    const current = buckets[bucket];
    const total = totals[bucket];
    if (!current || !total) break;
    if (sample.at < current.from.getTime()) continue;
    total.observed = true;

    const ownedFrom = Math.max(
      current.from.getTime(),
      options.assignmentStartedAt.get(sample.assignmentId)?.getTime() ?? 0,
    );
    const previous = lastByRun.get(sample.run);
    if (previous) {
      const delta = sample.counter - previous.counter;
      if (delta < 0) {
        total.reset = true;
      } else if (delta > 0) {
        if (previous.bucket === bucket || sample.at - previous.at <= thresholdMs) {
          total.total += delta;
        } else {
          for (let index = previous.bucket; index <= bucket; index += 1) {
            totals[index]!.unassigned = true;
          }
        }
      }
    } else if (sample.counter > 0) {
      if (sample.bootAt >= ownedFrom) total.total += sample.counter;
      // Mẫu đầu sát đầu khoảng: bộ đếm có sẵn là của trước đó, không mất gì.
      else if (sample.at - ownedFrom > thresholdMs) total.unassigned = true;
    }

    const before = lastInBucket.get(bucket);
    const silentSince = before?.at ?? ownedFrom;
    const bridged = before
      ? before.run === sample.run
      : sample.bootAt < ownedFrom; // máy đã bật từ trước: xét ở nhánh `unassigned` phía trên
    if (!bridged && sample.at - silentSince > thresholdMs && sample.bootAt - silentSince > thresholdMs) {
      total.missing = true;
    }

    lastInBucket.set(bucket, { at: sample.at, run: sample.run });
    lastByRun.set(sample.run, { at: sample.at, counter: sample.counter, bucket });
  }

  return totals.map((total, index) => {
    const last = lastInBucket.get(index);
    if (!last) return total;
    const missing = total.missing || buckets[index]!.to.getTime() - last.at > thresholdMs;
    return {
      ...total,
      missing,
      completeness: total.reset || total.unassigned || missing ? 'partial' : 'complete',
    };
  });
}
