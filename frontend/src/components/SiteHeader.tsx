import type { ReactNode } from 'react';
import { Brand } from './Brand';

/** Header công khai: logo và mục lục trong trang. Nút tạo tài khoản, đăng nhập nằm ở hero để không lặp. */
export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Brand to="/" />
        {children}
      </div>
    </header>
  );
}
