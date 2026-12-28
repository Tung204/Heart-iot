import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { assistantAskSchema, assistantDraftFromTextSchema, type AssistantAnswer } from '@heart-iot/contracts/assistant';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { ReminderStarters } from './ReminderStarters';
import { getApiErrorMessage, isApiError } from '../../lib/api';
import {
  askAssistant, assistantActionKeys, createReminderDraft,
  fetchAssistantCapabilities, fetchAssistantDrafts,
} from './api';
import { useMe } from '../auth/useAuth';
import { RequestAccessLink } from '../share/RequestAccessLink';
import { AutomationConversation, commandRecoveryKey, removeRecovery } from './AutomationConversation';
import { ReminderDraftCard, type ReminderDraft } from './ReminderDraftCard';
import '../care/care.css';
import './assistant-actions.css';
import './assistant-planner.css';

type Turn = { id: string; question: string } & (
  { kind: 'draft'; draft: ReminderDraft } | { kind: 'answer'; answer: AssistantAnswer }
);
type Input = { text: string; kind: 'draft' | 'answer'; requestKey: string };

const SUGGESTED_QUESTIONS = [
  { label: 'Việc hôm nay', question: 'Hôm nay đã làm những việc nào trong lịch nhắc?' },
  { label: 'Bước chân hôm nay', question: 'Hôm nay đi được bao nhiêu bước?' },
  { label: 'Nhịp tim 7 ngày', question: 'Nhịp tim 7 ngày qua thế nào?' },
  { label: 'Cảnh báo đang mở', question: 'Có cảnh báo nào đang mở không?' },
];

function isForbidden(error: unknown): boolean {
  return isApiError(error) && (error.status === 403 || error.code === 'FORBIDDEN');
}

