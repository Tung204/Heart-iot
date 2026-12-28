import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type {
  CareAdherence,
  CareAdherenceDay,
  CareAdherenceReminder,
} from '@heart-iot/contracts/reminders';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { PageLoader } from '../../components/PageLoader';
import { StatusPill } from '../../components/StatusPill';
import { getApiErrorMessage, isApiError } from '../../lib/api';
import { queryKeys } from '../../lib/query';
import { fetchCareAdherence } from './api';

type AdherenceRange = 7 | 30;

const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

/** Thứ theo ngày lịch `YYYY-MM-DD`; dùng UTC để không lệch ngày theo múi giờ máy. */
function weekdayShort(day: string): string {
  const [year, month, date] = day.split('-').map((value) => Number(value));
  if (!year || !month || !date) return '';
  return WEEKDAY_SHORT[new Date(Date.UTC(year, month - 1, date)).getUTCDay()] ?? '';
}

/** `DD/MM` từ ngày lịch; không dùng Date để tránh đổi ngày theo múi giờ. */
function shortDay(day: string): string {
  const [, month, date] = day.split('-');
  return month && date ? `${date}/${month}` : day;
}

function isForbiddenError(error: unknown): boolean {
  return isApiError(error) && (error.status === 403 || error.code === 'FORBIDDEN');
}

function DayCell({ day }: { day: CareAdherenceDay }) {
  const empty = day.scheduled === 0;
  return (
    <li className={`care-adherence__day${empty ? ' care-adherence__day--empty' : ''}`}>
      <p className="care-adherence__day-head">
        {weekdayShort(day.date)} <span>{shortDay(day.date)}</span>
      </p>
      {empty ? (
        <>
          <p className="care-adherence__day-count">—</p>
          <p className="care-adherence__day-detail">Không có lịch</p>
        </>
      ) : (
        <>
          <span className="care-adherence__bar" aria-hidden="true">
            <span className="is-done" style={{ flexGrow: day.done }} />
            <span className="is-skipped" style={{ flexGrow: day.skipped }} />
            <span style={{ flexGrow: day.pending }} />
          </span>
          <p className="care-adherence__day-count">
            {day.done}/{day.scheduled}
          </p>
          <p className="visually-hidden">
            đã làm. Bỏ qua {day.skipped}, chưa đánh dấu {day.pending}
          </p>
        </>
      )}
    </li>
  );
}

type WeekGroup = {
  from: string;
  to: string;
  scheduled: number;
  done: number;
  skipped: number;
  pending: number;
};

/** Chia 30 ngày thành các nhóm 7 ngày liên tiếp (nhóm cuối có thể thiếu ngày). */
function groupWeeks(series: readonly CareAdherenceDay[]): WeekGroup[] {
  const groups: WeekGroup[] = [];
  for (let start = 0; start < series.length; start += 7) {
    const chunk = series.slice(start, start + 7);
    const first = chunk[0];
    const last = chunk[chunk.length - 1];
    if (!first || !last) continue;
    groups.push(
      chunk.reduce<WeekGroup>(
        (group, day) => ({
          ...group,
          scheduled: group.scheduled + day.scheduled,
          done: group.done + day.done,
          skipped: group.skipped + day.skipped,
          pending: group.pending + day.pending,
        }),
        {
          from: first.date,
          to: last.date,
          scheduled: 0,
          done: 0,
          skipped: 0,
          pending: 0,
        },
      ),
    );
  }
  return groups;
}

function ReminderCard({ reminder }: { reminder: CareAdherenceReminder }) {
  return (
    <li className="care-adherence__reminder">
      <div className="care-adherence__reminder-head">
        <h3 className="care-adherence__reminder-title">{reminder.title}</h3>
        {reminder.archived ? (
          <StatusPill tone="neutral">Đã xoá</StatusPill>
        ) : reminder.active ? null : (
          <StatusPill tone="neutral">Đang tắt</StatusPill>
        )}
      </div>
      <p className="care-adherence__reminder-totals">
        {reminder.done}/{reminder.scheduled} đã làm
        {reminder.skipped ? `, bỏ qua ${reminder.skipped}` : ''}
      </p>
    </li>
  );
}

