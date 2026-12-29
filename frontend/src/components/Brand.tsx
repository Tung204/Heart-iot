import { Link } from 'react-router-dom';

/** Dấu máy đo: ô mực có đèn cam và một vạch. Chỉ trang trí, tên sản phẩm luôn có bằng chữ. */
export function BrandMark() {
  return (
    <svg className="brand__mark" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true" focusable="false">
      <rect width="40" height="40" rx="11" fill="#151513" />
      <circle cx="29.5" cy="11" r="4" fill="#ff4f12" />
      <path d="M9 26h22" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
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
