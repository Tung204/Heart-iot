import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ASSISTANT_PLAN_MAX_TURNS, assistantAskSchema, assistantCommandRequestSchema, assistantDraftFromTextSchema,
  type AssistantAnswer, type AssistantCommandRequest, type AssistantCommandResponse, type AssistantConversation, type AssistantPlanTurn,
} from '@heart-iot/contracts/assistant';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { getApiErrorMessage, isApiError } from '../../lib/api';
import { useMe } from '../auth/useAuth';
import { formatDayKey } from '../../lib/format';
import { useReturnFocus } from '../../lib/useReturnFocus';
import { formatWeekdays } from '../care/labels';
import { RequestAccessLink } from '../share/RequestAccessLink';
import {
  askAssistant, assistantActionKeys, createReminderDraft, executeReminderCommand,
  fetchAssistantCapabilities, fetchAssistantDrafts, fetchReminderCommand, undoReminderCommand,
} from './api';
import { Composer } from './Composer';
import { detectIntent, PHOTO_PREFIX } from './intent';
import { commandRecoveryKey, readRecovery, removeRecovery, type Recovery } from './recovery';
import { ReminderDraftCard, type ReminderDraft } from './ReminderDraftCard';
import '../care/care.css';
import './assistant-actions.css';

type Message = { id: string; question: string } & (
  | { kind: 'answer'; answer: AssistantAnswer }
  | { kind: 'draft'; draft: ReminderDraft }
  | { kind: 'command'; response: AssistantCommandResponse }
);

/** Mở lại cuộc cũ: tin nhắn như lúc rời đi. */
function savedMessages(saved: AssistantConversation | undefined): Message[] {
  return (saved?.messages ?? []).map((item) =>
    item.kind === 'answer'
      ? { id: item.id, question: item.question, kind: 'answer', answer: item.answer }
      : { id: item.response.requestKey, question: item.question, kind: 'command', response: item.response });
}

/** Yêu cầu lịch còn nói dở ở cuối cuộc, để câu tiếp theo vẫn hiểu đang nói về lịch nào. */
function savedThread(saved: AssistantConversation | undefined): AssistantPlanTurn[] {
  const turns: AssistantPlanTurn[] = [];
  for (const item of [...(saved?.messages ?? [])].reverse()) {
    const reply = item.kind === 'command' ? item.response.plan?.result : undefined;
    if (item.kind !== 'command' || !reply || reply.status === 'unavailable'
      || !['proposal', 'clarification', 'unsupported'].includes(item.response.status)) break;
    turns.unshift({ text: item.question, reply });
  }
  return turns.slice(-ASSISTANT_PLAN_MAX_TURNS);
}

const denied = (error: unknown) => isApiError(error) && [401, 403, 404].includes(error.status);
const isForbidden = (error: unknown) =>
  isApiError(error) && (error.status === 403 || error.code === 'FORBIDDEN');
/** Nút đồng ý gửi đúng câu người dùng có thể tự gõ, nên đi cùng đường kiểm tra và gỡ lịch. */
const ACCEPT_PROPOSAL = 'Đồng ý, tạo lịch này.';

/** Chạm là gửi: chỉ gồm câu hỏi, không câu nào làm thay đổi dữ liệu. */
const QUESTIONS = [
  'Hôm nay thế nào?',
  'Đã uống thuốc chưa?',
  'Nhịp tim 7 ngày qua thế nào?',
  'Cách phòng ngã trong nhà',
];

