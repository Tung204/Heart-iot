import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createElement } from 'react';
import type { NotificationItem } from '@heart-iot/contracts/notifications';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { PageLoader } from '../../components/PageLoader';
import { formatDateTime, formatRelativeTime } from '../../lib/format';
import { getApiErrorMessage } from '../../lib/api';
import { queryKeys } from '../../lib/query';
import { ALERT_STATE_LABELS, ALERT_TYPE_LABELS } from '../alerts/labels';
import { setActiveSubjectId } from '../subjects/selection';
import { fetchNotifications, markNotificationsRead } from './api';
import './notifications.css';

/** Thông báo mang sẵn tiêu đề và nội dung, không gắn cảnh báo. */
const SNAPSHOT_LABELS: Partial<Record<NotificationItem['kind'], string>> = {
  care_digest: 'Bản tin chăm sóc',
  care_rule: 'Nhắc chăm sóc',
  sharing: 'Chia sẻ quyền',
};

interface NotificationListData {
  items: NotificationItem[];
  unreadCount: number;
}

interface NotificationsPageProps {
  /**
   * `1` khi đứng riêng; `2` khi mount dưới trang Cảnh báo (`?view=notifications`)
   * để không lặp H1 của trang.
   */
  headingLevel?: 1 | 2;
  /** Ngày/giờ "bây giờ" cho thời gian tương đối — chỉ để test ổn định. */
  now?: number;
}

/** Nơi làm được việc mà thông báo nhắc tới. */
function destination(item: NotificationItem): { to: string; label: string } {
  if (item.incidentId) return { to: `/app/alerts/${item.incidentId}`, label: 'Xem cảnh báo' };
  if (item.kind === 'sharing') {
    return { to: `/app/subjects/${item.subjectId}/share`, label: 'Mở phần chia sẻ' };
  }
  return { to: '/app/care', label: 'Mở lịch nhắc' };
}

function notificationTime(item: NotificationItem): string {
  return item.sentAt ?? item.createdAt;
}

/**
 * Hộp thông báo trong ứng dụng — phạm vi **toàn tài khoản**, gộp mọi hồ sơ
 * người xem có quyền nhận cảnh báo:
 * - Bấm một dòng là mở đúng nơi xử lý và thành đã đọc; “Đánh dấu đã đọc hết” cho cả danh sách.
 *   Đọc thông báo KHÔNG xác nhận hay đóng cảnh báo (tình trạng cảnh báo ghi ngay trong dòng).
 * - Chưa đọc/đã đọc phân biệt bằng chữ, không chỉ chấm màu.
 */
