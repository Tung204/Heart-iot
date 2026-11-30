import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';

/** Header công khai: logo và tùy chọn hiển thị. CTA tài khoản nằm ở hero. */
export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link to="/" className="brand">
          Theo dõi sức khỏe
        </Link>
        {children}
      </div>
    </header>
  );
}
