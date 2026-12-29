import type { ReactNode } from 'react';

/** Một dòng Tài khoản: tên mục, trạng thái hiện tại và nút; form chỉ mở khi cần. */
export function SettingRow({
  id,
  title,
  summary,
  action,
  children,
}: {
  id: string;
  title: string;
  summary?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="setting-row" aria-labelledby={`${id}-heading`}>
      <div className="setting-row__main">
        <h2 id={`${id}-heading`} className="setting-row__title">
          {title}
        </h2>
        {summary ? <div className="setting-row__summary">{summary}</div> : null}
      </div>
      {action ? <div className="setting-row__action">{action}</div> : null}
      {children ? <div className="setting-row__body">{children}</div> : null}
    </section>
  );
}
