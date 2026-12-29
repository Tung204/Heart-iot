import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useSearchParams } from 'react-router-dom';
import type { AssistantAnswer, AssistantConversation } from '@heart-iot/contracts/assistant';
import { Button, ButtonLink } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { GuideCard } from '../../components/GuideCard';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { PageLoader } from '../../components/PageLoader';
import { StatusPill } from '../../components/StatusPill';
import { useActiveSubject } from '../subjects/selection';
import { useSubjects } from '../subjects/useSubjects';
import { fetchMeasurementSeries } from '../history/api';
import { MeasurementChart } from '../../components/MeasurementChart';
import { getApiErrorMessage } from '../../lib/api';
import { assistantActionKeys, fetchConversation } from './api';
import { AssistantChat } from './AssistantChat';
import { ConversationList } from './ConversationList';
import { wantsHeartChart } from './intent';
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

/** Biểu đồ của đúng khoảng được hỏi. Tải lỗi hoặc không có số đo thì chỉ còn câu trả lời. */
function AnswerChart({ subjectId, from, to }: { subjectId: string; from: string; to: string }) {
  const series = useQuery({
    queryKey: ['subjects', subjectId, 'assistant', 'series', from, to],
    queryFn: ({ signal }) => fetchMeasurementSeries(subjectId, { from, to }, signal),
    staleTime: 5 * 60_000,
  });
  const range = useMemo(() => ({ from, to }), [from, to]);
  if (!series.data || series.data.points.length === 0) return null;
  return (
    <MeasurementChart
      points={series.data.points}
      bucketSeconds={series.data.bucketSeconds}
      gaps={series.data.gaps}
      range={range}
    />
  );
}

function AnswerView({ subjectId, question, answer }: { subjectId: string; question: string; answer: AssistantAnswer }) {
  const { period, guide } = answer;
  if (guide) {
    return (
      <div className="chat-msg chat-msg--assistant">
        <GuideCard guide={guide} />
      </div>
    );
  }
  return (
    <div className="chat-msg chat-msg--assistant">
      <p className="chat-msg__text">{answer.answer}</p>
      {period && wantsHeartChart(question) ? <AnswerChart subjectId={subjectId} from={period.from} to={period.to} /> : null}
      <p className="chat-msg__source">
        <ProviderBadge status={answer.status} provider={answer.provider} />
        {answer.dataQuality?.synthetic ? <StatusPill tone="sand">Dữ liệu mô phỏng</StatusPill> : null}
        {period ? <span>Số liệu {period.label}</span> : null}
      </p>
    </div>
  );
}

/** Mở một cuộc cũ rồi mới dựng khung chat, để tin nhắn cũ có ngay từ đầu. */
function SavedConversation({
  subjectId,
  conversationId,
  onNew,
  children,
}: {
  subjectId: string;
  conversationId: string;
  onNew: () => void;
  children: (saved: AssistantConversation) => ReactNode;
}) {
  const conversation = useQuery({
    queryKey: assistantActionKeys.conversation(subjectId, conversationId),
    queryFn: ({ signal }) => fetchConversation(subjectId, conversationId, signal),
    // Đang mở thì khung chat giữ tin mới; lần mở sau phải lấy lại từ máy chủ.
    staleTime: Infinity,
    gcTime: 0,
  });
  if (conversation.isPending) return <section className="chat"><PageLoader label="Đang mở cuộc trò chuyện…" /></section>;
  if (conversation.isError) {
    return (
      <section className="chat">
        <EmptyState
          art="bell"
          title="Không mở được cuộc trò chuyện này"
          description={getApiErrorMessage(conversation.error)}
          action={<Button onClick={onNew}>Bắt đầu cuộc mới</Button>}
        />
      </section>
    );
  }
  return children(conversation.data);
}

/**
 * `/app/assistant` — một khung trò chuyện để hỏi số liệu và đặt lịch nhắc, cạnh các cuộc đã lưu.
 * `?q=` điền sẵn câu; chỉ tự gửi khi người dùng chạm câu hỏi ở trang khác trong ứng dụng
 * (state của router), đường dẫn từ ngoài không gửi thay được. Trợ lý không đóng cảnh báo.
 * `?c=` là cuộc đang mở, nên tải lại trang vẫn ở đúng cuộc đó.
 */
