import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { SignalMark } from './SignalMark';

/** Header công khai: logo và tùy chọn hiển thị. CTA tài khoản nằm ở hero. */
export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link to="/" className="brand" aria-label="Theo dõi sức khỏe">
          <SignalMark /> Heart-iot
        </Link>
        {children}
      </div>
    </header>
  );
}