function AdherenceBody({ data }: { data: CareAdherence }) {
  if (data.totals.scheduled === 0) {
    return (
      <EmptyState
        headingLevel={3}
        title="Chưa có việc nào"
        description="Đặt lịch nhắc để xem mỗi ngày làm được bao nhiêu việc."
      />
    );
  }

  return (
    <>
      <p className="care-adherence__totals">
        <strong>
          {data.totals.done}/{data.totals.scheduled}
        </strong>{' '}
        việc đã làm
      </p>

      {data.days === 7 ? (
        <ul className="care-adherence__days" aria-label="Từng ngày trong 7 ngày">
          {data.series.map((day) => (
            <DayCell key={day.date} day={day} />
          ))}
          <li className="care-adherence__key" aria-hidden="true">
            <span>
              <i className="is-done" /> Đã làm
            </span>
            <span>
              <i className="is-skipped" /> Bỏ qua
            </span>
            <span>
              <i /> Chưa đánh dấu
            </span>
          </li>
        </ul>
      ) : (
        <ul className="care-adherence__weeks" aria-label="Từng tuần trong 30 ngày">
          {groupWeeks(data.series).map((group, index) => (
            <li key={group.from} className="care-adherence__week">
              <p className="care-adherence__week-label">
                Tuần {index + 1} · {shortDay(group.from)}–{shortDay(group.to)}
              </p>
              <p className="care-adherence__week-totals">
                {group.scheduled === 0
                  ? 'Không có lịch'
                  : `${group.done}/${group.scheduled} đã làm${group.skipped ? `, bỏ qua ${group.skipped}` : ''}`}
              </p>
            </li>
          ))}
        </ul>
      )}

      {data.reminders.length > 0 ? (
        <details className="care-adherence__more">
          <summary>Xem từng việc</summary>
          <ul className="care-adherence__reminders" aria-label="Tổng hợp theo lịch nhắc">
            {data.reminders.map((reminder) => (
              <ReminderCard key={reminder.reminderId} reminder={reminder} />
            ))}
          </ul>
          <p className="care-adherence__explain">Chưa đánh dấu không có nghĩa là chưa làm.</p>
        </details>
      ) : null}
    </>
  );
}

/**
 * Tổng hợp tuân thủ 7/30 ngày (V9.1) — chỉ đọc.
 *
 * Quyền do server quyết định; component chỉ được gắn khi `canViewMeasurements`.
 * "Chưa ghi nhận" không bị gọi là "quên" hay "không làm"; hai tỉ lệ tách biệt,
 * `null` hiển thị "—" thay vì 0%.
 */
export function CareAdherenceSection({
  subjectId,
  isOwner,
  onCreate,
}: {
  subjectId: string;
  isOwner: boolean;
  onCreate: () => void;
}) {
  const [days, setDays] = useState<AdherenceRange>(7);
  const query = useQuery({
    queryKey: queryKeys.careAdherence(subjectId, days),
    queryFn: ({ signal }) => fetchCareAdherence(subjectId, days, signal),
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  });

  const busy = query.isFetching;
  const forbidden = query.isError && isForbiddenError(query.error);

  return (
    <section
      className="panel care-section care-adherence"
      aria-labelledby="care-adherence-heading"
      aria-busy={busy}
    >
      <div className="care-section__head care-adherence__head">
        <div>
          <h2 id="care-adherence-heading" className="care-section__title">
            {days} ngày qua
          </h2>
        </div>
        <div
          className="segments care-adherence__ranges"
          role="group"
          aria-label="Khoảng thời gian tổng hợp"
        >
          <button
            type="button"
            className={`segments__item${days === 7 ? ' is-active' : ''}`}
            aria-pressed={days === 7}
            onClick={() => setDays(7)}
          >
            7 ngày
          </button>
          <button
            type="button"
            className={`segments__item${days === 30 ? ' is-active' : ''}`}
            aria-pressed={days === 30}
            onClick={() => setDays(30)}
          >
            30 ngày
          </button>
        </div>
      </div>

      {query.isPending ? (
        <PageLoader label="Đang tải tổng hợp chăm sóc…" />
      ) : forbidden ? (
        <EmptyState
          headingLevel={3}
          title="Bạn chưa được xem phần này"
          description="Người quản lý cần cho bạn xem số đo."
        />
      ) : query.isError ? (
        <ErrorState
          headingLevel={3}
          title="Không tải được tổng hợp chăm sóc"
          message={getApiErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : query.data ? (
        <>
          <AdherenceBody data={query.data} />
          {query.data.totals.scheduled === 0 && isOwner ? (
            <div className="care-adherence__empty-action">
              <Button onClick={onCreate}>Tạo lịch nhắc</Button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