function AnswerError({ error }: { error: unknown }) {
  if (isForbidden(error) && isApiError(error)) {
    // Server chưa có code riêng: chỉ dùng message để chọn lời giải thích.
    if (/origin|thao tác ghi/i.test(error.message)) {
      return <Alert tone="warning" title="Trình duyệt chặn thao tác gửi">{getApiErrorMessage(error)} Tải lại trang bằng đúng địa chỉ ứng dụng rồi thử lại.</Alert>;
    }
    if (/số đo|chia sẻ/i.test(error.message)) {
      return <Alert tone="info" title="Bạn chưa được xem số đo">Bạn chưa được xem số đo nên chưa thể hỏi trợ lý. <RequestAccessLink /></Alert>;
    }
    return <Alert tone="warning" title="Không gửi được câu hỏi">{getApiErrorMessage(error)}</Alert>;
  }
  if (isApiError(error) && (error.status === 429 || error.code === 'RATE_LIMITED')) {
    return <Alert tone="warning" title="Đã đạt giới hạn câu hỏi">{getApiErrorMessage(error)} Vui lòng thử lại sau vài phút.</Alert>;
  }
  return <Alert tone="error" title="Chưa gửi được">{getApiErrorMessage(error, error instanceof Error ? error.message : undefined)}</Alert>;
}

/**
 * Một cuộc trò chuyện cho cả hỏi số liệu và đặt lịch (FR-21). Câu nào đi đường nào do
 * `detectIntent` chọn; "đã tạo lịch" chỉ lấy từ máy chủ sau khi lưu.
 * Trang đặt `key` theo hồ sơ và quyền nên không giữ hội thoại qua lần đổi hồ sơ.
 */
