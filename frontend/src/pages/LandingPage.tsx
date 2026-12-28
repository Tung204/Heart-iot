import type { MeasurementSeriesPoint } from '@heart-iot/contracts/measurements';
import { Button, ButtonLink } from '../components/Button';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { SkipLink } from '../components/SkipLink';
import { useMe } from '../features/auth/useAuth';
import { DayTimeline } from '../features/today/DayTimeline';
import { isUnauthorizedError } from '../lib/api';
import '../features/today/today.css';
import '../styles/public.css';

/**
 * Dòng giới hạn ngay dưới CTA. Phải giữ đủ bốn ý: dữ liệu mô phỏng, cảnh báo chỉ
 * có khi web đang kết nối, không tự gọi cấp cứu và không thay thế cấp cứu.
 */
export const HERO_SAFETY_NOTE =
  'Dữ liệu mô phỏng · cảnh báo chỉ hiện khi web đang kết nối · không tự gọi cấp cứu · không thay thế cấp cứu.';

const INFO_ROWS = [
  {
    icon: 'device',
    title: 'Theo dõi',
    text: 'Xem nhịp tim, bước chân mỗi ngày. In ra khi đi khám.',
  },
  {
    icon: 'alert',
    title: 'Cảnh báo',
    text: 'Nghi ngã hoặc bấm SOS là cả nhà thấy ngay, kèm nút gọi.',
  },
  {
    icon: 'assistant',
    title: 'Trợ lý',
    text: 'Nói một câu là đặt xong lịch nhắc thuốc.',
  },
] as const;

type InfoIcon = (typeof INFO_ROWS)[number]['icon'];

/** Biểu tượng nét mảnh cho ba hàng thông tin — chỉ để phân biệt nhanh. */
function RowIcon({ name }: { name: InfoIcon }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  if (name === 'device') {
    return (
      <svg {...common}>
        <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
        <path d="M10.5 18.5h3" />
      </svg>
    );
  }
  if (name === 'alert') {
    return (
      <svg {...common}>
        <path d="M12 3.5 2.8 19a1.6 1.6 0 0 0 1.4 2.4h15.6A1.6 1.6 0 0 0 21.2 19L12 3.5Z" />
        <path d="M12 9v4.5M12 17h.01" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M21 11.6a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.7-.8L3 21l1.8-5A8.3 8.3 0 0 1 3 11.6 8.4 8.4 0 0 1 12 3.2a8.4 8.4 0 0 1 9 8.4Z" />
      <path d="M8.5 11.6h.01M12 11.6h.01M15.5 11.6h.01" strokeWidth="2.4" />
    </svg>
  );
}

const PREVIEW_DATE = '2026-01-05';
const PREVIEW_NOW = 17 * 60 + 20;

/** Đường nhịp tim minh họa: thấp khi ngủ, cao hơn lúc đi bộ sáng và chiều. */
const PREVIEW_POINTS: MeasurementSeriesPoint[] = Array.from({ length: PREVIEW_NOW / 10 }, (_, index) => {
  const minute = index * 10;
  const bump = (center: number, width: number, height: number) =>
    height * Math.exp(-(((minute - center) / width) ** 2));
  const bpm =
    59 + (minute > 330 ? 9 : 0) + bump(400, 45, 14) + bump(960, 55, 17) + 2.4 * Math.sin(index * 1.7) + 1.6 * Math.sin(index * 0.6);
  const at = (offset: number) => new Date(Date.UTC(2026, 0, 5, 0, minute + offset)).toISOString();
  return { from: at(0), to: at(10), avgBpm: bpm, minBpm: bpm - 3, maxBpm: bpm + 3, validSamples: 1 };
});

export function LandingPage() {
  const me = useMe();
  const user = me.data?.user ?? null;
  // Chưa biết phiên (đang tải) hoặc lỗi máy chủ: không hiện CTA khách để tránh
  // người đã đăng nhập bấm nhầm "Tạo tài khoản".
  const sessionFailed = me.isError && !isUnauthorizedError(me.error);
  const guest = !user && !me.isPending && !sessionFailed;

  return (
    <div className="public">
      <SkipLink />
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        <section className="landing-hero" aria-labelledby="hero-title">
          <div className="container landing-hero__inner">
            <div className="landing-hero__copy">
              <h1 id="hero-title" className="landing-hero__title">
                Biết <span>người thân</span> <span>ở nhà</span> có ổn không
              </h1>
              <p className="landing-hero__lead">
                Xem nhịp tim, nhận cảnh báo té ngã và nhắc thuốc cho ông bà, cha mẹ từ xa.
              </p>

              {me.isPending ? (
                // Đang kiểm phiên: chỉ báo tải, không render CTA để CTA không nhấp nháy.
                <p className="landing-session" role="status" aria-busy="true">
                  Đang kiểm tra phiên đăng nhập…
                </p>
              ) : null}

              <div className="landing-hero__actions">
                {user ? <ButtonLink to="/app">Mở ứng dụng</ButtonLink> : null}
                {guest ? (
                  <>
                    <ButtonLink to="/register">Tạo tài khoản</ButtonLink>
                    <ButtonLink to="/login" variant="secondary">
                      Đăng nhập
                    </ButtonLink>
                  </>
                ) : null}
              </div>

              {sessionFailed ? (
                // Không kiểm tra được phiên ≠ khách: giữ đường vào và cho thử lại.
                // Nếu đã có người dùng trong bộ đệm thì không mời đăng nhập/đăng ký lại.
                <div className="landing-session">
                  <p role="status">Không kiểm tra được phiên đăng nhập.</p>
                  <div className="landing-session__actions">
                    {!user ? (
                      <>
                        <ButtonLink to="/login" variant="secondary">
                          Đăng nhập
                        </ButtonLink>
                        <ButtonLink to="/register" variant="secondary">
                          Tạo tài khoản
                        </ButtonLink>
                      </>
                    ) : null}
                    <Button
                      variant="subtle"
                      onClick={() => void me.refetch()}
                      disabled={me.isFetching}
                    >
                      {me.isFetching ? 'Đang thử lại…' : 'Thử lại'}
                    </Button>
                  </div>
                </div>
              ) : null}

              <p className="landing-hero__note">{HERO_SAFETY_NOTE}</p>
            </div>

            <figure className="landing-preview">
              <figcaption className="landing-preview__head">
                <strong>Một ngày của bà</strong>
                <span>Hình minh họa</span>
              </figcaption>
              <DayTimeline
                date={PREVIEW_DATE}
                timezone="UTC"
                points={PREVIEW_POINTS}
                gaps={[]}
                reminders={[]}
                alerts={[]}
                nowMinute={PREVIEW_NOW}
              />
              <ul className="landing-preview__events" role="list">
                <li>
                  <time>07:00</time> Uống thuốc huyết áp <span>Đã làm</span>
                </li>
                <li>
                  <time>16:00</time> Đi bộ nhẹ buổi chiều <span>Đã làm</span>
                </li>
              </ul>
            </figure>
          </div>
        </section>

        <section className="landing-rows" aria-labelledby="landing-rows-title">
          <div className="container">
            <h2 id="landing-rows-title" className="landing-rows__title">
              Ba việc ứng dụng làm giúp bạn
            </h2>
            <ul className="landing-rows__list" role="list">
              {INFO_ROWS.map((row) => (
                <li className="landing-row" key={row.title}>
                  <span className="landing-row__icon">
                    <RowIcon name={row.icon} />
                  </span>
                  <h3 className="landing-row__title">{row.title}</h3>
                  <p className="landing-row__text">{row.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
