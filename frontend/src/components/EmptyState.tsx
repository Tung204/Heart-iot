import { createElement, type ReactNode } from 'react';
import type { HeadingLevel } from './Card';

export type EmptyArt = 'heart' | 'phone' | 'time' | 'user' | 'watch' | 'calm' | 'bell';

interface EmptyStateProps {
  title: string;
  description?: string;
  /** Hành động chính (nút/link) — có thể disabled khi chưa có ở wave hiện tại. */
  action?: ReactNode;
  /** Ghi chú nhỏ dưới hành động (ví dụ "sẽ có ở wave sau"). */
  actionNote?: string;
  /** Chỉ dùng H1 khi trạng thái này là toàn bộ nội dung trang. */
  headingLevel?: 1 | HeadingLevel;
  className?: string;
  /** Có hình thì khung căn giữa và cao hết phần còn lại của trang. */
  art?: EmptyArt;
}

/**
 * Trạng thái "chưa có dữ liệu" — luôn diễn đạt bằng chữ,
 * KHÔNG hiển thị số 0 giả thay cho dữ liệu chưa từng có.
 */
export function EmptyState({
  title,
  description,
  action,
  actionNote,
  headingLevel = 2,
  className,
  art,
}: EmptyStateProps) {
  return (
    <div className={`empty-state${art ? ' empty-state--art' : ''}${className ? ` ${className}` : ''}`}>
      {art ? <span className={`empty-state__art empty-state__art--${art}`} aria-hidden="true" /> : null}
      {createElement(`h${headingLevel}`, { className: 'empty-state__title' }, title)}
      {description ? <p className="empty-state__desc">{description}</p> : null}
      {action ? <div className="empty-state__action">{action}</div> : null}
      {actionNote ? <p className="empty-state__note">{actionNote}</p> : null}
    </div>
  );
}
