import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../lib/query';
import { fetchReminders } from '../care/api';
import { formatWeekdays } from '../care/labels';
import { useSearchParams } from 'react-router-dom';
import type { AssistantAnswer } from '@heart-iot/contracts/assistant';
import { ButtonLink } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { PageLoader } from '../../components/PageLoader';
import { StatusPill } from '../../components/StatusPill';
import { useActiveSubject } from '../subjects/selection';
import { useSubjects } from '../subjects/useSubjects';
import { AssistantConversation } from './AssistantConversation';
import '../../styles/assistant.css';

/**
 * Badge nguồn trả lời — chữ là tín hiệu chính, màu chỉ hỗ trợ.
 * status=degraded hoặc provider=template → bản theo mẫu xác định, không qua mô hình AI.
 */
export function ProviderBadge({ status, provider }: { status: 'ready' | 'degraded'; provider: string }) {
  const degraded = status === 'degraded' || provider === 'template';
  return degraded ? (
    <StatusPill tone="sand">Lấy thẳng từ số liệu</StatusPill>
  ) : (
    <StatusPill tone="teal">AI</StatusPill>
  );
}

function AnswerView({ answer }: { answer: AssistantAnswer }) {
  return (
    <div className="today-msg today-msg--assistant">
      <div className="today-msg__head">
        <p className="today-msg__label">Trợ lý</p>
        <ProviderBadge status={answer.status} provider={answer.provider} />
        {answer.dataQuality?.synthetic ? (
          <StatusPill tone="sand">Dữ liệu mô phỏng</StatusPill>
        ) : null}
      </div>
      <p className="today-answer__text">{answer.answer}</p>
      <p className="today-msg__disclaimer">
        {answer.period ? `Dữ liệu ${answer.period.label}. ` : ''}
        {answer.disclaimer}
      </p>
    </div>
  );
}

/** Lịch đang bật, đặt cạnh ô nhập để khỏi đặt trùng. Tải lỗi thì ẩn, không chặn trợ lý. */
function CurrentSchedules({ subjectId }: { subjectId: string }) {
  const reminders = useQuery({
    queryKey: queryKeys.reminders(subjectId),
    queryFn: ({ signal }) => fetchReminders(subjectId, signal),
    staleTime: 15_000,
  });
  const items = reminders.data?.items.filter((item) => item.active) ?? [];
  if (!reminders.data) return null;
  return (
    <section className="panel" aria-labelledby="assistant-schedules-heading">
      <h2 id="assistant-schedules-heading" className="panel__title">
        Lịch đang có
      </h2>
      {items.length === 0 ? (
        <p className="panel__note">Chưa có lịch nào.</p>
      ) : (
        <ul className="assistant-side__list">
          {items.map((item) => (
            <li key={item.id}>
              <strong>{item.times.join(' ')}</strong>
              <span>
                {item.title}
                <small>{formatWeekdays(item.weekdays)}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * `/app/assistant` — đặt lịch nhắc bằng lời và hỏi về dữ liệu của hồ sơ đang chọn.
 * `?q=` điền sẵn câu hỏi (không tự gửi). Trợ lý không xác nhận/đóng cảnh báo.
 */
export function AssistantPage() {
  const [params] = useSearchParams();
  const subjects = useSubjects();
  const subject = useActiveSubject(subjects.data);
  const question = (params.get('q') ?? '').slice(0, 500);

  const canViewMeasurements = subject ? subject.permissions.canViewMeasurements !== false : false;
  const canSeeSchedules = subject ? subject.role === 'owner' || canViewMeasurements : false;
  const canUseAi = subject ? subject.role === 'owner' || subject.permissions.canViewAi : false;

  return (
    <div className="assistant-page">
      <PageHeader
        title="Trợ lý"
        actions={
          canSeeSchedules ? (
            <ButtonLink variant="secondary" to="/app/care">
              Mở lịch nhắc
            </ButtonLink>
          ) : null
        }
      />
      {subjects.isPending ? (
        <PageLoader label="Đang tải…" />
      ) : subjects.isError ? null /* Dòng hồ sơ của khung đã báo lỗi và có nút thử lại. */ : !subject ? (
        <EmptyState
          title="Chưa có ai để hỏi"
          description="Thêm người cần theo dõi trước khi đặt lịch nhắc hoặc hỏi về dữ liệu."
          action={<ButtonLink to="/app/subjects">Thêm người</ButtonLink>}
        />
      ) : (
        <div className={canSeeSchedules ? 'columns' : undefined}>
        <AssistantConversation
          key={`${subject.id}:${subject.role}:${canUseAi}:${canViewMeasurements}:${question}`}
          subjectId={subject.id}
          displayName={subject.displayName}
          timezone={subject.timezone}
          owner={subject.role === 'owner'}
          canUseAi={canUseAi}
          canViewMeasurements={canViewMeasurements}
          initialQuestion={question}
          renderAnswer={(answer) => <AnswerView answer={answer} />}
        />
        {canSeeSchedules ? <CurrentSchedules subjectId={subject.id} /> : null}
        </div>
      )}
    </div>
  );
}
