import { useRef } from 'react';
import { Button, ButtonLink } from '../components/Button';
import { SiteHeader } from '../components/SiteHeader';
import { SkipLink } from '../components/SkipLink';
import { PublicThemeSelect, usePublicTheme } from '../components/PublicTheme';
import { PublicProductVisual } from '../components/PublicProductVisual';
import { useMe } from '../features/auth/useAuth';
import { isUnauthorizedError } from '../lib/api';
import { HomeFeatures, HomeMotionGate, HomeReveal } from './landing/HomeExperience';
import '../styles/public.css';
import '../styles/public-identity.css';
import '../styles/home.css';

export const HERO_SAFETY_NOTE =
  'Dữ liệu mô phỏng · cảnh báo chỉ hiện khi web đang kết nối · không tự gọi cấp cứu · không thay thế cấp cứu.';

const FLOW_STEPS = [
  { label: 'Thiết bị', hint: 'Nhịp tim, vận động, kết nối', symbol: 'device' },
  { label: 'Dữ liệu · Cảnh báo', hint: 'Theo người được chọn', symbol: 'data' },
  { label: 'Người hỗ trợ · Trợ lý AI', hint: 'Cùng xem và phối hợp', symbol: 'people' },
] as const;

const QUESTIONS = [
  {
    title: 'Người thân được xem những gì?',
    text: 'Chủ hồ sơ chọn quyền khi mời người thân. Quyền xem số đo và quyền nhận cảnh báo được chia sẻ riêng.',
  },
  {
    title: 'Đóng trình duyệt có nhận được cảnh báo không?',
    text: 'Hiện tại, cảnh báo chỉ cập nhật khi web đang mở và còn kết nối. Hệ thống không tự gọi cấp cứu.',
  },
  {
    title: 'Trợ lý AI hỗ trợ như thế nào?',
    text: 'Trợ lý giải thích số liệu được chia sẻ. Khi chưa kết nối dịch vụ AI, ứng dụng dùng tóm tắt theo mẫu và ghi rõ nguồn.',
  },
] as const;

