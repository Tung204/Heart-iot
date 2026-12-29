interface PublicProductVisualProps {
  variant?: 'hero' | 'account';
}

/** Ảnh ứng dụng từ seed tổng hợp, không phải một màn dữ liệu trực tiếp. */
export function PublicProductVisual({ variant = 'hero' }: PublicProductVisualProps) {
  return (
    <figure className={`public-product public-product--${variant}`}>
      <div className="public-product__stage">
        <div className="public-product__orbit" aria-hidden="true" />
        <div className="public-product__desktop">
          <img src="/images/home/today.webp"
            srcSet="/images/home/today-650.webp 650w, /images/home/today.webp 1100w"
            sizes={variant === 'hero' ? '(max-width: 899px) 88vw, 46vw' : '48vw'}
            width="1100" height="800" fetchPriority="high"
            alt="Trang Hôm nay trên máy tính, dữ liệu mẫu" />
        </div>
        <div className="public-product__mobile">
          <img src="/images/home/mobile-app.webp" alt="Trang Hôm nay trên điện thoại, dữ liệu mẫu" width="390" height="844" />
        </div>
      </div>
      <figcaption>Hình minh họa với dữ liệu mẫu</figcaption>
    </figure>
  );
}
