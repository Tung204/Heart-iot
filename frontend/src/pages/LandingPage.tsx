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

/** Dòng an toàn ngay dưới CTA: cần có mạng, không tự gọi cấp cứu, nguy cấp thì gọi 115. */
export const HERO_SAFETY_NOTE =
  'Cần có mạng để nhận cảnh báo. Ứng dụng không tự gọi cấp cứu, khi nguy cấp hãy gọi 115.';

const FLOW_STEPS = [
  { label: 'Vòng đeo', hint: 'Nhịp tim, bước chân, té ngã', symbol: 'device' },
  { label: 'Ứng dụng', hint: 'Lưu số đo, phát hiện việc cần chú ý', symbol: 'data' },
  { label: 'Cả nhà', hint: 'Cùng xem, ai rảnh thì giúp', symbol: 'people' },
] as const;

const QUESTIONS = [
  {
    title: 'Người thân được xem những gì?',
    text: 'Người quản lý chọn khi mời: xem số đo, nhận cảnh báo, hỏi trợ lý. Đổi hoặc thu hồi lúc nào cũng được.',
  },
  {
    title: 'Đóng trình duyệt có nhận được cảnh báo không?',
    text: 'Có, nếu bật Thông báo trong mục Tài khoản. Máy vẫn cần có mạng, và ứng dụng không tự gọi cấp cứu.',
  },
  {
    title: 'Trợ lý AI giúp được gì?',
    text: 'Hỏi về số đo, cách chăm sóc, hoặc nhờ đặt lịch nhắc bằng lời hay ảnh đơn thuốc. Trợ lý có thể sai và không thay bác sĩ.',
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
      <HomeMotionGate scope={root} />
      <SkipLink />
      <SiteHeader>
        <nav className="home-nav" aria-label="Nội dung trang chủ">
          <a href="#landing-rows-title">Tính năng</a>
          <a href="#home-connection-title">Kết nối</a>
          <a href="#home-questions-title">Câu hỏi</a>
        </nav>
        <PublicThemeSelect theme={theme} onChange={setTheme} />
      </SiteHeader>
      <main id="main" tabIndex={-1}>
        <section className="landing-hero home-hero" aria-labelledby="hero-title">
          <div className="container home-hero__inner">
            <div className="landing-hero__copy home-hero__copy">
              <h1 id="hero-title" className="home-hero__title" aria-label="Hiểu sức khỏe. Gần người thân.">
                <span>Hiểu sức khỏe.</span><span>Gần người thân.</span>
              </h1>
              <p className="home-hero__lead">Xem nhịp tim, nhận cảnh báo té ngã và nhắc thuốc cho ông bà, cha mẹ từ xa.</p>
              <div className="landing-hero__actions home-hero__actions">
                {user ? <ButtonLink to="/app">Mở ứng dụng <span aria-hidden="true">↗</span></ButtonLink> : null}
                {guest ? <><ButtonLink className="home-hero__primary-action" to="/register">Tạo tài khoản <span aria-hidden="true">↗</span></ButtonLink><ButtonLink to="/login" variant="secondary">Đăng nhập <span aria-hidden="true">→</span></ButtonLink></> : null}
              </div>
              {me.isPending ? <p className="landing-session" role="status" aria-busy="true">Đang kiểm tra phiên đăng nhập…</p> : null}
              {sessionFailed ? <div className="landing-session"><p role="status">Không kiểm tra được phiên đăng nhập.</p><div className="landing-session__actions">{user ? null : <><ButtonLink to="/login" variant="secondary">Đăng nhập</ButtonLink><ButtonLink to="/register" variant="secondary">Tạo tài khoản</ButtonLink></>}<Button variant="subtle" onClick={() => void me.refetch()} disabled={me.isFetching}>{me.isFetching ? 'Đang thử lại…' : 'Thử lại'}</Button></div></div> : null}
              <p className="home-hero__note">{HERO_SAFETY_NOTE}</p>
            </div>
            <div className="home-hero__visual"><PublicProductVisual /></div>
          </div>
        </section>

        <HomeReveal className="home-features" labelledBy="landing-rows-title">
          <div className="container">
            <div className="home-section-heading">
              <h2 id="landing-rows-title">Mở ra là biết{' '}<br /><span>người thân có ổn không.</span></h2>
            </div>
            <HomeFeatures />
          </div>
        </HomeReveal>

        <HomeReveal className="home-connection" labelledBy="home-connection-title">
          <div className="container">
            <div className="home-connection__heading">
              <h2 id="home-connection-title">Kết nối người thân.{' '}<br /><span>Giữ quyền riêng tư.</span></h2>
              <p>Mỗi người chỉ thấy phần được chia sẻ.</p>
            </div>
            <div className="home-connection__inner">
              <figure className="landing-map home-flow" aria-labelledby="landing-map-caption">
                <ol className="home-flow__list" role="list">
                  {FLOW_STEPS.map((step) => (
                    <li key={step.label}>
                      <span className={`home-flow__symbol home-flow__symbol--${step.symbol}`} aria-hidden="true"><span /></span>
                      <span className="home-flow__label">{step.label}</span>
                      <span className="home-flow__hint">{step.hint}</span>
                    </li>
                  ))}
                </ol>
                <figcaption id="landing-map-caption">Số đo đi từ vòng đeo tới cả nhà.</figcaption>
              </figure>
              <div className="home-permissions">
                <div><span className="home-permissions__check" aria-hidden="true">✓</span><div><h3>Chia sẻ từng phần</h3><p>Xem số đo và nhận cảnh báo là hai quyền riêng.</p></div></div>
                <div><span className="home-permissions__check" aria-hidden="true">✓</span><div><h3>Đổi ý lúc nào cũng được</h3><p>Sửa hoặc thu hồi quyền chỉ bằng một nút.</p></div></div>
              </div>
            </div>
          </div>
        </HomeReveal>

        <HomeReveal className="home-questions" labelledBy="home-questions-title">
          <div className="container home-questions__inner">
            <div><h2 id="home-questions-title">Những điều{' '}<br /><span>bạn muốn biết.</span></h2></div>
            <div className="home-questions__list">
              {QUESTIONS.map((question) => <details key={question.title}><summary>{question.title}<span className="home-question-mark" aria-hidden="true" /></summary><p>{question.text}</p></details>)}
            </div>
          </div>
        </HomeReveal>
      </main>
      <footer className="home-footer">
        <div className="container home-footer__top"><p>Cùng chăm sóc.{' '}<br /><span>Theo cách của gia đình.</span></p><a href="#main" aria-label="Về đầu trang">↑</a></div>
        <div className="container home-footer__inner"><p className="home-footer__brand">Theo dõi sức khỏe</p></div>
      </footer>
    </div>
  );
}