export function AssistantChat({ subjectId, displayName, timezone, owner, canUseAi, canViewMeasurements, initialText = '', sendNow = false, onSentNow, conversationId, saved, onRecorded, renderAnswer }: {
  subjectId: string;
  displayName: string;
  timezone: string;
  owner: boolean;
  canUseAi: boolean;
  canViewMeasurements: boolean;
  initialText?: string;
  /** Câu hỏi chạm từ trang khác trong ứng dụng: gửi luôn. Không áp dụng cho câu đặt lịch. */
  sendNow?: boolean;
  onSentNow?: () => void;
  /** Mọi lượt trong khung này lưu vào cuộc có mã này. */
  conversationId: string;
  /** Cuộc cũ đang mở lại; bỏ trống là cuộc mới. */
  saved?: AssistantConversation;
  /** Máy chủ đã lưu một lượt vào cuộc này. */
  onRecorded?: (conversationId: string) => void;
  renderAnswer: (answer: AssistantAnswer, question: string) => ReactNode;
}) {
  const queryClient = useQueryClient();
  const me = useMe();
  const userId = me.data?.user.id;
  const storageKey = userId ? commandRecoveryKey(userId, subjectId, timezone) : null;
  const [text, setText] = useState(initialText);
  const [messages, setMessages] = useState<Message[]>(() => savedMessages(saved));
  /** Các lượt chưa thực hiện của yêu cầu lịch đang nói dở. */
  const [thread, setThread] = useState<AssistantPlanTurn[]>(() => savedThread(saved));
  const [sending, setSending] = useState<string | null>(null);
  const [validation, setValidation] = useState('');
  const [error, setError] = useState<unknown>(null);
  /** Lệnh đã gửi mà chưa biết kết quả: phải hỏi lại đúng mã đó, không tạo yêu cầu mới. */
  const [retry, setRetry] = useState<AssistantCommandRequest | null>(null);
  const [ready, setReady] = useState(!owner);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  /** Máy chủ đã từ chối câu hỏi: không gửi tiếp cho tới khi tải lại quyền. */
  const [askDenied, setAskDenied] = useState(false);
  /** AI không phản hồi: đặt lịch theo mẫu câu, không bị kẹt. */
  const [useTemplate, setUseTemplate] = useState(false);

  const mounted = useRef(false);
  const lock = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const draftKeys = useRef(new Map<string, string>());
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const returnFocus = useReturnFocus(inputRef, { preventScroll: true });
  const fileRef = useRef<HTMLInputElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  const capabilities = useQuery({
    queryKey: assistantActionKeys.capabilities(subjectId),
    queryFn: ({ signal }) => fetchAssistantCapabilities(subjectId, signal),
    enabled: owner,
    staleTime: 0,
  });
  const automatic = capabilities.data?.commands?.careReminderCreate === true && userId !== undefined && !useTemplate;
  const draftCapability = capabilities.data?.can.find((item) => item.id === 'care_reminder.create');
  const canDraft = owner && draftCapability?.available === true;
  const canSchedule = owner && !denied(capabilities.error) && (automatic || canDraft);
  const canAsk = canUseAi && canViewMeasurements && !askDenied;

  const drafts = useQuery({
    queryKey: assistantActionKeys.drafts(subjectId),
    queryFn: ({ signal }) => fetchAssistantDrafts(subjectId, signal),
    enabled: canDraft,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  const draftsDenied = denied(drafts.error);

  /** Thêm hoặc thay đúng tin của một yêu cầu (hỏi lại kết quả, gỡ lịch). */
  const put = (message: Message) =>
    setMessages((previous) =>
      previous.some((item) => item.id === message.id)
        ? previous.map((item) => (item.id === message.id ? { ...message, question: item.question || message.question } : item))
        : [...previous, message]);

  const acceptCommand = (response: AssistantCommandResponse, request?: AssistantCommandRequest) => {
    if (!mounted.current) return;
    put({ id: response.requestKey, question: request?.text ?? '', kind: 'command', response });
    if (response.status === 'processing') return;
    if (request?.conversationId) onRecorded?.(request.conversationId);
    // Đã có kết quả thì máy chủ giữ trong lịch sử; bộ nhớ của tab chỉ dành cho yêu cầu chưa rõ kết quả.
    if (storageKey) removeRecovery(storageKey);
    setRetry(null);
    setText('');
    const reply = response.plan?.result;
    setThread(request && reply && reply.status !== 'unavailable' && ['proposal', 'clarification', 'unsupported'].includes(response.status)
      ? [...request.history, { text: request.text, reply }]
      : []);
    if (['created', 'undone'].includes(response.status)) void queryClient.invalidateQueries({ queryKey: ['subjects', subjectId] });
  };

  const fail = (cause: unknown, scheduling: boolean) => {
    if (!mounted.current) return;
    setError(cause);
    if (!scheduling && isForbidden(cause)) setAskDenied(true);
    if (scheduling && denied(cause)) {
      // Mất quyền với hồ sơ này: bỏ cả nội dung đang hiện, không chỉ khóa nút.
      setBlocked(true);
      setMessages([]);
      setThread([]);
      setText('');
      setRetry(null);
      if (storageKey) removeRecovery(storageKey);
    }
  };

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; controller.current?.abort(); };
  }, []);

  // Mất quyền quản lý: không giữ nội dung yêu cầu cũ trong tab.
  useEffect(() => {
    if (storageKey && !owner) removeRecovery(storageKey);
  }, [owner, storageKey]);

  // Tải lại trang giữa chừng: chỉ hỏi kết quả của yêu cầu cũ, không tự gửi lại.
  useEffect(() => {
    if (!owner || !storageKey) {
      if (me.isError) setReady(true);
      return;
    }
    const abort = new AbortController();
    void (async () => {
      let saved: Recovery | null;
      try { saved = readRecovery(storageKey); }
      catch {
        setRecoveryFailed(true);
        setError(new Error('Không đọc được yêu cầu trước đó. Hãy kiểm tra lịch trong mục Lịch nhắc trước khi tiếp tục.'));
        setReady(true);
        return;
      }
      if (!saved?.pending) { if (saved) removeRecovery(storageKey); setReady(true); return; }
      setRetry(saved.pending);
      try {
        const response = await fetchReminderCommand(subjectId, saved.receiptKey, abort.signal);
        if (!abort.signal.aborted) acceptCommand(response, saved.pending);
      } catch (cause) {
        if (abort.signal.aborted) return;
        // Máy chủ chưa từng nhận yêu cầu này nên chưa có gì được tạo: trả câu về ô nhập, không khóa.
        if (isApiError(cause) && cause.status === 404) {
          removeRecovery(storageKey);
          setRetry(null);
          setText(saved.pending.text);
        }
        else fail(cause, true);
      } finally { if (!abort.signal.aborted) setReady(true); }
    })();
    return () => abort.abort();
    // Khôi phục đúng một lần cho mỗi tài khoản/hồ sơ/múi giờ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, owner, me.isError]);

  useEffect(() => {
    if (!drafts.data || !drafts.isFetchedAfterMount) return;
    for (const draft of drafts.data) {
      if (draft.capability !== 'care_reminder.create' || draft.subjectId !== subjectId || draft.status !== 'draft' || Date.parse(draft.expiresAt) <= Date.now()) continue;
      setMessages((previous) => previous.some((item) => item.id === draft.id) ? previous : [{ id: draft.id, question: '', kind: 'draft', draft }, ...previous]);
    }
  }, [drafts.data, drafts.isFetchedAfterMount, subjectId]);

  useEffect(() => {
    // Đưa lượt mới nhất lên đầu khung: câu dài phải đọc từ dòng đầu ("Gọi 115 nếu…"), không phải dòng cuối.
    const box = threadRef.current;
    const latest = box?.querySelector('.chat-turn:last-child');
    if (!box || !latest) return;
    box.scrollTop += latest.getBoundingClientRect().top - box.getBoundingClientRect().top;
  }, [messages, sending, error]);

  /** Mọi lượt gửi dùng chung một khóa: không có hai yêu cầu song song. */
  const run = async (label: string, scheduling: boolean, work: (signal: AbortSignal) => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setSending(label);
    setError(null);
    setValidation('');
    const abort = new AbortController();
    controller.current = abort;
    try { await work(abort.signal); }
    catch (cause) { if (!abort.signal.aborted) fail(cause, scheduling); }
    finally {
      lock.current = false;
      if (mounted.current) {
        setSending(null);
        returnFocus();
      }
    }
  };

  const execute = (request: AssistantCommandRequest) =>
    run(request.text, true, async (signal) => {
      if (!storageKey) return;
      // Lưu trước khi gửi. Không lưu được thì chưa gửi, tránh mất khóa chống trùng khi tải lại.
      sessionStorage.setItem(storageKey, JSON.stringify({ receiptKey: request.requestKey, pending: request }));
      setRetry(request);
      try {
        acceptCommand(await executeReminderCommand(subjectId, request, signal), request);
      } catch (cause) {
        // Nội dung bị từ chối ngay từ cửa thì chắc chắn chưa tạo lịch: cho sửa câu rồi gửi lại.
        if (isApiError(cause) && (cause.status === 400 || cause.status === 422)) {
          removeRecovery(storageKey);
          if (mounted.current) { setRetry(null); setText(request.text); }
        }
        throw cause;
      }
    });

  const ask = (question: string) =>
    run(question, false, async () => {
      const answer = await askAssistant(subjectId, { question, conversationId });
      if (!mounted.current) return;
      onRecorded?.(conversationId);
      put({ id: crypto.randomUUID(), question, kind: 'answer', answer });
      setText('');
    });

  const createDraft = (sentence: string) =>
    run(sentence, true, async () => {
      // Gửi lại cùng một câu sau khi mất phản hồi phải dùng lại mã cũ.
      const requestKey = draftKeys.current.get(sentence) ?? crypto.randomUUID();
      draftKeys.current.set(sentence, requestKey);
      const draft = await createReminderDraft(subjectId, { text: sentence, requestKey });
      if (draft.capability !== 'care_reminder.create' || draft.subjectId !== subjectId) throw new Error('Phản hồi không khớp yêu cầu.');
      draftKeys.current.delete(sentence);
      if (!mounted.current) return;
      put({ id: draft.id, question: sentence, kind: 'draft', draft });
      setText('');
    });

  const submit = (raw: string) => {
    const sentence = raw.trim();
    if (lock.current || retry || recoveryFailed || !ready || !sentence) return;
    const intent = detectIntent(sentence, thread.length > 0);
    if (intent === 'schedule') {
      // Bấm gợi ý “Đặt lịch nhắc” rồi gửi luôn: nhắc thêm giờ ngay, không bắt chờ AI hỏi lại.
      if (/(^|\s)(lúc|vào)$/i.test(sentence)) { setValidation('Thêm giờ vào cuối câu, ví dụ “9 giờ sáng”.'); return; }
      if (!owner) { setValidation('Chỉ người quản lý đặt được lịch nhắc.'); return; }
      if (capabilities.isPending) { setValidation('Trợ lý đang mở, chờ một chút rồi gửi lại.'); return; }
      if (!canSchedule) { setValidation(draftCapability?.unavailableReason ?? 'Hiện chưa đặt được lịch bằng trợ lý. Hãy tạo trong mục Lịch nhắc.'); return; }
      if (automatic) {
        const parsed = assistantCommandRequestSchema.safeParse({ schemaVersion: 1, requestKey: crypto.randomUUID(), conversationId, text: sentence, ...(sentence.startsWith(PHOTO_PREFIX) ? { mode: 'photo' } : {}), history: thread.slice(-ASSISTANT_PLAN_MAX_TURNS) });
        if (!parsed.success) { setValidation('Câu dài quá. Rút gọn còn dưới 1.500 ký tự.'); return; }
        void execute(parsed.data);
        return;
      }
      if (!assistantDraftFromTextSchema.safeParse({ text: sentence }).success) { setValidation('Nhập yêu cầu từ 3 đến 500 ký tự.'); return; }
      void createDraft(sentence);
      return;
    }
    if (!canAsk) {
      setValidation(canUseAi ? 'Cần được xem số đo mới hỏi được.' : 'Người quản lý chưa cho bạn hỏi trợ lý.');
      return;
    }
    if (!assistantAskSchema.safeParse({ question: sentence }).success) {
      setValidation(sentence.length < 3 ? 'Câu hỏi ngắn quá.' : 'Câu hỏi dài quá (tối đa 500 ký tự).');
      return;
    }
    void ask(sentence);
  };

  const sentNow = useRef(false);
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    if (!sendNow || sentNow.current || !ready || detectIntent(initialText) !== 'ask') return;
    sentNow.current = true;
    onSentNow?.();
    submitRef.current(initialText);
  }, [sendNow, ready, initialText, onSentNow]);

  const undo = useCallback((requestKey: string) =>
    run('', true, async (signal) => acceptCommand(await undoReminderCommand(subjectId, requestKey, signal))),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [subjectId, storageKey]);

  const newRequest = () => {
    setThread([]);
    setError(null);
    if (storageKey) removeRecovery(storageKey);
  };

  const commandView = (message: Extract<Message, { kind: 'command' }>, latest: boolean) => {
    const { response } = message;
    const created = response.status === 'created';
    const schedules = created ? response.reminders : response.status === 'proposal' ? response.plan?.result.reminders ?? [] : [];
    return (
      <div className="chat-msg chat-msg--assistant">
        <p role={latest ? 'status' : undefined}>{response.message}</p>
        {schedules.length > 0 ? (
          <section className="chat-schedules" aria-label={created ? 'Lịch đã tạo' : 'Lịch đề xuất'}>
            {schedules.map((reminder, index) => (
              <div className="chat-schedule" key={index}>
                <strong>{reminder.times.join(' · ')}</strong>
                <div>
                  <h3>{reminder.title}</h3>
                  <p>
                    {formatWeekdays(reminder.weekdays)}
                    {reminder.endsOn ? `, tới ${formatDayKey(reminder.endsOn)}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </section>
        ) : null}
        {latest && response.status === 'proposal' && !retry && thread.length > 0 ? (
          <div className="chat-actions">
            <Button disabled={sending !== null} onClick={() => {
              const parsed = assistantCommandRequestSchema.safeParse({ schemaVersion: 1, requestKey: crypto.randomUUID(), conversationId, text: ACCEPT_PROPOSAL, mode: 'accept', history: thread.slice(-ASSISTANT_PLAN_MAX_TURNS) });
              if (parsed.success) void execute(parsed.data);
            }}>{schedules.length > 1 ? `Tạo ${schedules.length} lịch này` : 'Tạo lịch này'}</Button>
            <Button variant="subtle" disabled={sending !== null} onClick={newRequest}>Không tạo</Button>
          </div>
        ) : null}
        {created && response.undoUntil && Date.parse(response.undoUntil) > Date.now() ? (
          <div className="chat-actions">
            <Button variant="secondary" size="sm" disabled={sending !== null} onClick={() => void undo(response.requestKey)}>Gỡ lịch vừa tạo</Button>
          </div>
        ) : null}
        {latest && response.status === 'unavailable' ? (
          <div className="chat-actions">
            <Button variant="secondary" size="sm" onClick={() => { setUseTemplate(true); setText(message.question); inputRef.current?.focus(); }}>Đặt theo mẫu câu</Button>
          </div>
        ) : null}
      </div>
    );
  };

  const empty = messages.length === 0 && sending === null && !retry;

  if (blocked) {
    return <Alert tone="warning" title="Không còn quyền tạo lịch">Chọn người bạn quản lý hoặc đăng nhập lại.</Alert>;
  }

  return (
    <section className="chat" aria-label="Trò chuyện với trợ lý">
      <div className="chat__thread" ref={threadRef}>
        {empty ? (
          <div className="chat-welcome">
            <span className="chat-welcome__face" aria-hidden="true" />
            <h2>Bạn cần biết gì về {displayName}?</h2>
            {canAsk || canSchedule ? (
              <div className="chat-welcome__ideas" role="group" aria-label="Gợi ý">
                {canAsk ? QUESTIONS.map((question) => (
                  <button key={question} type="button" disabled={!ready} onClick={() => submit(question)}>{question}</button>
                )) : null}
                {canSchedule ? (
                  <>
                    <button type="button" className="chat-idea--do" onClick={() => { setText('Nhắc uống nước lúc '); inputRef.current?.focus(); }}>Đặt lịch nhắc</button>
                    {automatic ? <button type="button" className="chat-idea--do" onClick={() => fileRef.current?.click()}>Chụp đơn thuốc để đặt lịch</button> : null}
                  </>
                ) : null}
              </div>
            ) : (
              <p>{canUseAi ? 'Cần được xem số đo mới hỏi được. ' : 'Người quản lý chưa cho bạn hỏi trợ lý. '}<RequestAccessLink /></p>
            )}
          </div>
        ) : (
          <div className="chat__log" role="log" aria-label="Hội thoại">
            {messages.map((message, index) => (
              <article key={message.id} className="chat-turn">
                {message.question ? <p className="chat-msg chat-msg--user">{message.question}</p> : null}
                {message.kind === 'answer' ? renderAnswer(message.answer, message.question)
                  : message.kind === 'command' ? commandView(message, index === messages.length - 1)
                  : canDraft && !draftsDenied ? <ReminderDraftCard initial={message.draft} timezone={timezone} available /> : null}
              </article>
            ))}
            {sending !== null ? (
              <article className="chat-turn">
                {sending ? <p className="chat-msg chat-msg--user">{sending}</p> : null}
                <p className="chat-msg chat-msg--assistant chat-msg--wait" role="status">Đang xử lý…</p>
              </article>
            ) : null}
          </div>
        )}
        {error ? <AnswerError error={error} /> : null}
        {capabilities.isError && !denied(capabilities.error) ? (
          <Alert tone="warning" title="Chưa mở được phần đặt lịch">
            {getApiErrorMessage(capabilities.error)}
            <div><Button variant="secondary" size="sm" onClick={() => void capabilities.refetch()}>Thử lại</Button></div>
          </Alert>
        ) : null}
      </div>

      {recoveryFailed ? null : retry && sending === null ? (
        <div className="composer chat-retry">
          <p>Chưa biết yêu cầu “{retry.text}” đã xong chưa.</p>
          <Button onClick={() => void execute(retry)}>Kiểm tra lại</Button>
        </div>
      ) : (
        <Composer
          value={sending === null ? text : ''}
          onChange={(value) => { setText(value); setValidation(''); }}
          onSend={() => submit(text)}
          busy={sending !== null}
          disabled={!ready || (!canAsk && !canSchedule)}
          inputRef={inputRef}
          fileRef={fileRef}
          canUsePhoto={owner && automatic}
          canSchedule={owner}
          error={validation}
        />
      )}
      <p className="chat__note">Trợ lý có thể sai và không thay bác sĩ.</p>
    </section>
  );
}
