import { StatusPill } from '../../components/StatusPill';
import type { OccurrenceTiming } from './timing';

/** Nhãn cạnh việc chưa đánh dấu: tới giờ thì nhẹ, quá mốc mới tô màu. */
export function TimingPill({ timing }: { timing: OccurrenceTiming }) {
  if (timing === null) return null;
  return timing === 'overdue' ? (
    <StatusPill tone="warning">Quá giờ</StatusPill>
  ) : (
    <StatusPill tone="neutral">Đến giờ</StatusPill>
  );
}
