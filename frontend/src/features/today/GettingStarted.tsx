import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { SubjectSummary } from '@heart-iot/contracts/subjects';
import { queryKeys } from '../../lib/query';
import { fetchReminders } from '../care/api';
import { useEmergencyContacts } from '../contacts/useEmergencyContacts';
import { fetchCareLinks } from '../share/api';

/**
 * Người mới thêm, vòng đeo chưa gửi gì: thay biểu đồ trống bằng các bước chuẩn bị, bước xong thì đánh dấu.
 * Mục nào chưa tải được thì coi như chưa xong; bấm vào vẫn mở đúng chỗ.
 */
export function GettingStarted({ subject, hasDevice }: { subject: SubjectSummary; hasDevice: boolean }) {
  const contacts = useEmergencyContacts(subject.id, { enabled: true });
  const reminders = useQuery({
    queryKey: queryKeys.reminders(subject.id),
    queryFn: ({ signal }) => fetchReminders(subject.id, signal),
    staleTime: 15_000,
  });
  const links = useQuery({
    queryKey: queryKeys.subjectCareLinks(subject.id),
    queryFn: ({ signal }) => fetchCareLinks(subject.id, signal),
    staleTime: 15_000,
  });

  const steps = [
    {
      title: 'Kết nối vòng đeo',
      note: hasDevice ? 'Đã gắn, chờ số đo đầu tiên' : 'Quét mã QR trên vòng',
      to: '/app/devices',
      done: hasDevice,
    },
    {
      title: 'Thêm liên hệ khẩn cấp',
      note: 'Số để gọi ngay khi có cảnh báo',
      to: `/app/subjects/${subject.id}/share`,
      done: (contacts.data?.items.length ?? 0) > 0,
    },
    {
      title: 'Đặt lịch nhắc',
      note: 'Uống thuốc, đo huyết áp, đi bộ',
      to: '/app/care',
      done: (reminders.data?.items.length ?? 0) > 0,
    },
    {
      title: 'Mời người nhà cùng xem',
      note: 'Cùng nhận cảnh báo',
      to: `/app/subjects/${subject.id}/share`,
      done: links.data?.items.some((link) => link.status === 'active') ?? false,
    },
  ];

  return (
    <section className="panel today-start" aria-labelledby="today-start-heading">
      <div className="panel__head">
        <h2 id="today-start-heading" className="panel__title">
          Bắt đầu với {subject.displayName}
        </h2>
        <span className="panel__note">
          {steps.filter((step) => step.done).length}/{steps.length} xong
        </span>
      </div>
      <ol className="today-start__list">
        {steps.map((step, index) => (
          <li key={step.title}>
            <Link to={step.to} className={`today-start__step${step.done ? ' is-done' : ''}`}>
              <span className="today-start__mark" aria-hidden="true">
                {step.done ? '✓' : index + 1}
              </span>
              <span className="today-start__text">
                <strong>{step.title}</strong>
                <small>{step.done && !step.note.startsWith('Đã') ? 'Đã xong' : step.note}</small>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
