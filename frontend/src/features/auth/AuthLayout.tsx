import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SkipLink } from '../../components/SkipLink';
import { PublicThemeSelect, usePublicTheme } from '../../components/PublicTheme';
import { PublicProductVisual } from '../../components/PublicProductVisual';
import '../../styles/auth.css';
import '../../styles/public-identity.css';
import '../../styles/auth-editorial.css';

interface AuthLayoutProps {
  title: string;
  mode: 'login' | 'register';
  intro?: string;
  children: ReactNode;
  /** Hàng chuyển đổi đăng nhập/đăng ký, đặt ngay dưới form trong cùng cột. */
  footer?: ReactNode;
}

/**
 * Hai trang tài khoản dùng hệ ảnh/màu công khai; form một cột và nhãn giữ nguyên.
 * Các selector opt-in qua auth-editorial, không thay trang lời mời.
 */
export function AuthLayout({ title, mode, intro, children, footer }: AuthLayoutProps) {
  const [theme, setTheme] = usePublicTheme();
  return (
    <div className={`auth-page public-identity auth-editorial auth-editorial--${mode}`} data-theme={theme}>
      <SkipLink />
      <header className="auth-topbar">
        <div className="auth-topbar__inner">
          <Link to="/" className="brand">
            Theo dõi sức khỏe
          </Link>
          <PublicThemeSelect theme={theme} onChange={setTheme} />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="auth-body">
        <div className="auth-columns">
          <section className="auth-panel" aria-labelledby="auth-title">
            <p className="auth-panel__eyebrow">{mode === 'login' ? 'Chào mừng trở lại' : 'Bắt đầu kết nối'}</p>
            <h1 id="auth-title" className="auth-panel__title">
              {title}
            </h1>
            {intro ? <p className="auth-panel__intro">{intro}</p> : null}
            {children}
            {footer}
            <p className="auth-footnote">Dữ liệu mô phỏng · không thay thế cấp cứu.</p>
          </section>
          <aside className="auth-aside" aria-label="Quyền truy cập dữ liệu">
            <p className="auth-aside__heading"><span>{mode === 'login' ? 'Ở xa vẫn có thể' : 'Một tài khoản.'}</span>{' '}<span>{mode === 'login' ? 'cùng chăm sóc.' : 'Kết nối cả gia đình.'}</span></p>
            <PublicProductVisual variant="account" />
            <div className="auth-aside__content">
              <p className="auth-aside__text">
                Chủ hồ sơ quyết định ai được xem số đo và nhận cảnh báo.
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
