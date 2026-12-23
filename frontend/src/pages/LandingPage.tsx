import { Button, ButtonLink } from '../components/Button';
import { SiteHeader } from '../components/SiteHeader';
import { SkipLink } from '../components/SkipLink';
import { PublicThemeSelect, usePublicTheme } from '../components/PublicTheme';
import { PublicProductVisual } from '../components/PublicProductVisual';
import { useMe } from '../features/auth/useAuth';
import { isUnauthorizedError } from '../lib/api';
import { HomeFeatures } from './landing/HomeExperience';
import '../styles/public.css';
import '../styles/public-identity.css';
import '../styles/home.css';

export const HERO_SAFETY_NOTE =
  'Dữ liệu mô phỏng · cảnh báo chỉ hiện khi web đang kết nối · không tự gọi cấp cứu · không thay thế cấp cứu.';

const FLOW_STEPS = [
  { label: 'Thiết bị', hint: 'Nhịp tim, vận động, kết nối' },
  { label: 'Dữ liệu · Cảnh báo', hint: 'Theo người được chọn' },
  { label: 'Người hỗ trợ · Trợ lý AI', hint: 'Cùng xem và phối hợp' },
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
  const me = useMe();
  const [theme, setTheme] = usePublicTheme();
  const user = me.data?.user ?? null;
  const sessionFailed = me.isError && !isUnauthorizedError(me.error);
  const guest = !user && !me.isPending && !sessionFailed;

  return (
    <div className="public public-identity home" data-theme={theme}>
      <SkipLink />
      <SiteHeader>
        <nav className="home-nav" aria-label="Nội dung trang chủ">
          <a href="#landing-rows-title">Khám phá</a>
          <a href="#home-connection-title">Kết nối</a>
          <a href="#home-questions-title">Câu hỏi</a>
        </nav>
        <div className="home-header-actions">
          {user ? (
            <ButtonLink to="/app" variant="subtle">Mở ứng dụng</ButtonLink>
          ) : guest ? (
            <>
              <ButtonLink to="/login" variant="subtle">Đăng nhập</ButtonLink>
              <ButtonLink to="/register" size="sm">Đăng ký</ButtonLink>
            </>
          ) : null}
        </div>
      </SiteHeader>
      <main id="main" tabIndex={-1}>
        <section className="landing-hero home-hero" aria-labelledby="hero-title">
          <div className="container home-hero__inner">
            <div className="landing-hero__copy home-hero__copy">
              <p className="home-kicker"><span aria-hidden="true" /> Chăm sóc người thân</p>
              <h1 id="hero-title" className="home-hero__title">Theo dõi <span>sức khỏe</span> <span>gia đình</span></h1>
              <p className="home-hero__lead">Xem nhịp tim và vận động của người thân, nhận cảnh báo và biết ai đang hỗ trợ.</p>
              <div className="landing-hero__actions home-hero__actions">
                {guest ? <a className="home-hero__explore" href="#landing-rows-title">Xem cách hoạt động <span aria-hidden="true">↓</span></a> : null}
              </div>
              {me.isPending ? <p className="home-session--loading" role="status" aria-busy="true">Đang kiểm tra phiên đăng nhập…</p> : null}
              {sessionFailed ? <div className="landing-session"><p role="status">Không kiểm tra được phiên đăng nhập.</p><div className="landing-session__actions"><ButtonLink to="/login" variant="secondary">Đăng nhập</ButtonLink><ButtonLink to="/register" variant="secondary">Đăng ký</ButtonLink><Button variant="subtle" onClick={() => void me.refetch()} disabled={me.isFetching}>{me.isFetching ? 'Đang thử lại…' : 'Thử lại'}</Button></div></div> : null}
              <p className="home-hero__note">{HERO_SAFETY_NOTE}</p>
            </div>
            <div className="home-hero__visual"><PublicProductVisual /></div>
          </div>
        </section>

        <section className="home-features" aria-labelledby="landing-rows-title">
          <div className="container">
            <div className="home-section-heading">
              <h2 id="landing-rows-title">Xem ứng dụng</h2>
              <p>Xem cách ứng dụng trình bày số đo, xử lý cảnh báo và trả lời câu hỏi.</p>
            </div>
            <HomeFeatures />
          </div>
        </section>

        <section className="home-connection" aria-labelledby="home-connection-title">
          <div className="container">
            <div className="home-connection__heading">
              <h2 id="home-connection-title">Chia sẻ theo từng quyền</h2>
              <p>Chủ hồ sơ quyết định ai được xem số đo và ai được nhận cảnh báo.</p>
            </div>
            <div className="home-connection__inner">
              <figure className="landing-map home-flow" aria-labelledby="landing-map-caption">
                <ol className="home-flow__list" role="list">
                  {FLOW_STEPS.map((step, index) => (
                    <li key={step.label}>
                      <span className="home-flow__index" aria-hidden="true">0{index + 1}</span>
                      <span className="home-flow__label">{step.label}</span>
                      <span className="home-flow__hint">{step.hint}</span>
                    </li>
                  ))}
                </ol>
                <figcaption id="landing-map-caption">Dữ liệu từ thiết bị tới người hỗ trợ và trợ lý AI.</figcaption>
              </figure>
              <div className="home-permissions">
                <div><span className="home-permissions__check" aria-hidden="true">✓</span><div><h3>Chọn ai được xem gì</h3><p>Xem số đo và nhận cảnh báo là hai quyền riêng biệt.</p></div></div>
                <div><span className="home-permissions__check" aria-hidden="true">✓</span><div><h3>Chủ động thay đổi</h3><p>Chủ hồ sơ có thể thu hồi quyền chia sẻ khi cần.</p></div></div>
              </div>
            </div>
          </div>
        </section>

        <section className="home-questions" aria-labelledby="home-questions-title">
          <div className="container home-questions__inner">
            <h2 id="home-questions-title">Câu hỏi thường gặp</h2>
            <div className="home-questions__list">
              {QUESTIONS.map((question) => <details key={question.title}><summary>{question.title}<span className="home-question-mark" aria-hidden="true" /></summary><p>{question.text}</p></details>)}
            </div>
          </div>
        </section>
      </main>
      <footer className="home-footer">
        <div className="container home-footer__inner">
          <p><strong>Heart-iot</strong><span>Theo dõi sức khỏe gia đình</span></p>
          <div className="home-footer__actions">
            <PublicThemeSelect theme={theme} onChange={setTheme} />
            <a href="#main">Về đầu trang <span aria-hidden="true">↑</span></a>
          </div>
        </div>
      </footer>
    </div>
  );
}
