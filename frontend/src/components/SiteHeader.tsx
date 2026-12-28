import { Brand } from './Brand';

/** Header công khai: chỉ logo. CTA duy nhất nằm ở hero để không lặp điểm vào. */
export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Brand to="/" />
      </div>
    </header>
  );
}
