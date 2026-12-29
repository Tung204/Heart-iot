'use client';

import { Component, lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';

const HomeMotion = lazy(() => import('./HomeMotion'));

/** Chỉ tải engine khi màn rộng và người dùng cho phép chuyển động. */
export function HomeMotionGate({ scope }: { scope: RefObject<HTMLDivElement | null> }) {
  const [mode, setMode] = useState<'pending' | 'desktop' | 'static' | 'reduced'>('pending');
  useEffect(() => {
    if (!window.matchMedia) return;
    const desktop = window.matchMedia('(min-width: 900px)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setMode(reduced.matches ? 'reduced' : desktop.matches ? 'desktop' : 'static');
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
    return () => { delete element.dataset.motionState; };
  }, [mode, scope]);
  return mode === 'desktop'
    ? <HomeMotionBoundary><Suspense fallback={null}><HomeMotion scope={scope} /></Suspense></HomeMotionBoundary>
    : null;
}

/** Motion là phần tăng cường; lỗi tải chunk không được làm mất nội dung/CTA. */
export class HomeMotionBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

/** Nội dung luôn đọc được; HomeMotion tăng cường chuyển động sau khi tải. */
export function HomeReveal({ children, className, labelledBy }: {
  children: ReactNode;
  className: string;
  labelledBy: string;
}) {
  return <section className={`home-reveal ${className}`} aria-labelledby={labelledBy}>{children}</section>;
}

const FEATURES = [
  {
    key: 'today', title: 'Theo dõi',
    text: 'Nhịp tim, bước chân và lịch nhắc trong ngày.',
    heading: 'Cả ngày trên một màn.',
    detail: 'Số đo mới nhất, việc đã làm và việc còn lại. Lúc không có số đo được đánh dấu rõ.',
    alt: 'Trang Hôm nay: nhịp tim, việc trong ngày và vòng đeo, từ dữ liệu mẫu',
  },
  {
    key: 'alerts', title: 'Cảnh báo',
    text: 'Nghi ngã hoặc bấm SOS là cả nhà thấy ngay.',
    heading: 'Biết phải làm gì tiếp.',
    detail: 'Có nút gọi, các bước xử lý khi bị ngã, và ai đang tới giúp.',
    alt: 'Trang Cảnh báo: một cảnh báo nghi ngã kèm nút gọi và các bước xử lý, từ dữ liệu mẫu',
  },
  {
    key: 'assistant', title: 'Trợ lý AI',
    text: 'Hỏi về số đo, hoặc nói một câu là đặt xong lịch.',
    heading: 'Nói như nói với người nhà.',
    detail: 'Hỏi tình hình, hỏi cách chăm sóc, nhờ đặt lịch nhắc hoặc chụp đơn thuốc.',
    alt: 'Trang Trợ lý: một câu hỏi về nhịp tim và câu trả lời kèm biểu đồ, từ dữ liệu mẫu',
  },
] as const;

/** Tabs thủ công, không tự chuyển. Bàn phím: trái/phải, Home/End, Enter/Space. */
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
      <div className="home-explorer__top">
        <p className="home-explorer__scene" key={feature.key} aria-hidden="true">{feature.title}<span>.</span></p>
      <div className="home-explorer__tabs" role="tablist" aria-label="Khám phá tính năng">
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
      </div>
      <div className="home-explorer__panel" id="home-feature-panel" role="tabpanel" aria-labelledby={`home-tab-${feature.key}`} tabIndex={0}>
        <div className="home-explorer__description" key={`${feature.key}-copy`}>
          <h3>{feature.heading}</h3>
          <p>{feature.detail}</p>
          <p className="home-explorer__caption">Ảnh chụp ứng dụng với dữ liệu mẫu.</p>
        </div>
        <div className="home-explorer__screen">
          {FEATURES.map((item, index) => (
            <img key={item.key} src={`/images/home/${item.key}.webp`} srcSet={`/images/home/${item.key}-650.webp 650w, /images/home/${item.key}.webp 1100w`} sizes="(max-width: 767px) calc(100vw - 76px), (max-width: 1100px) 55vw, 770px" alt={item.alt} width="1100" height="800" loading="lazy" hidden={selected !== index} />
          ))}
        </div>
      </div>
    </div>
  );
}
