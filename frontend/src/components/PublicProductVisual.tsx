/** Ảnh từ DB seed tổng hợp, không phải dữ liệu trực tiếp. */
export function PublicProductVisual() {
  return (
    <figure className="public-product">
      <div className="public-product__window">
        <div className="public-product__bar" aria-hidden="true">
          <span className="public-product__dots"><i /><i /><i /></span>
          <span>Ứng dụng Heart-iot</span>
        </div>
        <img
          src="/images/home/overview.webp"
          srcSet="/images/home/overview-650.webp 650w, /images/home/overview.webp 1100w"
          sizes="(max-width: 767px) 86vw, 54vw"
          width="1100" height="800" fetchPriority="high"
          alt="Trang Sức khỏe: cảnh báo, số đo trong ngày và tình trạng thiết bị từ dữ liệu mô phỏng"
        />
      </div>
      <figcaption><span aria-hidden="true" /> Ảnh ứng dụng · Dữ liệu mô phỏng</figcaption>
    </figure>
  );
}
