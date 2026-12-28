import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, isNull } from 'drizzle-orm';
import { addDays, isoWeekday } from '../common/local-date';
import { DB, type AppDb } from '../database/database';
import { careReminderCompletions, careReminders } from '../database/schema';
import { localDateKey } from '../measurements/insights';
import { normalizeQuestion } from './assistant-question';

/**
 * Ngữ cảnh hồ sơ cho planner: lịch nhắc đang có và giờ người dùng thường bấm
 * "đã làm". Chỉ đọc. Không có tên người, ghi chú, số đo hay định danh.
 */

const WEEKDAY_NAMES = ['', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy', 'Chủ nhật'];
const CALENDAR_DAYS = 14;
const MAX_REMINDERS = 30;
/** Ngưỡng thói quen (đề xuất, chưa đo trên người dùng thật): đủ mẫu, ổn định và lệch rõ so với giờ đặt. */
export const HABIT_RULES = { days: 28, minSamples: 5, minShiftMinutes: 20, maxSpreadMinutes: 90 } as const;

/** Model hay nhầm "thứ Năm" với số 5; đưa sẵn ISO weekday của các ngày gần. */
export function upcomingCalendar(today: string): Record<string, string> {
  return Object.fromEntries(Array.from({ length: CALENDAR_DAYS }, (_, i) => {
    const day = addDays(today, i);
    const weekday = isoWeekday(day);
    return [day, `${WEEKDAY_NAMES[weekday]} (${weekday})`];
  }));
}

type ReminderFields = { title: string; times: string[]; weekdays: number[]; startsOn: string; endsOn?: string | null };
export type ExistingReminder = ReminderFields & { id: string; kind: string; active: boolean; archivedAt: Date | null };
export type DoneMark = { reminderId: string; occurrenceDate: string; scheduledTime: string; completedAt: Date };
export type PlannerReminder = {
  title: string; kind: string; times: string[]; weekdays: number[]; startsOn: string; endsOn: string | null;
  /** Giờ đặt → giờ thường bấm xong; chỉ có khi thói quen đủ rõ. */
  usuallyDoneAt?: Record<string, string>;
};

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const toTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Trung vị giờ bấm xong; null khi ít mẫu, thất thường hoặc gần đúng giờ đặt. */
export function usualDoneTime(scheduled: string, doneMinutes: number[]): string | null {
  if (doneMinutes.length < HABIT_RULES.minSamples) return null;
  const sorted = [...doneMinutes].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.floor(q * (sorted.length - 1))]!;
  if (at(0.75) - at(0.25) > HABIT_RULES.maxSpreadMinutes) return null;
  const median = at(0.5);
  return Math.abs(median - toMinutes(scheduled)) < HABIT_RULES.minShiftMinutes ? null : toTime(median);
}

export function buildPlannerReminders(reminders: ExistingReminder[], marks: DoneMark[], today: string, timezone: string): PlannerReminder[] {
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const done = new Map<string, number[]>();
  for (const mark of marks) {
    // Bấm bù vào hôm khác không nói lên giờ làm.
    if (localDateKey(mark.completedAt, timezone) !== mark.occurrenceDate) continue;
    const key = `${mark.reminderId}|${mark.scheduledTime}`;
    done.set(key, [...(done.get(key) ?? []), toMinutes(clock.format(mark.completedAt))]);
  }
  return reminders
    .filter((r) => r.active && !r.archivedAt && (!r.endsOn || r.endsOn >= today))
    .slice(0, MAX_REMINDERS)
    .map((r) => {
      const habits = r.times.flatMap((time) => {
        const usual = usualDoneTime(time, done.get(`${r.id}|${time}`) ?? []);
        return usual ? [[time, usual] as const] : [];
      });
      return {
        title: r.title, kind: r.kind, times: r.times, weekdays: r.weekdays, startsOn: r.startsOn, endsOn: r.endsOn ?? null,
        ...(habits.length ? { usuallyDoneAt: Object.fromEntries(habits) } : {}),
      };
    });
}

/** Lịch đang có đã nhắc đủ mọi lần của lịch mới, cùng tên việc. Kiểm ở server nên không phụ thuộc model. */
export function findCoveringReminder<T extends ReminderFields & { active: boolean }>(existing: T[], wanted: ReminderFields): T | null {
  const title = normalizeQuestion(wanted.title);
  return existing.find((r) => r.active && normalizeQuestion(r.title) === title
    && wanted.times.every((time) => r.times.includes(time))
    && wanted.weekdays.every((day) => r.weekdays.includes(day))
    && r.startsOn <= wanted.startsOn
    && (!r.endsOn || (!!wanted.endsOn && wanted.endsOn <= r.endsOn))) ?? null;
}

@Injectable()
export class PlannerContextService {
  constructor(@Inject(DB) private readonly db: AppDb) {}

  /** Không kiểm quyền; planner đã kiểm chủ hồ sơ trước khi gọi. */
  async reminders(subjectId: string, timezone: string, now: Date): Promise<PlannerReminder[]> {
    const today = localDateKey(now, timezone);
    const rows = await this.db.select().from(careReminders)
      .where(and(eq(careReminders.subjectId, subjectId), eq(careReminders.active, true), isNull(careReminders.archivedAt)))
      .orderBy(careReminders.createdAt, careReminders.id);
    if (!rows.length) return [];
    const marks = await this.db.select({
      reminderId: careReminderCompletions.reminderId, occurrenceDate: careReminderCompletions.occurrenceDate,
      scheduledTime: careReminderCompletions.scheduledTime, completedAt: careReminderCompletions.completedAt,
    }).from(careReminderCompletions).where(and(
      eq(careReminderCompletions.subjectId, subjectId), eq(careReminderCompletions.status, 'done'),
      inArray(careReminderCompletions.reminderId, rows.map((r) => r.id)),
      gte(careReminderCompletions.occurrenceDate, addDays(today, -HABIT_RULES.days)),
    ));
    return buildPlannerReminders(rows, marks, today, timezone);
  }
}
