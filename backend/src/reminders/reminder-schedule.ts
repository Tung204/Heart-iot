import type { CareReminderPeriodRow, CareReminderRow } from '../database/schema';
import { isoWeekday } from '../common/local-date';

/**
 * Lịch thật sự có hiệu lực vào một ngày.
 *
 * Mỗi khoảng hiệu lực giữ bản chụp giờ/thứ của chính nó: đổi giờ uống thuốc hôm
 * nay chỉ áp dụng từ hôm nay, không biến những lần đã đánh dấu tuần trước thành
 * "chưa ghi nhận".
 */
export type SchedulePeriod = Pick<
  CareReminderPeriodRow,
  'activeFrom' | 'activeTo' | 'times' | 'weekdays'
>;
export type EffectiveSchedule = { times: string[]; weekdays: number[] };
type ReminderSchedule = Pick<
  CareReminderRow,
  'startsOn' | 'endsOn' | 'active' | 'archivedAt' | 'times' | 'weekdays'
>;

/** `null` khi lịch không hiệu lực ngày đó (chưa bắt đầu, đã kết thúc, đang tắt). */
export function effectiveSchedule(
  reminder: ReminderSchedule,
  periods: readonly SchedulePeriod[],
  date: string,
): EffectiveSchedule | null {
  if (date < reminder.startsOn || (reminder.endsOn !== null && date > reminder.endsOn)) return null;
  const current = { times: reminder.times, weekdays: reminder.weekdays };
  // Dữ liệu cũ chưa có khoảng: lịch đang bật thì hiệu lực từ ngày bắt đầu.
  if (periods.length === 0) return reminder.active && !reminder.archivedAt ? current : null;
  const covering = periods
    .filter(
      (period) =>
        period.activeFrom <= date && (period.activeTo === null || date <= period.activeTo),
    )
    .sort((a, b) => a.activeFrom.localeCompare(b.activeFrom))
    .at(-1);
  if (!covering) return null;
  return {
    times: covering.times ?? current.times,
    weekdays: covering.weekdays ?? current.weekdays,
  };
}

/**
 * Các giờ của một ngày: theo lịch, cộng những giờ đã được đánh dấu. Việc đã làm
 * không biến mất chỉ vì sau đó lịch được đổi giờ.
 */
export function occurrenceTimes(
  reminder: ReminderSchedule,
  periods: readonly SchedulePeriod[],
  date: string,
  recordedTimes: readonly string[],
): string[] {
  const schedule = effectiveSchedule(reminder, periods, date);
  const planned = schedule?.weekdays.includes(isoWeekday(date)) ? schedule.times : [];
  return [...new Set([...planned, ...recordedTimes])].sort();
}
