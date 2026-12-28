import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { SubjectSummary } from '@heart-iot/contracts/subjects';
import { Alert } from '../../components/Alert';
import { getApiErrorMessage } from '../../lib/api';
import { queryKeys } from '../../lib/query';
import { useMinuteTick } from '../../lib/useMinuteTick';
import { fetchTodayReminders } from './api';
import { OccurrenceRow } from './OccurrenceRow';
import { isEvening, lastNightDate, occurrenceTiming } from './timing';
import { useReminderCompletion } from './useReminderCompletion';
import './care.css';

/**
 * Việc buổi tối hôm qua chưa ai đánh dấu, hiện tới trưa. Danh sách hôm nay sang trang lúc nửa đêm,
 * nên không có khung này thì liều 22:00 bị quên sẽ biến mất trước khi kịp báo quá giờ.
 * Người mới được mời không xem được hôm qua (403) thì không hiện gì.
 */
export function LastNight({ subject }: { subject: SubjectSummary }) {
  const now = useMinuteTick();
  const date = lastNightDate(subject.timezone, now);
  const canView = subject.role === 'owner' || subject.permissions.canViewMeasurements !== false;
  const day = useQuery({
    queryKey: queryKeys.remindersOn(subject.id, date ?? ''),
    queryFn: ({ signal }) => fetchTodayReminders(subject.id, signal, date!),
    enabled: canView && date !== null,
    staleTime: 15_000,
  });
  const completion = useReminderCompletion(subject.id);
  // Việc đã thấy còn thiếu thì giữ lại sau khi đánh dấu, để bấm nhầm còn hoàn tác được.
  const seen = useRef(new Set<string>());

  if (!day.data || date === null) return null;
  const items = day.data.items.filter((item) => {
    if (!isEvening(item.time)) return false;
    const key = `${date}|${item.reminder.id}|${item.time}`;
    if (item.status === 'pending') seen.current.add(key);
    return seen.current.has(key);
  });
  if (items.length === 0) return null;
  const forgottenMedication = items.some(
    (item) => item.status === 'pending' && item.reminder.kind === 'medication',
  );

  return (
    <section className="panel care-last-night" aria-labelledby="care-last-night-heading">
      <h2 id="care-last-night-heading" className="panel__title">
        Tối qua chưa đánh dấu
      </h2>
      <ul className="care-today-list">
        {items.map((occurrence) => (
          <OccurrenceRow
            key={`${occurrence.reminder.id}-${occurrence.time}`}
            occurrence={occurrence}
            date={date}
            timing={occurrenceTiming(occurrence, date, subject.timezone, now)}
            completion={completion}
          />
        ))}
      </ul>
      {forgottenMedication ? (
        <p className="care-muted">Nếu quên uống, đừng uống gấp đôi. Hỏi bác sĩ hoặc dược sĩ.</p>
      ) : null}
      {completion.error ? (
        <Alert tone="error" title="Chưa cập nhật được đánh dấu">
          {getApiErrorMessage(completion.error)}
        </Alert>
      ) : null}
    </section>
  );
}
