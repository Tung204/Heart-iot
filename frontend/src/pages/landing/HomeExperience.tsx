import { useRef, useState, type KeyboardEvent } from 'react';

const FEATURES = [
  {
    key: 'overview', title: 'Theo dõi',
    text: 'Nhịp tim, vận động và kết nối thiết bị của người thân.',
    heading: 'Số đo, xu hướng và thiết bị',
    detail: 'Xem tổng hợp hôm nay, xu hướng và thời điểm cập nhật. Khoảng thiếu dữ liệu được hiển thị rõ.',
    alt: 'Trang Sức khỏe: tổng hợp nhịp tim, vận động và kết nối thiết bị từ dữ liệu mô phỏng',
  },
  {
    key: 'alerts', title: 'Cảnh báo',
    text: 'Cảnh báo do hệ thống tạo, không phụ thuộc trợ lý.',
    heading: 'Biết ai đang hỗ trợ',
    detail: 'Xem trạng thái cảnh báo, người đang hỗ trợ và liên hệ khẩn cấp theo quyền được chia sẻ.',
    alt: 'Chi tiết cảnh báo nghi ngã đang mở và nút Gọi liên hệ khẩn cấp, với dữ liệu mô phỏng',
  },
  {
    key: 'today', title: 'Trợ lý AI',
    text: 'Hỏi trợ lý AI về số liệu của người thân.',
    heading: 'Hỏi về số liệu được chia sẻ',
    detail: 'Hỏi về số liệu được chia sẻ. Câu trả lời ghi rõ nguồn và giới hạn của dữ liệu.',
    alt: 'Trang Hôm nay: thông tin cần chú ý và ô hỏi trợ lý AI với hồ sơ mô phỏng',
  },
] as const;

/** Tab chỉ đổi khi được chọn; hỗ trợ các phím mũi tên và Home/End. */
export function HomeFeatures() {
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const feature = FEATURES[selected]!;
  function choose(index: number) {
    setSelected(index);
  }
  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % FEATURES.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + FEATURES.length) % FEATURES.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = FEATURES.length - 1;
    else return;
    event.preventDefault();
    choose(next);
    tabs.current[next]?.focus();
  }
  return (
    <div className="home-explorer" data-step={feature.key}>
      <div className="home-explorer__tabs" role="tablist" aria-orientation="vertical" aria-label="Khám phá tính năng">
        {FEATURES.map((item, index) => (
          <button key={item.key} ref={(element) => { tabs.current[index] = element; }}
            type="button" role="tab" id={`home-tab-${item.key}`}
            aria-selected={selected === index} aria-controls="home-feature-panel"
            tabIndex={selected === index ? 0 : -1}
            onClick={() => choose(index)} onKeyDown={(event) => move(event, index)}>
            <span className="home-explorer__tab-title">{item.title}<span aria-hidden="true">→</span></span>
            <span className="home-explorer__tab-text">{item.text}</span>
          </button>
        ))}
      </div>
      <div className="home-explorer__panel" id="home-feature-panel" role="tabpanel" aria-labelledby={`home-tab-${feature.key}`} tabIndex={0}>
        <div className="home-explorer__description" key={`${feature.key}-copy`}>
          <h3>{feature.heading}</h3>
          <p>{feature.detail}</p>
          <p className="home-explorer__caption">Ảnh chụp ứng dụng với dữ liệu mô phỏng.</p>
        </div>
        <div className="home-explorer__screen">
          {FEATURES.map((item, index) => (
            <img key={item.key} src={`/images/home/${item.key}.webp`} srcSet={`/images/home/${item.key}-650.webp 650w, /images/home/${item.key}.webp 1100w`} sizes="(max-width: 767px) 90vw, 60vw" alt={item.alt} width="1100" height="800" loading="lazy" hidden={selected !== index} />
          ))}
        </div>
      </div>
    </div>
  );
}
