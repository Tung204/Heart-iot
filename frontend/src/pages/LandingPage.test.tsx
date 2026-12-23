import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  SESSION,
  errorEnvelope,
  me401Response,
  mockResponse,
  renderApp,
} from '../test/utils';

const HERO_NOTE =
  'Dữ liệu mô phỏng · cảnh báo chỉ hiện khi web đang kết nối · không tự gọi cấp cứu · không thay thế cấp cứu.';
const SESSION_UNKNOWN = 'Không kiểm tra được phiên đăng nhập.';

// FR-01: giữ contract phiên/CTA/an toàn; homepage Taste thay trình bày v7.
describe('LandingPage', () => {
  it('khách: một H1, một câu giá trị, CTA đúng đích và dòng giới hạn sau CTA', async () => {
    renderApp('/', () => me401Response());

    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName('Theo dõi sức khỏe gia đình');
    expect(
      screen.getByText('Xem nhịp tim và vận động của người thân, nhận cảnh báo và biết ai đang hỗ trợ.'),
    ).toBeInTheDocument();

    const registerLinks = await screen.findAllByRole('link', { name: 'Đăng ký' });
    expect(registerLinks).toHaveLength(1);
    const registerLink = registerLinks[0]!;
    expect(registerLink).toHaveAttribute('href', '/register');
    const loginLinks = screen.getAllByRole('link', { name: 'Đăng nhập' });
    expect(loginLinks).toHaveLength(1);
    expect(loginLinks[0]).toHaveAttribute('href', '/login');

    // Header có logo và mục lục trong trang; CTA tài khoản chỉ nằm ở hero.
    const header = document.querySelector('header.site-header') as HTMLElement | null;
    expect(header).not.toBeNull();
    if (header) {
      expect(within(header).getAllByRole('link')).toHaveLength(6);
      expect(within(header).getByRole('link', { name: 'Khám phá' })).toHaveAttribute('href', '#landing-rows-title');
      expect(within(header).getByRole('link', { name: 'Theo dõi sức khỏe' })).toHaveAttribute(
        'href',
        '/',
      );
      expect(within(header).getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/login');
      expect(within(header).getByRole('link', { name: 'Đăng ký' })).toHaveAttribute('href', '/register');
    }

    // Dòng giới hạn nằm trong hero, sau CTA chính, đủ bốn ý và không bị rút gọn.
    const note = screen.getByText(HERO_NOTE);
    expect(note.closest('.landing-hero')).not.toBeNull();
    expect(
      registerLink.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(note).toHaveTextContent('Dữ liệu mô phỏng');
    expect(note).toHaveTextContent('cảnh báo chỉ hiện khi web đang kết nối');
    expect(note).toHaveTextContent('không tự gọi cấp cứu');
    expect(note).toHaveTextContent('không thay thế cấp cứu');

    // Sơ đồ vẫn giải thích đường đi dữ liệu trong phần kết nối.
    expect(document.querySelector('figure.landing-map')).not.toBeNull();
    expect(screen.getByText('Dữ liệu từ thiết bị tới người hỗ trợ và trợ lý AI.')).toBeInTheDocument();
    expect(screen.getByText('Người hỗ trợ · Trợ lý AI')).toBeInTheDocument();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.queryByText(/An Nhiên/)).toBeNull();
    expect(screen.queryByText(/bản demo|đồ án|giảng viên|nghiệm thu|chưa được duyệt/i)).toBeNull();
    // Không hứa năng lực y tế/AI chưa có.
    expect(document.body.textContent).not.toMatch(/chẩn đoán|điều trị|tự gọi cấp cứu thay bạn/i);
  });

  it('khám phá ba tính năng bằng chuột và bàn phím, giữ đúng ảnh và nhãn nguồn', async () => {
    renderApp('/', () => me401Response());
    const user = userEvent.setup();

    expect(
      screen.getByRole('heading', { level: 2, name: 'Xem ứng dụng' }),
    ).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(screen.getByText('Nhịp tim, vận động và kết nối thiết bị của người thân.')).toBeInTheDocument();
    expect(screen.getByText('Cảnh báo do hệ thống tạo, không phụ thuộc trợ lý.')).toBeInTheDocument();
    expect(screen.getByText('Hỏi trợ lý AI về số liệu của người thân.')).toBeInTheDocument();
    const panel = screen.getByRole('tabpanel');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(within(panel).getByRole('img')).toHaveAttribute('src', '/images/home/overview.webp');
    expect(within(panel).getByText('Ảnh chụp ứng dụng với dữ liệu mô phỏng.')).toBeInTheDocument();
    await user.click(tabs[1]!);
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[0]).toHaveAttribute('tabindex', '-1');
    expect(within(panel).getByRole('img')).toHaveAttribute('src', '/images/home/alerts.webp');
    await user.keyboard('{ArrowRight}');
    expect(tabs[2]).toHaveFocus();
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
    expect(within(panel).getByRole('img')).toHaveAttribute('src', '/images/home/today.webp');
    await user.keyboard('{Home}');
    expect(tabs[0]).toHaveFocus();
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{End}');
    expect(tabs[2]).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(tabs[0]).toHaveFocus();
  });

  it('đã đăng nhập thì chỉ có đúng một CTA mở ứng dụng', async () => {
    renderApp('/', () => mockResponse({ user: SESSION.user }));

    const openAppLinks = await screen.findAllByRole('link', { name: 'Mở ứng dụng' });
    expect(openAppLinks).toHaveLength(1);
    expect(openAppLinks[0]).toHaveAttribute('href', '/app');
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'Đăng ký' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Đăng nhập' })).toBeNull();
    });
  });

  it('đang kiểm tra phiên: chỉ báo tải có aria-busy, không nhấp nháy CTA khách', async () => {
    let resolveMe!: (response: Response) => void;
    const mePending = new Promise<Response>((resolve) => {
      resolveMe = resolve;
    });
    renderApp('/', (url) => (String(url).endsWith('/me') ? mePending : mockResponse({})));

    const loading = screen.getByRole('status');
    expect(loading).toHaveAttribute('aria-busy', 'true');
    expect(loading).toHaveTextContent('Đang kiểm tra phiên đăng nhập…');
    expect(screen.queryByRole('link', { name: 'Đăng ký' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Đăng nhập' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Thử lại/ })).toBeNull();
    expect(document.querySelector('.landing-hero__actions')?.querySelectorAll('a')).toHaveLength(0);

    resolveMe(me401Response());
    expect(await screen.findByRole('link', { name: 'Đăng ký' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('Đang kiểm tra phiên đăng nhập…')).toBeNull();
    });
  });

  it('lỗi máy chủ khi kiểm phiên: báo rõ, giữ cả đăng nhập và đăng ký, có thử lại', async () => {
    let calls = 0;
    renderApp('/', () => {
      calls += 1;
      return calls === 1
        ? mockResponse(errorEnvelope('Máy chủ đang gặp lỗi.', 'INTERNAL'), 500)
        : me401Response();
    });

    const message = await screen.findByText(SESSION_UNKNOWN);
    const session = message.closest('.landing-session') as HTMLElement | null;
    expect(session).not.toBeNull();
    if (!session) return;

    // Không giả làm khách: CTA khách nằm trong khối lỗi, không nằm trong hàng CTA.
    expect(document.querySelector('.landing-hero__actions')?.querySelectorAll('a')).toHaveLength(0);
    expect(
      within(session)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Đăng nhập', '/login'],
      ['Đăng ký', '/register'],
    ]);
    expect(within(session).getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Mở ứng dụng' })).toBeNull();

    // Thử lại → máy chủ trả 401 → chuyển về đúng trạng thái khách.
    const user = userEvent.setup();
    await user.click(within(session).getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      expect(screen.queryByText(SESSION_UNKNOWN)).toBeNull();
    });
    expect(screen.getAllByRole('link', { name: 'Đăng ký' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Đăng nhập' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Thử lại/ })).toBeNull();
  });
});
