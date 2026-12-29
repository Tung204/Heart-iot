import type { ReminderOccurrence } from '@heart-iot/contracts/reminders';
import { Button } from '../../components/Button';
import { formatDateTime } from '../../lib/format';
import { REMINDER_STATUS_LABELS } from './api';
import { TimingPill } from './TimingPill';
import type { OccurrenceTiming } from './timing';
import type { useReminderCompletion } from './useReminderCompletion';

function completionLine(occurrence: ReminderOccurrence): string {
  const completion = occurrence.completion;
  if (!completion) return '';
  const who = completion.completedBy?.displayName ?? 'Không xác định tài khoản';
  return `${REMINDER_STATUS_LABELS[completion.status]} lúc ${formatDateTime(completion.completedAt)} · ${who}`;
}

/** Một việc của một ngày: giờ, tên, nhãn quá giờ và nút đánh dấu. Đánh dấu xong hàng vẫn đứng yên. */
export function OccurrenceRow({
  occurrence,
  date,
  timing,
  completion,
}: {
  occurrence: ReminderOccurrence;
  date: string;
  timing: OccurrenceTiming;
  completion: ReturnType<typeof useReminderCompletion>;
}) {
  const { reminder, time } = occurrence;
  const busy = completion.isPending(reminder.id, date, time);
  return (
    <li className="care-today-item">
      <div className="care-today-item__main">
        <p className="care-today-item__time">{time}</p>
        <div className="care-today-item__body">
          <p className="care-today-item__title">{reminder.title}</p>
          <TimingPill timing={timing} />
          {reminder.note ? <p className="care-today-item__meta">{reminder.note}</p> : null}
          {occurrence.completion ? (
            <p className="care-today-item__status">{completionLine(occurrence)}</p>
          ) : null}
        </div>
      </div>
      <div className="care-today-item__actions">
        {occurrence.status === 'pending' ? (
          <>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => completion.complete(reminder, date, time)}
            >
              Đã làm
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => completion.skip(reminder, date, time)}
            >
              Bỏ qua
            </Button>
          </>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            className="care-undo"
            disabled={busy}
            onClick={() => completion.undo(reminder.id, date, time)}
          >
            Hoàn tác
          </Button>
        )}
      </div>
    </li>
  );
}
