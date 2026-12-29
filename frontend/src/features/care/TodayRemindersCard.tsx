import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { SubjectSummary } from '@heart-iot/contracts/subjects';
import { Button } from '../../components/Button';
import { getApiErrorMessage } from '../../lib/api';
import { queryKeys } from '../../lib/query';
import { useMinuteTick } from '../../lib/useMinuteTick';
import { fetchTodayReminders } from './api';
import { TimingPill } from './TimingPill';
import { occurrenceTiming } from './timing';
import { useReminderCompletion } from './useReminderCompletion';
import './care.css';

const MAX_PREVIEW = 3;

/**
 * Thẻ "Nhắc hôm nay" trên Hôm nay — chỉ là lối vào nhanh, không phải nav mới.
 *
 * - Chỉ render khi có occurrence thật và người xem có quyền xem số đo
 *   (owner hoặc `canViewMeasurements`). Thiếu quyền/không có dữ liệu/lỗi tải
 *   thì không render thẻ và không gọi API bị cấm.
 * - Tối đa 3 việc còn chưa đánh dấu + link "Xem tất cả" sang `/app/care`.
 * - Việc vừa đánh dấu đứng yên tại chỗ kèm Hoàn tác: nếu biến mất, việc kế tiếp trồi lên
 *   đúng chỗ ngón tay và chạm đúp sẽ đánh dấu nhầm.
 * - Đánh dấu "Đã thực hiện" tại chỗ dùng chung hook optimistic với trang Nhắc
 *   chăm sóc (cùng query key nên trạng thái đồng bộ giữa hai nơi).
 */
export function TodayRemindersCard({ subject }: { subject: SubjectSummary }) {
  const canView =
    subject.role === 'owner' || subject.permissions.canViewMeasurements !== false;

  const day = useQuery({
    queryKey: queryKeys.remindersToday(subject.id),
    queryFn: ({ signal }) => fetchTodayReminders(subject.id, signal),
    enabled: canView,
    staleTime: 15_000,
  });

  const completion = useReminderCompletion(subject.id);
  const now = useMinuteTick();
  // Việc đánh dấu trong lần mở trang này; khóa gồm mã lịch nên đổi người không lẫn.
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());
  const items = day.data?.items ?? [];
  if (!canView || day.isPending || day.isError || items.length === 0) return null;

  const keyOf = (item: (typeof items)[number]) => `${day.data.date}|${item.reminder.id}|${item.time}`;
  const pending = items.filter((item) => item.status === 'pending');
  const shownPending = pending.slice(0, MAX_PREVIEW);
  const preview = items.filter((item) =>
    item.status === 'pending' ? shownPending.includes(item) : marked.has(keyOf(item)),
  );
  const hidden = pending.slice(MAX_PREVIEW);
  const hiddenOverdue = hidden.filter(
    (item) => occurrenceTiming(item, day.data.date, subject.timezone, now) === 'overdue',
  ).length;

  return (
    <section className="panel care-today-card" aria-labelledby="today-care-heading">
      <div className="panel__head">
        <h2 id="today-care-heading" className="panel__title">
          Việc hôm nay
        </h2>
        <span className="care-today-card__count">
          {items.filter((item) => item.status === 'done').length}/{items.length} đã làm
        </span>
      </div>

      {pending.length === 0 ? (
        <p className="care-today-card__empty">
          Đã đánh dấu hết việc hôm nay.
        </p>
      ) : null}
      {preview.length === 0 ? null : (
        <ul className="care-today-card__list">
          {preview.map((occurrence) => {
            const busy = completion.isPending(occurrence.reminder.id, day.data.date, occurrence.time);
            return (
              <li
                key={`${occurrence.reminder.id}-${occurrence.time}`}
                className="care-today-card__item"
              >
                <p className="care-today-card__time">{occurrence.time}</p>
                <div className="care-today-card__name">
                  <p>{occurrence.reminder.title}</p>
                  {occurrence.status === 'pending' ? (
                    <TimingPill
                      timing={occurrenceTiming(occurrence, day.data.date, subject.timezone, now)}
                    />
                  ) : (
                    <p className="care-today-card__done">
                      {occurrence.status === 'done' ? 'Đã làm' : 'Bỏ qua'}
                    </p>
                  )}
                </div>
                {occurrence.status === 'pending' ? (
                  <Button
                    key="done"
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setMarked((previous) => new Set(previous).add(keyOf(occurrence)));
                      completion.complete(occurrence.reminder, day.data.date, occurrence.time);
                    }}
                    aria-label={`Đã làm ${occurrence.reminder.title} lúc ${occurrence.time}`}
                  >
                    Đã làm
                  </Button>
                ) : (
                  <Button
                    key="undo"
                    size="sm"
                    variant="subtle"
                    className="care-undo"
                    disabled={busy}
                    onClick={() =>
                      completion.undo(occurrence.reminder.id, day.data.date, occurrence.time)
                    }
                    aria-label={`Hoàn tác ${occurrence.reminder.title} lúc ${occurrence.time}`}
                  >
                    Hoàn tác
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {hidden.length > 0 ? (
        <p className="care-today-card__more">
          Còn {hidden.length} việc khác{hiddenOverdue > 0 ? `, ${hiddenOverdue} việc quá giờ` : ''}.
        </p>
      ) : null}

      {completion.error ? (
        <p className="care-today-card__error" role="alert">
          {getApiErrorMessage(completion.error, 'Chưa đánh dấu được việc này.')}
        </p>
      ) : null}
      <Link className="panel__link panel__foot" to="/app/care">
        Mở lịch nhắc
      </Link>
    </section>
  );
}
