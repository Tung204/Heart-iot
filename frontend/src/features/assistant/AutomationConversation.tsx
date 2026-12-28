import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ASSISTANT_PLAN_MAX_TURNS, assistantCommandRequestSchema,
  type AssistantCommandRequest, type AssistantCommandResponse, type AssistantPlanTurn,
} from '@heart-iot/contracts/assistant';
import { idSchema } from '@heart-iot/contracts';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { ReminderStarters } from './ReminderStarters';
import { getApiErrorMessage, isApiError } from '../../lib/api';
import { timeZoneLabel } from '../../lib/format';
import { formatReminderRange, formatWeekdays } from '../care/labels';
import { assistantActionKeys, executeReminderCommand, fetchAssistantCapabilities, fetchReminderCommand, undoReminderCommand } from './api';
import '../care/care.css';
import './assistant-actions.css';
import './assistant-planner.css';

type Recovery = { pending?: AssistantCommandRequest; receiptKey: string };
const denied = (error: unknown) => isApiError(error) && [401, 403, 404].includes(error.status);
export const commandRecoveryKey = (userId: string, subjectId: string, timezone: string) =>
  `assistant-command-v1:${userId}:${subjectId}:${timezone}`;
export function removeRecovery(key: string) {
  try { sessionStorage.removeItem(key); } catch { /* Trình duyệt đã chặn storage; vẫn phải ẩn dữ liệu khi mất quyền. */ }
}
/** Nút đồng ý gửi đúng câu người dùng có thể tự gõ, nên đi cùng đường kiểm tra và gỡ lịch. */
const ACCEPT_PROPOSAL = 'Đồng ý, tạo lịch này.';

function readRecovery(key: string): Recovery | null {
  const raw = sessionStorage.getItem(key);
  if (!raw) return null;
  const value = JSON.parse(raw) as Recovery;
  const receiptKey = idSchema.parse(value.receiptKey);
  const pending = value.pending ? assistantCommandRequestSchema.parse(value.pending) : undefined;
  if (pending && pending.requestKey !== receiptKey) throw new Error('Mã yêu cầu khôi phục không khớp.');
  return { receiptKey, ...(pending ? { pending } : {}) };
}

/**
 * Đặt lịch bằng lời (FR-21): yêu cầu rõ và đủ giờ/ngày được tạo ngay, xin gợi ý thì chỉ
 * đề xuất, thiếu dữ kiện thì hỏi lại. Kết quả "đã tạo" chỉ lấy từ máy chủ sau khi lưu.
 */
