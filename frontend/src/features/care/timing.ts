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
  const today = todayInTimeZone(timezone, at);
  if (date !== today) return date < today ? 'overdue' : null;
  const late = minutesOfDay(at.toISOString(), timezone) - clockToMinutes(occurrence.time);
  if (late < 0) return null;
  return late >= overdueMinutesOf(occurrence.reminder) ? 'overdue' : 'due';
}

/** 30 → “30 phút”, 120 → “2 giờ”, 90 → “1 giờ 30 phút”. */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 ? `${hours} giờ` : '', rest > 0 ? `${rest} phút` : ''].filter(Boolean).join(' ');
}
