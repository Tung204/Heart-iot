import type {
  CareDigestRuleConfig,
  CareDigestWeeklyRuleConfig,
  CareRuleKind,
  CareRulePreview,
  InactivityRuleConfig,
} from '@heart-iot/contracts/care-rules';
import { addDays, isoWeekday } from '../common/local-date';
import { gapThresholdMs } from '../measurements/gaps';
import { localDateKey } from '../measurements/insights';
import { countSteps, type StepSample } from '../measurements/steps';
import { isValidTimezone, zonedToUtc } from '../measurements/time-utils';

/** HH:MM → số phút từ nửa đêm; ném lỗi nếu chuỗi sai (contract đã chặn). */
export function timeOfDayMinutes(time: string): number {
  const [hourRaw, minuteRaw] = time.split(':');
  const hour = Number(hourRaw);
  const minute = Number(minuteRaw);
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    throw new Error(`Giờ không hợp lệ: ${time}`);
  }
  return hour * 60 + minute;
}

/** Giờ địa phương HH:MM của một mốc UTC theo timezone hồ sơ. */
export function localTimeKey(instant: Date, timezone: string): string {
  const tz = isValidTimezone(timezone) ? timezone : 'UTC';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const read = (type: string): string => parts.find((part) => part.type === type)?.value ?? '00';
  return `${read('hour')}:${read('minute')}`;
}

export function localTimeMinutes(instant: Date, timezone: string): number {
  return timeOfDayMinutes(localTimeKey(instant, timezone));
}

/** Mốc UTC của một giờ địa phương trong ngày `date` (YYYY-MM-DD). */
export function localDateTimeToUtc(date: string, time: string, timezone: string): Date {
  const [year, month, day] = date.split('-').map((value) => Number(value));
  const [hour, minute] = time.split(':').map((value) => Number(value));
  if (!year || !month || !day || hour === undefined || minute === undefined) {
    throw new Error(`Ngày/giờ không hợp lệ: ${date} ${time}`);
  }
  return zonedToUtc(year, month - 1, day, hour, minute, 0, timezone);
}

/**
 * Quy tắc sinh hoạt đã tới lúc kiểm tra chưa?
 *
 * Chỉ kiểm trong `[windowEnd, windowEnd + graceMinutes]` cùng ngày địa phương;
 * `windowEnd + grace` buộc ≤ 24:00 bởi contract để không tràn sang ngày khác.
 */
export function isInactivityDue(
  config: InactivityRuleConfig,
  now: Date,
  timezone: string,
): boolean {
  if (!config.enabled) return false;
  const date = localDateKey(now, timezone);
  if (!config.weekdays.includes(isoWeekday(date))) return false;
  const minutes = localTimeMinutes(now, timezone);
  const end = timeOfDayMinutes(config.windowEnd);
  return minutes >= end && minutes <= end + config.graceMinutes;
}

/** Bản tin cuối ngày: gửi khi đã tới giờ cấu hình, tối đa một lần/ngày nhờ dedupe. */
export function isDigestDue(
  config: Pick<CareDigestRuleConfig, 'enabled' | 'time'>,
  now: Date,
  timezone: string,
): boolean {
  if (!config.enabled) return false;
  return localTimeMinutes(now, timezone) >= timeOfDayMinutes(config.time);
}

/** Bản tin tuần: đúng thứ đã chọn theo giờ hồ sơ, từ giờ cấu hình tới hết ngày đó. */
export function isWeeklyDigestDue(
  config: CareDigestWeeklyRuleConfig,
  now: Date,
  timezone: string,
): boolean {
  return (
    isoWeekday(localDateKey(now, timezone)) === config.weekday && isDigestDue(config, now, timezone)
  );
}

/** Cửa sổ UTC của khung giờ sinh hoạt trong ngày địa phương. */
export function inactivityWindowUtc(
  config: InactivityRuleConfig,
  date: string,
  timezone: string,
): { from: Date; to: Date } {
  return {
    from: localDateTimeToUtc(date, config.windowStart, timezone),
    to: localDateTimeToUtc(date, config.windowEnd, timezone),
  };
}

/** Phải đeo máy ít nhất nửa khung giờ thì mới đủ căn cứ để nói "ít vận động". */
export const MIN_WORN_SHARE = 0.5;

export type InactivityFinding =
  | { kind: 'inactive'; steps: number }
  | { kind: 'enough_steps' | 'not_worn' | 'no_data' };

/**
 * Trong khung giờ, người đeo có đi ít hơn mức đã đặt không?
 *
 * Chỉ trả `inactive` khi **chắc**: đeo máy ít nhất nửa khung, lúc kiểm vẫn đang
 * đeo, và không có đoạn bước nào bị mất. Tháo máy đi tắm cả buổi rồi đeo lại
 * không phải là ngồi yên (FR-17 "khi đang đeo máy").
 */