export function NotificationsPage({ headingLevel = 1, now }: NotificationsPageProps) {
  const queryClient = useQueryClient();
  const notifications = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: ({ signal }) => fetchNotifications(signal),
    staleTime: 15_000,
  });

  const markRead = useMutation({
    mutationFn: markNotificationsRead,
    onMutate: async (ids) => {
      // Optimistic: đổi ngay trong cache, rollback đúng ảnh chụp trước đó nếu lỗi.
      await queryClient.cancelQueries({ queryKey: queryKeys.notifications });
      const previous = queryClient.getQueryData<NotificationListData>(queryKeys.notifications);
      queryClient.setQueryData<NotificationListData | undefined>(
        queryKeys.notifications,
        (data) => {
          if (!data) return data;
          // Thông báo đã đọc sẵn: không giảm số chưa đọc lần nữa.
          const fresh = new Set(
            data.items.filter((item) => ids.includes(item.id) && item.readAt === null).map((item) => item.id),
          );
          const readAt = new Date().toISOString();
          return {
            items: data.items.map((item) => (fresh.has(item.id) ? { ...item, readAt } : item)),
            unreadCount: Math.max(0, data.unreadCount - fresh.size),
          };
        },
      );
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKeys.notifications, context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });

  const items = notifications.data?.items ?? [];
  const unreadCount = notifications.data?.unreadCount ?? 0;
  const unreadIds = items.filter((item) => item.readAt === null).map((item) => item.id);

  /** Mở thông báo là đã đọc; hồ sơ của thông báo thành hồ sơ đang xem ở trang đích. */
  const open = (item: NotificationItem) => {
    if (item.incidentId === null) setActiveSubjectId(item.subjectId);
    if (item.readAt === null) markRead.mutate([item.id]);
  };

  return (
    <section className="inbox" aria-labelledby="inbox-heading">
      <header className="inbox__head">
        {createElement(
          `h${headingLevel}`,
          { className: 'visually-hidden', id: 'inbox-heading' },
          'Thông báo đã nhận',
        )}
        {items.length > 0 ? (
          <p className="inbox__summary">
            {unreadCount > 0 ? `${unreadCount} chưa đọc` : 'Đã đọc hết'}
          </p>
        ) : null}
        {unreadIds.length > 0 ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={markRead.isPending}
            onClick={() => markRead.mutate(unreadIds)}
          >
            Đánh dấu đã đọc hết
          </Button>
        ) : null}
      </header>

      {notifications.isPending ? (
        <PageLoader label="Đang tải thông báo…" />
      ) : notifications.isError && items.length === 0 ? (
        <ErrorState
          title="Không tải được thông báo"
          headingLevel={headingLevel === 1 ? 1 : 2}
          message={getApiErrorMessage(notifications.error)}
          onRetry={() => void notifications.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          art="bell"
          title="Chưa có thông báo"
          headingLevel={headingLevel === 1 ? 2 : 3}
          description="Cảnh báo và nhắc việc mới sẽ nằm ở đây."
        />
      ) : (
        <>
          {notifications.isError ? (
            <Alert
              tone="warning"
              announce="status"
              title="Không cập nhật được hộp thông báo"
            >
              Đang hiển thị thông báo đã tải. {getApiErrorMessage(notifications.error)}{' '}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void notifications.refetch()}
              >
                Thử lại
              </Button>
            </Alert>
          ) : null}

          <ul className="inbox__list" aria-label="Danh sách thông báo">
            {items.map((item) => {
              const unread = item.readAt === null;
              const receivedAt = notificationTime(item);
              const relative = formatRelativeTime(receivedAt, now);
              const absolute = formatDateTime(receivedAt);
              const careLabel = SNAPSHOT_LABELS[item.kind] ?? 'Thông báo';
              const care = item.kind in SNAPSHOT_LABELS;
              const alertType = item.incidentType
                ? ALERT_TYPE_LABELS[item.incidentType]
                : null;
              const stateLabel = item.state ? ALERT_STATE_LABELS[item.state] : null;
              const title = care
                ? (item.title ?? careLabel)
                : `${alertType ?? 'Cảnh báo'} — ${item.subjectName}`;
              const target = destination(item);
              return (
                <li key={item.id}>
                  <Link
                    className={`inbox-item${unread ? ' inbox-item--unread' : ''}`}
                    to={target.to}
                    // Giữ ngữ cảnh để nút quay lại ở trang chi tiết về đúng tab hộp thư.
                    state={{ alertsView: 'notifications' }}
                    onClick={() => open(item)}
                  >
                    <span className="inbox-item__main">
                      <span className="inbox-item__title">
                        {unread ? (
                          <>
                            <span className="inbox-item__dot" aria-hidden="true" />
                            <span className="visually-hidden">Chưa đọc</span>
                          </>
                        ) : null}
                        <span>{title}</span>
                      </span>
                      {care && item.body ? <span className="inbox-item__body">{item.body}</span> : null}
                      <span className="inbox-item__meta">
                        <time dateTime={receivedAt} title={absolute}>
                          {relative ?? absolute}
                        </time>
                        {' · '}
                        {care ? item.subjectName : (stateLabel ?? 'Chưa rõ tình trạng')}
                      </span>
                    </span>
                    <span className="inbox-item__go">{target.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {markRead.isError ? (
        <Alert tone="error" title="Chưa đánh dấu được">
          {getApiErrorMessage(markRead.error)}
          <div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => markRead.mutate(markRead.variables)}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      ) : null}
    </section>
  );
}
