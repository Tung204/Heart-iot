import type { ReactNode } from 'react';
import { Brand } from '../../components/Brand';
import { PublicProductVisual } from '../../components/PublicProductVisual';
import { PublicThemeSelect, usePublicTheme } from '../../components/PublicTheme';
import { SkipLink } from '../../components/SkipLink';
import '../../styles/auth.css';
import '../../styles/public-identity.css';
import '../../styles/auth-editorial.css';

interface AuthLayoutProps {
  title: string;
  intro?: string;
  children: ReactNode;
  /** Hàng chuyển đổi đăng nhập/đăng ký, đặt ngay dưới form trong cùng cột. */
  footer?: ReactNode;
}

/** Khung đăng nhập, đăng ký, quên mật khẩu: hình sản phẩm bên trái (chỉ màn rộng), form bên phải. */
export function AuthLayout({ title, intro, children, footer }: AuthLayoutProps) {
  const [theme, setTheme] = usePublicTheme();
  return (
    <div className="auth-page public-identity auth-editorial" data-theme={theme}>
      <SkipLink />
      <header className="auth-topbar">
        <div className="auth-topbar__inner">
          <Brand to="/" />
          <PublicThemeSelect theme={theme} onChange={setTheme} />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="auth-body">
        <div className="auth-columns">
          <section className="auth-panel" aria-labelledby="auth-title">
            <h1 id="auth-title" className="auth-panel__title">
              {title}
            </h1>
            {intro ? <p className="auth-panel__intro">{intro}</p> : null}
            {children}
            {footer}
          </section>
          <aside className="auth-aside" aria-label="Giới thiệu">
            <p className="auth-aside__heading">
              <span>Ở xa vẫn có thể</span> <span>cùng chăm sóc.</span>
            </p>
            <PublicProductVisual variant="account" />
          </aside>
        </div>
      </main>
    </div>
  );
}