export function assessInactivity(
  samples: readonly StepSample[],
  window: { from: Date; to: Date },
  options: {
    minSteps: number;
    intervalSeconds: number;
    assignmentStartedAt: ReadonlyMap<string, Date>;
  },
): InactivityFinding {
  const sorted = samples
    .filter(
      (sample) =>
        sample.measuredAt !== null &&
        sample.quality.motion !== 'sensor_error' &&
        sample.measuredAt.getTime() >= window.from.getTime() &&
        sample.measuredAt.getTime() <= window.to.getTime(),
    )
    .sort((a, b) => a.measuredAt!.getTime() - b.measuredAt!.getTime());
  const latest = sorted.at(-1);
  if (!latest) return { kind: 'no_data' };

  const steps = countSteps(
    [{ key: 'window', from: window.from, to: new Date(window.to.getTime() + 1) }],
    sorted,
    options,
  )[0]!;
  // Đã đi đủ thì xong, kể cả khi dữ liệu còn thiếu (thiếu chỉ làm số bước thấp hơn thật).
  if (steps.total >= options.minSteps) return { kind: 'enough_steps' };
  if (latest.quality.heart_rate === 'not_worn') return { kind: 'not_worn' };

  const maxSpanMs = gapThresholdMs(options.intervalSeconds);
  let wornMs = 0;
  let offWristMs = 0;
  sorted.forEach((sample, index) => {
    const start = sample.measuredAt!.getTime();
    const end = sorted[index + 1]?.measuredAt?.getTime() ?? window.to.getTime();
    const span = Math.min(end - start, maxSpanMs);
    if (sample.quality.heart_rate === 'not_worn') offWristMs += span;
    else wornMs += span;
  });
  if (wornMs < (window.to.getTime() - window.from.getTime()) * MIN_WORN_SHARE) {
    return { kind: offWristMs > wornMs ? 'not_worn' : 'no_data' };
  }
  if (steps.unassigned || steps.missing || steps.reset) return { kind: 'no_data' };
  return { kind: 'inactive', steps: steps.total };
}

function previewDays(
  kind: CareRuleKind,
  now: Date,
  timezone: string,
  applies: (date: string) => { applies: boolean; time: string; note: string },
): CareRulePreview {
  const today = localDateKey(now, timezone);
  const days = Array.from({ length: 7 }, (_, offset) => {
    const date = addDays(today, offset);
    const value = applies(date);
    return { date, ...value };
  });
  return {
    kind,
    generatedAt: now.toISOString(),
    days,
    disclaimer:
      'Đây chỉ là lịch kiểm tra theo cài đặt của bạn; không phải dự đoán sức khỏe hay cảnh báo khẩn.',
  };
}

export function buildInactivityPreview(
  config: InactivityRuleConfig,
  now: Date,
  timezone: string,
): CareRulePreview {
  return previewDays('inactivity', now, timezone, (date) => {
    const inWeek = config.weekdays.includes(isoWeekday(date));
    return {
      applies: config.enabled && inWeek,
      time: config.windowEnd,
      note: !config.enabled
        ? 'Quy tắc đang tắt.'
        : inWeek
          ? `Sẽ kiểm tra cuối khung ${config.windowStart}–${config.windowEnd} và chỉ nhắc nhẹ nếu chưa ghi nhận đủ vận động.`
          : 'Không thuộc ngày đã chọn.',
    };
  });
}

export function buildDigestPreview(
  config: CareDigestRuleConfig,
  now: Date,
  timezone: string,
): CareRulePreview {
  return previewDays('care_digest', now, timezone, () => ({
    applies: config.enabled,
    time: config.time,
    note: config.enabled
      ? 'Sẽ tổng hợp việc chăm sóc và dữ liệu đã ghi nhận trong ngày.'
      : 'Bản tin đang tắt.',
  }));
}

export function buildWeeklyDigestPreview(
  config: CareDigestWeeklyRuleConfig,
  now: Date,
  timezone: string,
): CareRulePreview {
  return previewDays('care_digest_weekly', now, timezone, (date) => {
    const chosen = isoWeekday(date) === config.weekday;
    return {
      applies: config.enabled && chosen,
      time: config.time,
      note: !config.enabled
        ? 'Bản tin đang tắt.'
        : chosen
          ? 'Sẽ tổng hợp việc chăm sóc và dữ liệu đã ghi nhận trong 7 ngày, tính cả ngày này.'
          : 'Không phải ngày gửi bản tin tuần.',
    };
  });
}
