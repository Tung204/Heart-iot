'use client';

import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';

const HomeMotion = lazy(() => import('./HomeMotion'));

/** Chỉ tải engine khi màn rộng và người dùng cho phép chuyển động. */
export function HomeMotionGate({ scope }: { scope: RefObject<HTMLDivElement | null> }) {
  const [mode, setMode] = useState<'pending' | 'desktop' | 'static' | 'reduced'>('pending');
  useEffect(() => {
    if (!window.matchMedia) return;
    const desktop = window.matchMedia('(min-width: 900px)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () =>
      setMode(reduced.matches ? 'reduced' : desktop.matches ? 'desktop' : 'static');
    update();
    desktop.addEventListener('change', update);
    reduced.addEventListener('change', update);
    return () => {
      desktop.removeEventListener('change', update);
      reduced.removeEventListener('change', update);
    };
  }, []);
  useEffect(() => {
    const element = scope.current;
    if (!element || mode === 'desktop' || mode === 'pending') return;
    element.dataset.motionState = mode;
    return () => {
      delete element.dataset.motionState;
    };
  }, [mode, scope]);
  return mode === 'desktop' ? (
    <HomeMotionBoundary>
      <Suspense fallback={null}>
        <HomeMotion scope={scope} />
      </Suspense>
    </HomeMotionBoundary>
  ) : null;
}

/** Motion là phần tăng cường; lỗi tải chunk không được làm mất nội dung/CTA. */
export class HomeMotionBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Nội dung luôn đọc được; HomeMotion tăng cường chuyển động sau khi tải. */
export function HomeReveal({
  children,
  className,
  labelledBy,
}: {
  children: ReactNode;
  className: string;
  labelledBy: string;
}) {
  return (
    <section className={`home-reveal ${className}`} aria-labelledby={labelledBy}>
      {children}
    </section>
  );
}

const FEATURES = [
  {
    key: 'overview',
    title: 'Theo dõi',
    text: 'Nhịp tim, vận động và kết nối thiết bị của người thân.',
    heading: 'Biết điều gì đang diễn ra.',
    detail:
      'Xem tổng hợp hôm nay, xu hướng và thời điểm cập nhật. Khoảng thiếu dữ liệu được hiển thị rõ.',
    alt: 'Trang Sức khỏe: tổng hợp nhịp tim, vận động và kết nối thiết bị từ dữ liệu mô phỏng',
  },
  {
    key: 'alerts',
    title: 'Cảnh báo',
    text: 'Cảnh báo do hệ thống tạo, không phụ thuộc trợ lý.',
    heading: 'Cảnh báo rõ ràng, bước tiếp theo cũng vậy.',
    detail:
      'Xem trạng thái cảnh báo, người đang hỗ trợ và liên hệ khẩn cấp theo quyền được chia sẻ.',
    alt: 'Trang Cảnh báo: sự kiện nghi ngã đang mở trong dữ liệu mô phỏng',
  },
  {
    key: 'today',
    title: 'Trợ lý AI',
    text: 'Hỏi trợ lý AI về số liệu của người thân.',
    heading: 'Hỏi về dữ liệu đang được chia sẻ.',
    detail: 'Hỏi về số liệu được chia sẻ. Câu trả lời ghi rõ nguồn và giới hạn của dữ liệu.',
    alt: 'Trang Hôm nay: thông tin cần chú ý và ô hỏi trợ lý AI với hồ sơ mô phỏng',
  },
] as const;

/** Tabs thủ công dạng Cinema Bento Stage. Bàn phím: trái/phải, Home/End, Enter/Space. */
export function HomeFeatures() {
  const explorer = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const feature = FEATURES[selected]!;

  function choose(index: number) {
    setSelected(index);
  }

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    if (event.key === 'ArrowRight') next = (index + 1) % FEATURES.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + FEATURES.length) % FEATURES.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = FEATURES.length - 1;
    else return;
    event.preventDefault();
    choose(next);
    tabs.current[next]?.focus();
  }

  return (
    <div ref={explorer} className="home-explorer" data-step={feature.key}>
      <div className="home-explorer__tabs" role="tablist" aria-label="Khám phá tính năng">
        {FEATURES.map((item, index) => (
          <button
            key={item.key}
            ref={(element) => {
              tabs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`home-tab-${item.key}`}
            aria-selected={selected === index}
            aria-controls="home-feature-panel"
            tabIndex={selected === index ? 0 : -1}
            onClick={() => choose(index)}
            onKeyDown={(event) => move(event, index)}
          >
            <span className="home-explorer__tab-title">
              {item.title}
              <span aria-hidden="true">→</span>
            </span>
            <span className="home-explorer__tab-text">{item.text}</span>
          </button>
        ))}
      </div>

      <div
        className="home-explorer__panel"
        id="home-feature-panel"
        role="tabpanel"
        aria-labelledby={`home-tab-${feature.key}`}
        tabIndex={0}
      >
        <div className="home-explorer__stage-glow" aria-hidden="true" />
        <div className="home-explorer__description" key={`${feature.key}-copy`}>
          <p className="home-explorer__scene" aria-hidden="true">
            {feature.title}
          </p>
          <h3>{feature.heading}</h3>
          <p>{feature.detail}</p>
          <p className="home-explorer__caption">Ảnh chụp ứng dụng với dữ liệu mô phỏng.</p>
        </div>
        <div className="home-explorer__screen">
          <div className="home-explorer__screen-inner">
            {FEATURES.map((item, index) => (
              <img
                key={item.key}
                src={`/images/home/${item.key}.webp`}
                srcSet={`/images/home/${item.key}-650.webp 650w, /images/home/${item.key}.webp 1100w`}
                sizes="(max-width: 767px) calc(100vw - 64px), (max-width: 1100px) 62vw, 820px"
                alt={item.alt}
                width="1100"
                height="800"
                loading="lazy"
                hidden={selected !== index}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
