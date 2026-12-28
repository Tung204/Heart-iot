import { overdueMinutesOf, type ReminderOccurrence } from '@heart-iot/contracts/reminders';
import { todayInTimeZone } from '../../lib/format';
import { clockToMinutes, minutesOfDay } from '../today/time';

/** `due`: đã tới giờ, còn trong mốc cho phép. `overdue`: quá mốc mà chưa đánh dấu. */
export type OccurrenceTiming = 'due' | 'overdue' | null;

/** Tính theo giờ nơi người được theo dõi. Việc đã đánh dấu hoặc chưa tới giờ trả `null`. */
export function occurrenceTiming(
  occurrence: Pick<ReminderOccurrence, 'status' | 'time'> & {
    reminder: Pick<ReminderOccurrence['reminder'], 'times' | 'overdueAfterMinutes'>;
  },
  date: string,
  timezone: string,
  now: number,
): OccurrenceTiming {
  if (occurrence.status !== 'pending') return null;
  const at = new Date(now);
  // Hai ngày lịch đều là nửa đêm UTC nên hiệu luôn chẵn ngày: việc 23:00 hôm qua lúc 00:30 mới trễ 90 phút.
  const daysLate = (Date.parse(todayInTimeZone(timezone, at)) - Date.parse(date)) / 86_400_000;
  const late =
    daysLate * 1440 + minutesOfDay(at.toISOString(), timezone) - clockToMinutes(occurrence.time);
  if (late < 0) return null;
  return late >= overdueMinutesOf(occurrence.reminder) ? 'overdue' : 'due';
}

/** Việc từ giờ này trở đi được coi là việc buổi tối. */
const EVENING_FROM = 18 * 60;
/** Sáng hôm sau còn nhắc tới giờ này; sau đó chỉ còn trong tổng hợp 7/30 ngày. */
const REMIND_UNTIL = 12 * 60;

/** Ngày hôm qua (`YYYY-MM-DD`) khi còn trong lúc nên nhắc việc tối qua, ngoài ra `null`. */
export function lastNightDate(timezone: string, now: number): string | null {
  const at = new Date(now);
  if (minutesOfDay(at.toISOString(), timezone) >= REMIND_UNTIL) return null;
  return new Date(Date.parse(todayInTimeZone(timezone, at)) - 86_400_000).toISOString().slice(0, 10);
}

export function isEvening(time: string): boolean {
  return clockToMinutes(time) >= EVENING_FROM;
}

/** 30 → “30 phút”, 120 → “2 giờ”, 90 → “1 giờ 30 phút”. */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 ? `${hours} giờ` : '', rest > 0 ? `${rest} phút` : ''].filter(Boolean).join(' ');
}
