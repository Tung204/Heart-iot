import { Link } from 'react-router-dom';

/** Dấu hiệu: trái tim ôm một người. Chỉ trang trí, tên sản phẩm luôn có bằng chữ. */
export function BrandMark() {
  return (
    <svg className="brand__mark" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true" focusable="false">
      <path fill="#096b5d" d="M20 38C15 34 1 24 1 13A10 10 0 0 1 20 8a10 10 0 0 1 19 5c0 11-14 21-19 25Z" />
      <circle cx="20" cy="13" r="3.6" fill="#ffe198" />
      <path d="M8 16c7 1 11 6 12 13 1-7 5-12 12-13" stroke="white" strokeWidth="3.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Brand({ to }: { to: string }) {
  return (
    <Link to={to} className="brand">
      <BrandMark />
      <span>Theo dõi sức khỏe</span>
    </Link>
  );
}