export function AutomationConversation({ subjectId, timezone, userId, onUseForm }: {
  subjectId: string;
  timezone: string;
  userId: string;
  /** Dịch vụ AI không phản hồi: cho người dùng đặt theo mẫu câu, không bị kẹt. */
  onUseForm: () => void;
}) {
  const storageKey = commandRecoveryKey(userId, subjectId, timezone);
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [history, setHistory] = useState<AssistantPlanTurn[]>([]);
  const [response, setResponse] = useState<AssistantCommandResponse | null>(null);
  const [retry, setRetry] = useState<AssistantCommandRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [restored, setRestored] = useState(false);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [blocked, setBlocked] = useState(false);
  const mounted = useRef(false);
  const lock = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const capabilities = useQuery({ queryKey: assistantActionKeys.capabilities(subjectId), queryFn: ({ signal }) => fetchAssistantCapabilities(subjectId, signal), staleTime: 0 });
  const available = capabilities.data?.commands?.careReminderCreate === true;
  const forbidden = blocked || denied(capabilities.error) || (capabilities.isSuccess && !available);
  const forbiddenRef = useRef(forbidden);
  forbiddenRef.current = forbidden;

  function accept(result: AssistantCommandResponse, request?: AssistantCommandRequest) {
    if (!mounted.current || forbiddenRef.current) return;
    setResponse(result);
    if (result.status === 'processing') return;
    // Chỉ lưu UUID sau khi có kết quả; nội dung retry được loại khỏi tab storage.
    try { sessionStorage.setItem(storageKey, JSON.stringify({ receiptKey: result.requestKey })); }
    catch { setError(new Error('Đã nhận kết quả nhưng trình duyệt không lưu được mã khôi phục. Bạn có thể xem lịch trong mục Lịch nhắc.')); }
    setRetry(null); setText('');
    if (request && result.plan && ['proposal', 'clarification', 'unsupported'].includes(result.status) && result.plan.result.status !== 'unavailable') {
      setHistory([...request.history, { text: request.text, reply: result.plan.result }]);
    } else setHistory([]);
    if (['created', 'undone'].includes(result.status)) void queryClient.invalidateQueries({ queryKey: ['subjects', subjectId] });
  }

  function handleError(cause: unknown) {
    if (!mounted.current) return;
    setError(cause);
    if (denied(cause)) {
      setBlocked(true);
      removeRecovery(storageKey);
    }
  }

  useEffect(() => {
    mounted.current = true;
    const abort = new AbortController(); controller.current = abort;
    const recover = async () => {
      try {
        let saved: Recovery | null;
        try { saved = readRecovery(storageKey); }
        catch {
          setRecoveryFailed(true);
          throw new Error('Không đọc được yêu cầu trước đó. Hãy kiểm tra lịch trong mục Lịch nhắc trước khi tiếp tục.');
        }
        if (!saved) return;
        setRetry(saved.pending ?? null);
        const result = await fetchReminderCommand(subjectId, saved.receiptKey, abort.signal);
        if (abort.signal.aborted) return;
        accept(result, saved.pending);
      } catch (cause) {
        if (!mounted.current || abort.signal.aborted) return;
        // Một request chưa tới server vẫn có thể retry đúng key sau reload.
        if (isApiError(cause) && cause.status === 404) setError(cause);
        else handleError(cause);
      } finally { if (mounted.current && !abort.signal.aborted) setRestored(true); }
    };
    void recover();
    return () => { mounted.current = false; abort.abort(); controller.current?.abort(); };
    // Component được key theo tài khoản/hồ sơ/múi giờ; recovery chỉ một lần khi mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  useEffect(() => {
    if (forbidden) {
      controller.current?.abort();
      removeRecovery(storageKey);
    }
  }, [forbidden, storageKey]);

  async function execute(request: AssistantCommandRequest) {
    if (lock.current || forbidden || !available || !restored || recoveryFailed) return;
    lock.current = true; setBusy(true); setError(null);
    const abort = new AbortController(); controller.current = abort;
    try {
      // Lưu trước POST. Lỗi storage thì chưa gửi, tránh mất khóa chống trùng sau reload.
      sessionStorage.setItem(storageKey, JSON.stringify({ receiptKey: request.requestKey, pending: request }));
      setRetry(request);
      const result = await executeReminderCommand(subjectId, request, abort.signal);
      if (abort.signal.aborted) return;
      accept(result, request);
    } catch (cause) { if (!abort.signal.aborted) handleError(cause); }
    finally { if (mounted.current) { lock.current = false; setBusy(false); inputRef.current?.focus(); } }
  }

  function submit(message: string) {
    if (retry) return;
    const parsed = assistantCommandRequestSchema.safeParse({ schemaVersion: 1, requestKey: crypto.randomUUID(), text: message, history });
    if (!parsed.success) { setError(new Error('Nhập yêu cầu từ 1 đến 1.500 ký tự; bắt đầu yêu cầu mới nếu hội thoại đã đủ dài.')); return; }
    void execute(parsed.data);
  }

  function send(event: FormEvent) {
    event.preventDefault();
    submit(text);
  }

  async function undo() {
    if (!response || lock.current || forbidden || !available) return;
    lock.current = true; setBusy(true); setError(null);
    const abort = new AbortController(); controller.current = abort;
    try { const result = await undoReminderCommand(subjectId, response.requestKey, abort.signal); if (!abort.signal.aborted) accept(result); }
    catch (cause) { if (!abort.signal.aborted) handleError(cause); }
    finally { if (mounted.current) { lock.current = false; setBusy(false); } }
  }

  if (forbidden) return <Alert tone="warning" title="Không còn quyền tạo lịch">Chọn người bạn quản lý hoặc đăng nhập lại.</Alert>;
  const schedules = response?.status === 'created' ? response.reminders : response?.status === 'proposal' ? response.plan?.result.reminders ?? [] : [];
  return <div className="planner">
    <div className="planner__thread" role="log" aria-label="Hội thoại tạo lịch">
      {history.map((turn, i) => <article className="today-turn" key={i}><div className="today-msg today-msg--user"><p>{turn.text}</p></div>{i < history.length - 1 ? <div className="today-msg today-msg--assistant"><p>{turn.reply.message}</p></div> : null}</article>)}
      {response ? <div className="today-msg today-msg--assistant"><p role="status">{response.message}</p>{response.status === 'unavailable' ? <Button variant="secondary" size="sm" onClick={onUseForm}>Đặt lịch theo mẫu câu</Button> : null}</div> : null}
    </div>
    {schedules.length ? <section className="planner__review" aria-label={response?.status === 'created' ? 'Lịch đã tạo' : 'Lịch đề xuất'}>
      <div className="planner__review-head"><h2>{response?.status === 'created' ? 'Lịch đã tạo' : 'Lịch đề xuất'}</h2><span>{schedules.length} lịch</span></div>
      {schedules.map((reminder, i) => <section className="planner-proposal" key={i} aria-label={reminder.title}>
        <h3>{reminder.title}</h3><p className="reminder-draft__times">{reminder.times.join(' · ')}</p><p>{formatWeekdays(reminder.weekdays)}</p>
        <p>{formatReminderRange(reminder)}</p><p>{timeZoneLabel(timezone)}</p>{reminder.note ? <p>{reminder.note}</p> : null}
      </section>)}
      {response?.status === 'proposal' && history.length && !retry ? <><Button disabled={busy || !available || history.length > ASSISTANT_PLAN_MAX_TURNS} onClick={() => submit(ACCEPT_PROPOSAL)}>{busy ? 'Đang xử lý…' : schedules.length > 1 ? `Tạo ${schedules.length} lịch này` : 'Tạo lịch này'}</Button><p className="today-ask__hint">Chưa lưu gì. Muốn đổi giờ hay ngày, nói tiếp ở ô bên dưới.</p></> : null}
      {response?.status === 'created' ? <><Button variant="secondary" disabled={busy || !available} onClick={() => void undo()}>Gỡ lịch vừa tạo</Button><p className="today-ask__hint">Gỡ trong 15 phút nếu các lịch chưa được sửa hoặc đánh dấu thực hiện.</p></> : null}
    </section> : null}
    {error ? <Alert tone="error" title="Chưa hoàn tất">{getApiErrorMessage(error, error instanceof Error ? error.message : undefined)}</Alert> : null}
    {capabilities.isError ? <Button variant="secondary" onClick={() => void capabilities.refetch()}>Tải lại quyền tạo lịch</Button> : null}
    {!restored ? <p role="status">Đang kiểm tra yêu cầu trước đó…</p> : recoveryFailed ? null : retry ? <div className="planner__composer"><p>{retry.text}</p><p>Giữ nguyên yêu cầu này để kiểm tra kết quả, tránh tạo lịch hai lần.</p><Button disabled={busy || !available} onClick={() => void execute(retry)}>{busy ? 'Đang xử lý…' : 'Kiểm tra và thử lại'}</Button></div> : <form className="planner__composer" onSubmit={send}>
      <label htmlFor="automation-input">{history.length ? 'Nói tiếp với trợ lý' : 'Bạn muốn được nhắc việc gì?'}</label>
      {available && !response && !history.length ? (
        <ReminderStarters disabled={Boolean(text) || busy} onChoose={(prefix) => { setText(prefix); inputRef.current?.focus(); }} />
      ) : null}
      <textarea ref={inputRef} id="automation-input" value={text} onChange={(event) => setText(event.target.value)} maxLength={1500} rows={3} disabled={busy || history.length > ASSISTANT_PLAN_MAX_TURNS} aria-describedby="automation-hint" placeholder="Nhắc uống thuốc lúc 8 giờ sáng và 8 giờ tối, trong 2 tuần" />
      <p id="automation-hint" className="today-ask__hint">Nói rõ việc và giờ thì tạo ngay, gỡ lại được trong 15 phút.</p>
      <div className="reminder-draft__actions"><Button type="submit" disabled={busy || !available || history.length > ASSISTANT_PLAN_MAX_TURNS}>{busy ? 'Đang xử lý…' : 'Gửi yêu cầu'}</Button>{history.length ? <Button variant="subtle" disabled={busy} onClick={() => { setHistory([]); setResponse(null); setError(null); removeRecovery(storageKey); }}>Yêu cầu mới</Button> : null}</div>
    </form>}
  </div>;
}
