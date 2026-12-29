import { createElement, type ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  /** H1 mặc định; trang lồng trong vùng khác có thể dùng H2. */
  headingLevel?: 1 | 2;
  /** Tối đa một câu ngữ cảnh hữu ích (hoặc dòng ngữ cảnh hồ sơ). */
  context?: ReactNode;
  /** Bộ chọn chế độ xem: ngay sau tên trang, ở mọi trang. */
  tabs?: ReactNode;
  /** Action chính: bên phải. */
  actions?: ReactNode;
  /** `BackLink` về trang cha, đứng trước tên trang. */
  breadcrumb?: ReactNode;
  id?: string;
  className?: string;
}

/**
 * Đầu trang dùng chung, một hàng và cao bằng nhau ở mọi trang:
 * quay lại, tên trang, bộ chọn, rồi nút chính ở mép phải.
 */
export function PageHeader({
  title,
  headingLevel = 1,
  context,
  tabs,
  actions,
  breadcrumb,
  id,
  className,
}: PageHeaderProps) {
  return (
    <header className={`page-header${className ? ` ${className}` : ''}`}>
      <div className="page-header__main">
        {context ? <div className="page-header__context">{context}</div> : null}
        {breadcrumb}
        {createElement(`h${headingLevel}`, { className: 'page-header__heading', id }, title)}
      </div>
      {tabs ? <div className="page-header__tabs">{tabs}</div> : null}
      {actions ? <div className="page-header__actions">{actions}</div> : null}
    </header>
  );
}
