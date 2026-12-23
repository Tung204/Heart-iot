import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SkipLink } from '../../components/SkipLink';
import { PublicThemeSelect, usePublicTheme } from '../../components/PublicTheme';
import { SignalMark } from '../../components/SignalMark';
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
 * Hai trang tài khoản dùng chung nhận diện công khai và biểu mẫu một cột.
 * Các selector opt-in qua auth-editorial, không thay trang lời mời.
 */
export function AuthLayout({ title, mode, intro, children, footer }: AuthLayoutProps) {
  const [theme, setTheme] = usePublicTheme();
  return (
    <div className={`auth-page public-identity auth-editorial auth-editorial--${mode}`} data-theme={theme}>
      <SkipLink />
      <header className="auth-topbar">
        <div className="auth-topbar__inner">
          <Link to="/" className="brand" aria-label="Theo dõi sức khỏe">
            <SignalMark /> Heart-iot
          </Link>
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
            <p className="auth-footnote">Dữ liệu mô phỏng · không thay thế cấp cứu.</p>
          </section>
          <aside className="auth-aside" aria-label="Quyền truy cập dữ liệu">
            <SignalMark />
            <h2 className="auth-aside__heading">Bạn chọn thông tin chia sẻ</h2>
            <p className="auth-aside__text">Chủ hồ sơ quyết định ai được xem số đo và ai được nhận cảnh báo.</p>
            <ul className="auth-aside__list">
              <li><strong>Xem số đo</strong><span>Nhịp tim, vận động và lịch sử</span></li>
              <li><strong>Nhận cảnh báo</strong><span>Cập nhật và phối hợp hỗ trợ</span></li>
            </ul>
          </aside>
        </div>
      </main>
    </div>
  );
}
