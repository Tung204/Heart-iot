interface PublicProductVisualProps {
  variant?: 'hero' | 'account';
}

/** Ảnh ứng dụng từ seed tổng hợp, không phải một màn dữ liệu trực tiếp. */
export function PublicProductVisual({ variant = 'hero' }: PublicProductVisualProps) {
  const screen = variant === 'hero' ? 'overview' : 'today';
  return (
    <figure className={`public-product public-product--${variant}`}>
      <div className="public-product__stage">
        <div className="public-product__orbit" aria-hidden="true" />
        <div className="public-product__desktop">
          <img src={`/images/home/${screen}.webp`}
            srcSet={`/images/home/${screen}-650.webp 650w, /images/home/${screen}.webp 1100w`}
            sizes={variant === 'hero' ? '(max-width: 899px) 88vw, 46vw' : '48vw'}
            width="1100" height="800" fetchPriority="high"
            alt={variant === 'hero'
              ? 'Trang Sức khỏe với tổng hợp số đo, cảnh báo và thiết bị từ dữ liệu mô phỏng'
              : 'Trang Hôm nay với cảnh báo, lịch nhắc và trợ lý từ dữ liệu mô phỏng'} />
        </div>
        <div className="public-product__mobile">
          <img src="/images/home/mobile-app.webp" alt="Giao diện Hôm nay trên màn hình điện thoại với dữ liệu mô phỏng" width="390" height="844" />
        </div>
      </div>
      <figcaption>Giao diện web với dữ liệu mô phỏng.</figcaption>
    </figure>
  );
}
