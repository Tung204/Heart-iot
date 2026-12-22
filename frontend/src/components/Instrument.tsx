import { useEffect, useRef, useState, type ReactNode } from 'react';
import './instrument.css';

/**
 * Bộ "đồng hồ máy" của hướng B: mặt số có kim, chữ số kiểu bộ đếm, thanh pin
 * chia đoạn. Mọi phần trong file này là phần NHÌN (aria-hidden); trang gọi phải
 * đưa câu đầy đủ cho trình đọc màn hình (ví dụ qua `srText`).
 *
 * Chuyển động chỉ chạy khi trình duyệt xác nhận `prefers-reduced-motion:
 * no-preference`. Không có matchMedia (jsdom, trình duyệt cũ) ⇒ hiện giá trị
 * cuối ngay, không hẹn giờ.
 */
export function useMotionAllowed(): boolean {
  const [allowed, setAllowed] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: no-preference)');
    const update = (event: MediaQueryListEvent) => setAllowed(event.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return allowed;
}

/**
 * Đếm từ 0 lên giá trị đích theo nấc (45ms/nấc, tối đa 14 nấc) — cảm giác bộ
 * đếm cơ khí. Giá trị null giữ nguyên null.
 */
export function useStepCount(target: number | null, enabled: boolean): number | null {
  const [shown, setShown] = useState<number | null>(enabled ? 0 : target);
  const fromRef = useRef(0);

  useEffect(() => {
    if (target === null) {
      setShown(null);
      return;
    }
    if (!enabled) {
      setShown(target);
      fromRef.current = target;
      return;
    }
    const from = fromRef.current;
    const steps = 14;
    let step = 0;
    let timer = 0;
    const tick = () => {
      step += 1;
      const value = Math.round(from + ((target - from) * step) / steps);
      setShown(step >= steps ? target : value);
      if (step < steps) timer = window.setTimeout(tick, 45);
      else fromRef.current = target;
    };
    timer = window.setTimeout(tick, 45);
    return () => window.clearTimeout(timer);
  }, [target, enabled]);

  return shown;
}

/** Chữ số có số 0 dẫn đầu mờ: 72 → "0" mờ + "72". Thuần phần nhìn. */
export function Digits({
  value,
  width = 3,
  className,
}: {
  value: number | null;
  width?: number;
  className?: string;
}) {
  if (value === null) {
    return (
      <span className={`digits${className ? ` ${className}` : ''}`} aria-hidden="true">
        <span className="digits__ghost">{'-'.repeat(width)}</span>
      </span>
    );
  }
  const text = String(Math.max(0, Math.round(value)));
  const ghost = text.length < width ? '0'.repeat(width - text.length) : '';
  return (
    <span className={`digits${className ? ` ${className}` : ''}`} aria-hidden="true">
      {ghost ? <span className="digits__ghost">{ghost}</span> : null}
      {text}
    </span>
  );
}

const GAUGE = { cx: 120, cy: 120, r: 96, sweep: 240 } as const;

function polar(angleDeg: number, radius: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: GAUGE.cx + radius * Math.sin(rad), y: GAUGE.cy - radius * Math.cos(rad) };
}

function arcPath(radius: number): string {
  const start = polar(-GAUGE.sweep / 2, radius);
  const end = polar(GAUGE.sweep / 2, radius);
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 1 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Mặt số 240° có vạch chia, cung giá trị cam và kim quét có quán tính.
 * `value` null ⇒ kim nằm ở vạch đầu, cung tắt (không bịa số).
 * Không vẽ "vùng bình thường": hệ thống chưa có ngưỡng nhịp tim được duyệt.
 */
export function Gauge({
  value,
  min,
  max,
  majorStep,
  minorStep,
  children,
}: {
  value: number | null;
  min: number;
  max: number;
  majorStep: number;
  minorStep: number;
  /** Nội dung giữa mặt số (chữ số, đơn vị). */
  children?: ReactNode;
}) {
  const motion = useMotionAllowed();
  const [armed, setArmed] = useState(!motion);

  useEffect(() => {
    if (!motion) {
      setArmed(true);
      return;
    }
    const frame = window.requestAnimationFrame(() => setArmed(true));
    return () => window.cancelAnimationFrame(frame);
  }, [motion]);

  const clamped = value === null ? min : Math.min(max, Math.max(min, value));
  const fraction = armed ? (clamped - min) / (max - min) : 0;
  const angle = -GAUGE.sweep / 2 + fraction * GAUGE.sweep;

  const ticks: ReactNode[] = [];
  for (let v = min; v <= max; v += minorStep) {
    const major = (v - min) % majorStep === 0;
    const a = -GAUGE.sweep / 2 + ((v - min) / (max - min)) * GAUGE.sweep;
    const outer = polar(a, GAUGE.r - 11);
    const inner = polar(a, GAUGE.r - (major ? 24 : 17));
    ticks.push(
      <line
        key={`t${v}`}
        className={major ? 'gauge__tick gauge__tick--major' : 'gauge__tick'}
        x1={outer.x}
        y1={outer.y}
        x2={inner.x}
        y2={inner.y}
      />,
    );
    // Nhãn ngoài vành: lòng mặt số để trống cho chữ số lớn.
    if (major) {
      const label = polar(a, GAUGE.r + 15);
      ticks.push(
        <text key={`l${v}`} className="gauge__label" x={label.x} y={label.y + 3.5}>
          {v}
        </text>,
      );
    }
  }

  return (
    <div className="gauge" aria-hidden="true">
      <svg className="gauge__svg" viewBox="-6 -8 252 200" focusable="false">
        <path className="gauge__track" d={arcPath(GAUGE.r)} pathLength={1} />
        <path
          className={`gauge__value${value === null ? ' gauge__value--off' : ''}`}
          d={arcPath(GAUGE.r)}
          pathLength={1}
          style={{ strokeDashoffset: 1 - (value === null ? 0 : fraction) }}
        />
        {ticks}
        {/* Con trỏ chạy trên vành (xoay quanh tâm), không che chữ số ở giữa. */}
        <g className="gauge__needle" style={{ transform: `rotate(${angle}deg)` }}>
          <line x1={GAUGE.cx} y1={GAUGE.cy - GAUGE.r + 30} x2={GAUGE.cx} y2={GAUGE.cy - GAUGE.r - 7} />
          <circle cx={GAUGE.cx} cy={GAUGE.cy - GAUGE.r + 30} r="3.2" />
        </g>
      </svg>
      {children ? <div className="gauge__readout">{children}</div> : null}
    </div>
  );
}

/** Thanh pin 10 đoạn; thấp (≤20%) đổi màu hổ phách. Thuần phần nhìn. */
export function BatterySegments({ percent }: { percent: number | null }) {
  const lit = percent === null ? 0 : Math.round(Math.min(100, Math.max(0, percent)) / 10);
  const low = percent !== null && percent <= 20;
  return (
    <span className={`battery${low ? ' battery--low' : ''}`} aria-hidden="true">
      {Array.from({ length: 10 }, (_, index) => (
        <i
          key={index}
          className={index < lit ? 'is-on' : undefined}
          style={{ animationDelay: `${index * 40}ms` }}
        />
      ))}
    </span>
  );
}
