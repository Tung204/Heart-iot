import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AssistantConversationSummary } from '@heart-iot/contracts/assistant';
import { Button } from '../../components/Button';
import { getApiErrorMessage } from '../../lib/api';
import { todayInTimeZone } from '../../lib/format';
import { assistantActionKeys, deleteConversation, fetchConversations } from './api';

const DAY_MS = 86_400_000;

/** Nhóm theo ngày của người được theo dõi; danh sách đã sắp mới nhất trước. */
function groupByDay(items: AssistantConversationSummary[], timezone: string) {
  const today = todayInTimeZone(timezone);
  const yesterday = todayInTimeZone(timezone, new Date(Date.now() - DAY_MS));
  const groups: Array<{ label: string; items: AssistantConversationSummary[] }> = [];
  for (const item of items) {
    const day = todayInTimeZone(timezone, new Date(item.updatedAt));
    const label = day === today ? 'Hôm nay' : day === yesterday ? 'Hôm qua' : 'Trước đó';
    const last = groups.at(-1);
    if (last?.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

/** Các cuộc trò chuyện đã lưu của chính người dùng với người đang theo dõi. */
export function ConversationList({
  subjectId,
  timezone,
  currentId,
  onOpen,
  onNew,
}: {
  subjectId: string;
  timezone: string;
  currentId: string | null;
  onOpen: (id: string) => void;
  onNew: () => void;
}) {
  const queryClient = useQueryClient();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const list = useQuery({
    queryKey: assistantActionKeys.conversations(subjectId),
    queryFn: ({ signal }) => fetchConversations(subjectId, signal),
    staleTime: 30_000,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteConversation(subjectId, id),
    onSuccess: (_data, id) => {
      setConfirmId(null);
      if (id === currentId) onNew();
      void queryClient.invalidateQueries({ queryKey: assistantActionKeys.conversations(subjectId) });
    },
  });
  const items = list.data?.items ?? [];

  return (
    <div className="chat-history">
      <Button variant="secondary" fullWidth onClick={onNew}>
        + Cuộc trò chuyện mới
      </Button>
      {list.isError ? (
        <p className="panel__note" role="alert">
          Chưa tải được lịch sử.{' '}
          <button type="button" className="subject-context__retry" onClick={() => void list.refetch()}>
            Thử lại
          </button>
        </p>
      ) : list.isSuccess && items.length === 0 ? (
        <p className="panel__note">Câu bạn hỏi sẽ được lưu ở đây, chỉ mình bạn xem được.</p>
      ) : null}
      <div className="chat-history__scroll">
        {groupByDay(items, timezone).map((group) => (
          <section key={group.label} aria-label={group.label}>
            <h3 className="chat-history__day">{group.label}</h3>
            <ul>
              {group.items.map((item) => (
                <li key={item.id} className={`chat-history__item${item.id === currentId ? ' is-current' : ''}`}>
                  {confirmId === item.id ? (
                    <div className="chat-history__confirm" role="group" aria-label={`Xóa cuộc ${item.title}`}>
                      <span>Xóa hẳn?</span>
                      <Button variant="danger" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(item.id)}>
                        Xóa
                      </Button>
                      <Button variant="subtle" size="sm" autoFocus disabled={remove.isPending} onClick={() => setConfirmId(null)}>
                        Hủy
                      </Button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="chat-history__open"
                        aria-current={item.id === currentId ? 'true' : undefined}
                        title={item.title}
                        onClick={() => onOpen(item.id)}
                      >
                        {item.title}
                      </button>
                      <button
                        type="button"
                        className="icon-button chat-history__remove"
                        aria-label={`Xóa cuộc trò chuyện ${item.title}`}
                        onClick={() => {
                          remove.reset();
                          setConfirmId(item.id);
                        }}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
                        </svg>
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {remove.isError ? (
        <p className="field__error" role="alert">
          {getApiErrorMessage(remove.error)}
        </p>
      ) : null}
    </div>
  );
}
