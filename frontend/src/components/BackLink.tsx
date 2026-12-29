import { Link, type LinkProps } from 'react-router-dom';

/** Mũi tên quay lại, đứng ngay trước tên trang nên không đẩy tiêu đề xuống dòng khác. */
export function BackLink({ to, label, state }: { to: string; label: string; state?: LinkProps['state'] }) {
  return (
    <Link className="back-link" to={to} state={state} title={`Về ${label}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" />
      </svg>
      <span className="visually-hidden">Về {label}</span>
    </Link>
  );
}