function AnswerError({ error }: { error: unknown }) {
  if (isForbidden(error) && isApiError(error)) {
    // Server chưa có code riêng: chỉ dùng message để chọn lời giải thích,
    // mọi 403 vẫn khóa gửi cho tới khi tải lại quyền.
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
  return <Alert tone="error" title="Không trả lời được">{getApiErrorMessage(error)}</Alert>;
}

/** Key theo hồ sơ/quyền ở AssistantPage: không giữ hội thoại qua lần đổi hồ sơ. */
export function AssistantConversation({ subjectId, displayName, timezone, owner, canUseAi, canViewMeasurements, initialQuestion = '', renderAnswer }: {
  subjectId: string;
  displayName: string;
  timezone: string;
  owner: boolean;
  canUseAi: boolean;
  canViewMeasurements: boolean;
  /** Câu hỏi điền sẵn từ `?q=`; người dùng vẫn phải tự bấm gửi. */
  initialQuestion?: string;
  renderAnswer: (answer: AssistantAnswer) => ReactNode;
}) {
  const [mode, setMode] = useState<'draft' | 'answer'>(owner && !initialQuestion ? 'draft' : 'answer');
  const [text, setText] = useState(initialQuestion);
  const [validation, setValidation] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Input['kind'], unknown>>>({});
  const [turns, setTurns] = useState<Turn[]>([]);
  const [restored, setRestored] = useState(false);
  const mounted = useRef(false);
  const lock = useRef(false);
  const retryInputs = useRef<Partial<Record<Input['kind'], Input>>>({});
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const capabilities = useQuery({
    queryKey: assistantActionKeys.capabilities(subjectId),
    queryFn: ({ signal }) => fetchAssistantCapabilities(subjectId, signal),
    enabled: owner,
    staleTime: 0,
  });
  const me = useMe();
  const userId = me.data?.user.id;
  const [useForm, setUseForm] = useState(false);
  /** Có AI thì nói là tạo ngay; không có hoặc AI hỏng thì dùng luồng nháp theo mẫu câu. */
  const automatic =
    mode === 'draft' && !useForm && capabilities.data?.commands?.careReminderCreate === true && Boolean(userId);
  const capability = capabilities.data?.can.find((item) => item.id === 'care_reminder.create');
  const canDraft = owner && capability?.available === true && !capabilities.isError;
  const drafts = useQuery({
    queryKey: assistantActionKeys.drafts(subjectId),
    queryFn: ({ signal }) => fetchAssistantDrafts(subjectId, signal),
    enabled: canDraft,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Mất quyền chủ hồ sơ: không giữ lại nội dung yêu cầu cũ trong tab.
  useEffect(() => {
    if (userId && !owner) removeRecovery(commandRecoveryKey(userId, subjectId, timezone));
  }, [owner, subjectId, timezone, userId]);

  useEffect(() => {
    if (!drafts.data || !drafts.isFetchedAfterMount) return;
    setTurns((previous) => {
      const known = new Set(previous.map((turn) => turn.id));
      const additions: Turn[] = drafts.data
        .filter((draft): draft is ReminderDraft => draft.capability === 'care_reminder.create' && draft.subjectId === subjectId && draft.status === 'draft' && Date.parse(draft.expiresAt) > Date.now() && !known.has(draft.id))
        .map((draft) => ({ id: draft.id, question: '', kind: 'draft', draft }));
      return additions.length ? [...additions, ...previous] : previous;
    });
    setRestored(true);
  }, [drafts.data, drafts.isFetchedAfterMount, subjectId]);

  const send = useMutation({
    mutationFn: async (input: Input): Promise<Turn> => {
      if (input.kind === 'answer') {
        return { id: input.requestKey, question: input.text, kind: 'answer', answer: await askAssistant(subjectId, { question: input.text }) };
      }
      const draft = await createReminderDraft(subjectId, { text: input.text, requestKey: input.requestKey });
      if (draft.capability !== 'care_reminder.create' || draft.subjectId !== subjectId) throw new Error('Unexpected reminder draft');
      return { id: draft.id, question: input.text, kind: 'draft', draft };
    },
    onSuccess: (turn, input) => {
      if (!mounted.current) return;
      setErrors((previous) => ({ ...previous, [input.kind]: undefined }));
      setTurns((previous) => previous.some((item) => item.id === turn.id) ? previous : [...previous, turn]);
      delete retryInputs.current[input.kind];
      setText('');
      setValidation('');
      inputRef.current?.focus({ preventScroll: true });
    },
    onError: (error, input) => {
      if (mounted.current) setErrors((previous) => ({ ...previous, [input.kind]: error }));
    },
    onSettled: () => { lock.current = false; },
  });

  useEffect(() => {
    if (turns.length) endRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [turns.length]);

  const error = errors[mode];
  const forbidden = isForbidden(error);
  const draftForbidden = isForbidden(errors.draft);
  const draftsForbidden = isApiError(drafts.error) && (drafts.error.status === 403 || drafts.error.status === 404);
  const mayCreate = canDraft && restored && !drafts.isError && !draftsForbidden;
  const blocked = (mode === 'draft' ? !mayCreate : !canUseAi || !canViewMeasurements) || forbidden;
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (lock.current || blocked) return;
    const parsed = mode === 'draft'
      ? assistantDraftFromTextSchema.safeParse({ text })
      : assistantAskSchema.safeParse({ question: text });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setValidation(mode === 'draft' ? 'Nhập yêu cầu từ 3 đến 500 ký tự.'
        : !text.trim() ? 'Vui lòng nhập câu hỏi.'
        : issue?.code === 'too_small' ? 'Câu hỏi quá ngắn (tối thiểu 3 ký tự).'
        : issue?.code === 'too_big' ? 'Câu hỏi quá dài (tối đa 500 ký tự).'
        : 'Câu hỏi chưa hợp lệ.');
      inputRef.current?.focus();
      return;
    }
    const cleanText = 'text' in parsed.data ? parsed.data.text : parsed.data.question;
    const previous = retryInputs.current[mode];
    const input: Input = previous?.text === cleanText && previous.kind === mode
      ? previous
      : { text: cleanText, kind: mode, requestKey: crypto.randomUUID() };
    // Giữ khóa khi mất phản hồi; không tự retry một hành động ghi.
    retryInputs.current[mode] = input;
    setValidation('');
    setErrors((previous) => ({ ...previous, [mode]: undefined }));
    lock.current = true;
    send.mutate(input);
  };

  return (
    <section className="today-ask assistant-actions" aria-labelledby="assistant-actions-heading">
      <h2 id="assistant-actions-heading" className="visually-hidden">Trợ lý của bạn</h2>
      <div className="segments assistant-actions__modes" role="group" aria-label="Bạn muốn làm gì?">
        <button type="button" className={`segments__item${mode === 'draft' ? ' is-active' : ''}`} aria-pressed={mode === 'draft'} disabled={send.isPending || !owner} onClick={() => { setMode('draft'); send.reset(); setValidation(''); }}>Đặt lịch nhắc</button>
        <button type="button" className={`segments__item${mode === 'answer' ? ' is-active' : ''}`} aria-pressed={mode === 'answer'} disabled={send.isPending} onClick={() => { setMode('answer'); send.reset(); setValidation(''); }}>Hỏi dữ liệu</button>
      </div>
      {!owner ? <p className="today-ask__hint">Chỉ người quản lý có thể đặt lịch nhắc.</p> : null}
      {automatic && userId ? (
        <AutomationConversation userId={userId} subjectId={subjectId} timezone={timezone} onUseForm={() => setUseForm(true)} />
      ) : mode === 'draft' && owner && capabilities.isPending ? (
        <p role="status">Đang kiểm tra trợ lý…</p>
      ) : (<>
      {mode === 'draft' ? <p className="today-ask__hint">Nói việc cần nhắc và thời gian. Bạn sẽ xem lịch trước khi xác nhận.</p>
        : !canUseAi ? <p className="today-ask__hint">Trợ lý chưa được bật cho hồ sơ này.</p>
        : !canViewMeasurements ? <p className="today-ask__hint">Trợ lý cần quyền xem số đo để trả lời.</p> : null}
      {capabilities.isError ? <Alert tone="warning" title="Chưa kiểm tra được quyền tạo lịch">{getApiErrorMessage(capabilities.error)}{!isApiError(capabilities.error) || capabilities.error.status >= 500 || capabilities.error.status === 0 ? <Button variant="subtle" onClick={() => void capabilities.refetch()}>Kiểm tra lại</Button> : null}</Alert> : owner && capability && !capability.available ? <p>{capability.unavailableReason}</p> : null}
      {drafts.isError ? <Alert tone="warning" title="Chưa khôi phục được bản nháp">{getApiErrorMessage(drafts.error)}{!draftsForbidden ? <Button variant="subtle" onClick={() => void drafts.refetch()}>Tải lại danh sách nháp</Button> : null}</Alert> : null}
      <form onSubmit={handleSubmit} className="today-ask__form" noValidate>
        <label htmlFor="assistant-input" className="today-ask__label">{mode === 'draft' ? 'Lời nhắc cho' : 'Câu hỏi về'} {displayName}</label>
        {mode === 'draft' && !blocked ? (
          <ReminderStarters disabled={Boolean(text) || send.isPending} onChoose={(prefix) => {
            setText(prefix);
            setValidation('');
            inputRef.current?.focus();
          }} />
        ) : null}
        <div className="today-ask__row">
          <textarea ref={inputRef} id="assistant-input" className="field__input today-ask__input" rows={2} maxLength={500} value={text} disabled={send.isPending} aria-invalid={validation ? true : undefined} aria-describedby={validation ? 'assistant-input-error' : undefined} placeholder={mode === 'draft' ? 'Nhắc tôi đi bộ lúc 8h thứ 2 đến thứ 6 trong 1 tuần' : 'Nhập câu hỏi…'} onChange={(event) => { setText(event.target.value); setValidation(''); }} />
          <Button type="submit" className="today-ask__submit" disabled={send.isPending || blocked}>{send.isPending ? 'Đang xử lý…' : mode === 'draft' ? 'Xem lịch' : 'Gửi câu hỏi'}</Button>
        </div>
        {validation ? <p id="assistant-input-error" className="field__error" role="alert">{validation}</p> : null}
        {error ? mode === 'answer' ? <AnswerError error={error} /> : <Alert tone="error" title="Chưa tạo được bản nháp">{getApiErrorMessage(error)}{isApiError(error) && error.status === 422 ? <p>Thử nêu rõ giờ, ngày và thời hạn; hoặc đặt lịch tại mục Nhắc chăm sóc.</p> : null}</Alert> : null}
      </form>
      {mode === 'answer' ? <div className="today-ask__suggestions" role="group" aria-label="Gợi ý câu hỏi">
        {SUGGESTED_QUESTIONS.map((suggestion) => <button key={suggestion.label} type="button" className="today-suggestion" disabled={send.isPending || blocked} onClick={() => { setText(suggestion.question); setValidation(''); inputRef.current?.focus(); }}>{suggestion.label}</button>)}
      </div> : null}
      {owner && !restored && !drafts.isError && canDraft ? <p role="status">Đang tìm nháp còn hạn…</p> : null}
      {turns.length > 0 || send.isPending ? <div className="today-thread" role="log" aria-label="Hội thoại">
        {turns.map((turn) => (
          <article key={turn.id} className="today-turn">
            {turn.question ? <div className="today-msg today-msg--user"><p className="today-msg__label">Bạn</p><p className="today-msg__text">{turn.question}</p></div> : null}
            {turn.kind === 'answer' ? renderAnswer(turn.answer) : canDraft && !draftsForbidden ? <ReminderDraftCard initial={turn.draft} timezone={timezone} available={canDraft && !draftForbidden} /> : null}
          </article>
        ))}
        {send.isPending ? <div className="today-msg today-msg--assistant today-msg--pending"><p className="today-msg__label">Trợ lý</p><p className="today-msg__text" role="status">{mode === 'draft' ? 'Đang chuẩn bị bản nháp…' : 'Đang trả lời…'}</p></div> : null}
        <div ref={endRef} />
      </div> : null}
      </>)}
    </section>
  );
}