export function LandingPage() {
  const root = useRef<HTMLDivElement>(null);
  const me = useMe();
  const [theme, setTheme] = usePublicTheme();
  const user = me.data?.user ?? null;
  const sessionFailed = me.isError && !isUnauthorizedError(me.error);
  const guest = !user && !me.isPending && !sessionFailed;

  return (
    <div ref={root} className="public public-identity home" data-theme={theme}>
      <div className="home-scroll-progress" aria-hidden="true" />
      <HomeMotionGate scope={root} />
      <SkipLink />
      <SiteHeader>
        <nav className="home-nav" aria-label="Nội dung trang chủ">
          <a href="#landing-rows-title">Khám phá</a>
          <a href="#home-connection-title">Kết nối</a>
          <a href="#home-questions-title">Câu hỏi</a>
        </nav>
        <PublicThemeSelect theme={theme} onChange={setTheme} />
      </SiteHeader>
      <main id="main" tabIndex={-1}>
        <section className="landing-hero home-hero" aria-labelledby="hero-title">
          <div className="home-hero__backdrop" aria-hidden="true" />
          <div className="container home-hero__inner">
            <div className="landing-hero__copy home-hero__copy">
              <p className="home-kicker">
                <span className="home-kicker__pulse" aria-hidden="true" />
                Sức khỏe gia đình, được kết nối.
              </p>
              <h1 id="hero-title" className="home-hero__title" aria-label="Hiểu sức khỏe. Gần người thân.">
                <span className="home-hero__line">Hiểu sức khỏe.</span>
                <span className="home-hero__line">Gần người thân.</span>
              </h1>
              <p className="home-hero__lead">
                Theo dõi sức khỏe, nhận cảnh báo và cùng chăm sóc người thân trên một giao diện.
              </p>
              <div className="landing-hero__actions home-hero__actions">
                {user ? (
                  <ButtonLink className="home-cta-primary" to="/app">
                    Mở ứng dụng
                    <span className="home-cta-orb" aria-hidden="true">↗</span>
                  </ButtonLink>
                ) : null}
                {guest ? (
                  <>
                    <ButtonLink className="home-hero__primary-action home-cta-primary" to="/register">
                      Tạo tài khoản
                      <span className="home-cta-orb" aria-hidden="true">↗</span>
                    </ButtonLink>
                    <ButtonLink className="home-cta-secondary" to="/login" variant="secondary">
                      Đăng nhập
                      <span className="home-cta-arrow" aria-hidden="true">→</span>
                    </ButtonLink>
                  </>
                ) : null}
              </div>
              {me.isPending ? (
                <p className="home-session--loading" role="status" aria-busy="true">
                  Đang kiểm tra phiên đăng nhập…
                </p>
              ) : null}
              {sessionFailed ? (
                <div className="landing-session">
                  <p role="status">Không kiểm tra được phiên đăng nhập.</p>
                  <div className="landing-session__actions">
                    <ButtonLink to="/login" variant="secondary">Đăng nhập</ButtonLink>
                    <ButtonLink to="/register" variant="secondary">Tạo tài khoản</ButtonLink>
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
              <p className="home-hero__note">{HERO_SAFETY_NOTE}</p>
            </div>
            <div className="home-hero__visual">
              <PublicProductVisual />
            </div>
          </div>
        </section>

        <HomeReveal className="home-features" labelledBy="landing-rows-title">
          <div className="container">
            <div className="home-section-heading">
              <h2 id="landing-rows-title">
                Một góc nhìn chung.{' '}
                <br />
                <span>Nhiều cách để quan tâm.</span>
              </h2>
              <p>Số đo, cảnh báo và trợ lý được đặt đúng ngữ cảnh, để bạn biết điều gì cần chú ý.</p>
            </div>
            <HomeFeatures />
          </div>
        </HomeReveal>

        <HomeReveal className="home-connection" labelledBy="home-connection-title">
          <div className="container">
            <div className="home-connection__heading">
              <h2 id="home-connection-title">
                Kết nối người thân.{' '}
                <br />
                <span>Giữ quyền riêng tư.</span>
              </h2>
              <p>Chủ hồ sơ quyết định ai được xem số đo và ai được nhận cảnh báo.</p>
            </div>
            <div className="home-connection__bento">
              <figure className="landing-map home-flow home-bento-card" aria-labelledby="landing-map-caption">
                <svg
                  className="home-flow__connector"
                  viewBox="0 0 600 40"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <line x1="90" y1="20" x2="510" y2="20" className="home-flow__track" />
                  <line x1="90" y1="20" x2="510" y2="20" className="home-flow__signal" />
                </svg>
                <ol className="home-flow__list" role="list">
                  {FLOW_STEPS.map((step) => (
                    <li key={step.label}>
                      <span className={`home-flow__symbol home-flow__symbol--${step.symbol}`} aria-hidden="true">
                        <span />
                      </span>
                      <span className="home-flow__label">{step.label}</span>
                      <span className="home-flow__hint">{step.hint}</span>
                    </li>
                  ))}
                </ol>
                <figcaption id="landing-map-caption">
                  Dữ liệu từ thiết bị tới người hỗ trợ và trợ lý AI.
                </figcaption>
              </figure>
              <div className="home-permissions">
                <div className="home-bento-card home-perm-card">
                  <span className="home-permissions__check" aria-hidden="true">✓</span>
                  <div>
                    <h3>Chia sẻ theo từng quyền</h3>
                    <p>Xem số đo và nhận cảnh báo là hai quyền riêng biệt.</p>
                  </div>
                </div>
                <div className="home-bento-card home-perm-card home-perm-card--accent">
                  <span className="home-permissions__check" aria-hidden="true">✓</span>
                  <div>
                    <h3>Chủ động thay đổi</h3>
                    <p>Chủ hồ sơ có thể thu hồi quyền chia sẻ khi cần.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </HomeReveal>

        <HomeReveal className="home-questions" labelledBy="home-questions-title">
          <div className="container home-questions__inner">
            <div className="home-questions__aside">
              <p className="home-questions__label">Trước khi bắt đầu</p>
              <h2 id="home-questions-title">
                Những điều{' '}
                <br />
                <span>bạn muốn biết.</span>
              </h2>
            </div>
            <div className="home-questions__list">
              {QUESTIONS.map((question) => (
                <details key={question.title} className="home-faq-item">
                  <summary>
                    <span>{question.title}</span>
                    <span className="home-question-mark" aria-hidden="true" />
                  </summary>
                  <p>{question.text}</p>
                </details>
              ))}
            </div>
          </div>
        </HomeReveal>
      </main>
      <footer className="home-footer">
        <div className="container home-footer__top">
          <p>
            Cùng chăm sóc.{' '}
            <br />
            <span>Theo cách của gia đình.</span>
          </p>
          <a href="#main" className="home-footer__up" aria-label="Về đầu trang">
            ↑
          </a>
        </div>
        <div className="container home-footer__inner">
          <p className="home-footer__brand">Theo dõi sức khỏe</p>
          <p>Kết nối dữ liệu. Gắn kết người thân.</p>
          <span>Heart IoT</span>
        </div>
      </footer>
    </div>
  );
}