export function AssistantPage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const subjects = useSubjects();
  const subject = useActiveSubject(subjects.data);
  const subjectId = subject?.id ?? null;
  const [initial, setInitial] = useState(() => ({
    text: (params.get('q') ?? '').slice(0, 500),
    send: (location.state as { send?: unknown } | null)?.send === true,
  }));
  /** Đã gửi thì quên luôn câu đó: khung chat có dựng lại cũng không gửi lần hai. */
  const clearQuery = useCallback(() => {
    setInitial({ text: '', send: false });
    setParams({}, { replace: true });
  }, [setParams]);

  const openId = params.get('c');
  /**
   * Mã của cuộc mới có sẵn từ lúc mở khung, trước khi hỏi câu nào. Khi `?c=` thành đúng mã này thì vẫn là
   * khung đang mở: không tải lại, không dựng lại (dựng lại từng làm một câu bị gửi nhiều lần).
   */
  const [liveId, setLiveId] = useState(() => crypto.randomUUID() as string);
  const [historyOpen, setHistoryOpen] = useState(false);
  const savedId = openId !== null && openId !== liveId ? openId : null;

  const startNew = useCallback(() => {
    setLiveId(crypto.randomUUID());
    setInitial({ text: '', send: false });
    setHistoryOpen(false);
    setParams({});
  }, [setParams]);
  const openConversation = (id: string) => {
    setHistoryOpen(false);
    if (id === openId) return;
    setLiveId(crypto.randomUUID());
    setParams({ c: id });
  };
  const recorded = (id: string) => {
    if (openId !== id) setParams({ c: id }, { replace: true });
    if (subjectId) void queryClient.invalidateQueries({ queryKey: assistantActionKeys.conversations(subjectId), exact: true });
  };

  // Đổi người thì cuộc đang mở không còn đúng người.
  const lastSubject = useRef(subjectId);
  useEffect(() => {
    if (lastSubject.current && subjectId && lastSubject.current !== subjectId) startNew();
    lastSubject.current = subjectId;
  }, [subjectId, startNew]);

  const canViewMeasurements = subject ? subject.permissions.canViewMeasurements !== false : false;
  const canUseAi = subject ? subject.role === 'owner' || subject.permissions.canViewAi : false;
  const canSeeHistory = canUseAi && canViewMeasurements;

  const chat = (saved?: AssistantConversation) =>
    subject ? (
      <AssistantChat
        key={`${subject.id}:${subject.role}:${canUseAi}:${canViewMeasurements}:${saved?.id ?? liveId}`}
        subjectId={subject.id}
        displayName={subject.displayName}
        timezone={subject.timezone}
        owner={subject.role === 'owner'}
        canUseAi={canUseAi}
        canViewMeasurements={canViewMeasurements}
        initialText={saved ? '' : initial.text}
        sendNow={!saved && initial.send}
        onSentNow={clearQuery}
        conversationId={saved?.id ?? liveId}
        saved={saved}
        onRecorded={recorded}
        renderAnswer={(answer, question) => (
          <AnswerView subjectId={subject.id} question={question} answer={answer} />
        )}
      />
    ) : null;

  const history = subject && canSeeHistory ? (
    <ConversationList
      subjectId={subject.id}
      timezone={subject.timezone}
      currentId={openId}
      onOpen={openConversation}
      onNew={startNew}
    />
  ) : null;

  return (
    <div className="assistant-page">
      <PageHeader
        title="Trợ lý"
        actions={
          history ? (
            <Button variant="secondary" className="assistant-page__history" onClick={() => setHistoryOpen(true)}>
              Lịch sử
            </Button>
          ) : null
        }
      />
      {historyOpen && history ? (
        <Dialog title="Lịch sử trò chuyện" onClose={() => setHistoryOpen(false)}>
          {history}
        </Dialog>
      ) : null}
      {subjects.isPending ? (
        <PageLoader label="Đang tải…" />
      ) : subjects.isError ? null /* Dòng hồ sơ của khung đã báo lỗi và có nút thử lại. */ : !subject ? (
        <EmptyState
          art="user"
          title="Chưa có ai để hỏi"
          description="Thêm người cần theo dõi trước."
          action={<ButtonLink to="/app/subjects">Thêm người</ButtonLink>}
        />
      ) : (
        <div className="assistant-page__body">
          {history ? (
            <aside className="panel assistant-side" aria-label="Lịch sử trò chuyện">
              {history}
            </aside>
          ) : null}
          {savedId && canSeeHistory ? (
            <SavedConversation key={savedId} subjectId={subject.id} conversationId={savedId} onNew={startNew}>
              {chat}
            </SavedConversation>
          ) : (
            chat()
          )}
        </div>
      )}
    </div>
  );
}
