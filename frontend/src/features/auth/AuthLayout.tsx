import type { ReactNode } from 'react';
import { Brand } from '../../components/Brand';
import { SkipLink } from '../../components/SkipLink';
import '../../styles/auth.css';

interface AuthLayoutProps {
  title: string;
  intro?: string;
  children: ReactNode;
  /** Hàng chuyển đổi đăng nhập/đăng ký, đặt ngay dưới form trong cùng cột. */
  footer?: ReactNode;
}

/** Khung đăng nhập, đăng ký, quên mật khẩu: logo và form trong một khối giữa trang. */
export function AuthLayout({ title, intro, children, footer }: AuthLayoutProps) {
  return (
    <div className="auth-page">
      <SkipLink />
      <div className="auth-column">
        <header className="auth-topbar">
          <Brand to="/" />
        </header>
        <main id="main" tabIndex={-1}>
          <section aria-labelledby="auth-title">
            <h1 id="auth-title" className="auth-panel__title">
              {title}
            </h1>
            {intro ? <p className="auth-panel__intro">{intro}</p> : null}
            {children}
            {footer}
          </section>
        </main>
      </div>
    </div>
  );
}
