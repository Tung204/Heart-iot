import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { Link, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { normalizeCarePermissions } from '@heart-iot/contracts';
import { Alert } from '../components/Alert';
import { AppErrorBoundary } from '../components/AppErrorBoundary';
import { Brand, BrandMark } from '../components/Brand';
import { Button, ButtonLink } from '../components/Button';
import { SkipLink } from '../components/SkipLink';
import { TextSizeToggle } from '../components/TextSizeToggle';
import { OtherPeopleAlertsBanner, useOtherPeopleAlerts } from '../features/alerts/OtherPeopleAlerts';
import { useLogout, useMe } from '../features/auth/useAuth';
import { fetchOpenAlerts } from '../features/dashboard/api';
import { notificationPath } from '../features/notifications/target';
import { useUnreadNotifications } from '../features/notifications/useUnreadNotifications';
import { useSubjectEvents } from '../features/realtime/useSubjectEvents';
import {
  getActiveSubjectId,
  setActiveSubjectId,
  useActiveSubject,
} from '../features/subjects/selection';
import { SubjectContextLine } from '../features/subjects/SubjectSwitcher';
import { useSubjects } from '../features/subjects/useSubjects';
import { describePermissions } from '../features/share/permissions';
import { purgeSubjectData, queryKeys, resetSubjectData } from '../lib/query';
import { NAV_SECTIONS, resolveRouteScope, type NavSection } from './routeScope';

type NavIconName = 'home' | 'alert' | 'health' | 'care' | 'assistant' | 'person' | 'admin';

const NAV_ICONS: Partial<Record<NavSection, NavIconName>> = {
  today: 'home',
  alerts: 'alert',
  health: 'health',
  care: 'care',
  assistant: 'assistant',
  people: 'person',
};

type AccountPlacement = 'sidebar' | 'topbar';

/** Một nguồn duy nhất cho menu tài khoản: desktop ở cuối rail, mobile ở topbar. */
function useIsDesktop(): boolean {
  const supportsMediaQuery = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function';
  const [isDesktop, setIsDesktop] = useState(
    () => supportsMediaQuery() && window.matchMedia('(min-width: 1024px)').matches,
  );

  useEffect(() => {
    if (!supportsMediaQuery()) return;
    const list = window.matchMedia('(min-width: 1024px)');
    const update = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(list.matches);
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, []);

  return isDesktop;
}

const NAV_COLLAPSED_KEY = 'an:nav-collapsed';

/** Menu trái thu gọn còn biểu tượng; nhớ theo máy, chỉ áp dụng ở màn rộng. */
function useNavCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(NAV_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage.setItem(NAV_COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      // Không ghi được thì chỉ giữ trong lần mở này.
    }
  };
  return [collapsed, toggle];
}

/** Số cảnh báo đang mở tải cho badge điều hướng; cùng cỡ với danh sách trên Hôm nay. */
const OPEN_ALERTS_LIMIT = 20;

/**
 * Đưa người dùng về đầu nội dung khi đổi trang trong /app.
 * - Chỉ chạy khi `pathname` đổi; đổi query param cùng trang không cuộn.
 * - POP (tải lần đầu/reload, back/forward) và URL có `#hash`: không can thiệp.
 */
function useResetScrollOnNavigate() {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (navigationType === 'POP' || hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    mainRef.current?.focus({ preventScroll: true });
    // Cố ý chỉ phụ thuộc `pathname`.
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  return mainRef;
}

/**
 * Chuyển trang mềm: chỉ khi `pathname` đổi mới gắn lớp hiện dần (opacity 120ms).
 * Lần tải đầu và mọi render do query/refetch/đổi query param giữ nguyên phần tử.
 */
function useRouteTransition(pathname: string): { path: string; animate: boolean } {
  const [route, setRoute] = useState({ path: pathname, animate: false });
  if (route.path !== pathname) {
    setRoute({ path: pathname, animate: true });
  }
  return route;
}

function NavIcon({ name }: { name: NavIconName }) {
  const paths: Record<NavIconName, ReactNode> = {
    home: <path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" />,
    alert: (
      <>
        <path d="M12 3.5 3.5 19h17z" />
        <path d="M12 9v4.5M12 16.5v.1" />
      </>
    ),
    health: <path d="M3 12h4l2.5-6 4 12 2.5-6H21" />,
    care: (
      <>
        <circle cx="12" cy="12.5" r="8" />
        <path d="M12 8v4.5l3 2M4.5 4 2.5 6M19.5 4l2 2" />
      </>
    ),
    assistant: (
      <>
        <path d="M20.5 11.5a7.8 7.8 0 0 1-8.4 7.6 9 9 0 0 1-3.3-.6L4 20l1.4-4A7.3 7.3 0 0 1 3.7 11.5 7.8 7.8 0 0 1 12.1 4a7.8 7.8 0 0 1 8.4 7.5Z" />
        <path d="M8.5 10h7M8.5 13.3h4.5" />
      </>
    ),
    person: (
      <>
        <circle cx="9" cy="8.5" r="3.2" />
        <path d="M2.8 19.5c0-3.2 2.7-5 6.2-5s6.2 1.8 6.2 5M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.9c2.3.6 3.7 2.2 3.7 4.6" />
      </>
    ),
    admin: (
      <>
        <path d="M12 3 4.5 6v5c0 5 3 8 7.5 10 4.5-2 7.5-5 7.5-10V6z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
  };
  return (
    <svg
      className="shell__nav-icon"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name]}
    </svg>
  );
}

/**
 * Badge số trên mục điều hướng. Con số chỉ là phần nhìn (aria-hidden);
 * trình đọc màn hình đọc câu đầy đủ nên không phụ thuộc màu sắc.
 */
function NavBadge({
  count,
  capped,
  label,
}: {
  count: number;
  /** Còn trang sau (nextCursor) → hiển thị `count+` thay vì số tuyệt đối. */
  capped: boolean;
  label: string;
}) {
  if (count <= 0) return null;
  return (
    <>
      <span className="shell__nav-badge" aria-hidden="true">
        {capped ? `${count}+` : count > 99 ? '99+' : count}
      </span>
      <span className="visually-hidden">{label}</span>
    </>
  );
}

/** Chữ cái đầu cho avatar; không hiện email hay mã định danh. */
function accountInitials(displayName: string | undefined): string {
  const parts = (displayName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '•';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase();
}

/**
 * Hộp hỏi lại đăng xuất đặt trong menu tài khoản.
 * Escape hủy như một dialog nhỏ; focus vào lựa chọn an toàn (Hủy).
 */
function LogoutConfirm({
  pending,
  onConfirm,
  onCancel,
}: {
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  return (
    <div
      className="shell__logout-confirm"
      role="group"
      aria-label="Xác nhận đăng xuất"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onCancel();
      }}
    >
      <p className="shell__logout-confirm-text">Đăng xuất khỏi tài khoản?</p>
      <div className="shell__logout-confirm-actions">
        <Button variant="danger" size="sm" disabled={pending} onClick={onConfirm}>
          {pending ? 'Đang đăng xuất…' : 'Đăng xuất'}
        </Button>
        <Button ref={cancelRef} variant="subtle" size="sm" disabled={pending} onClick={onCancel}>
          Hủy
        </Button>
      </div>
    </div>
  );
}

/**
 * Menu tài khoản gọn ở avatar:
 * - Một bản duy nhất: rail ở desktop, topbar ở mobile.
 * - Tên + vai trò, không email; Tài khoản → /app/settings; Quản trị chỉ admin.
 * - Aa chữ lớn và Đăng xuất (hỏi lại) trong cùng menu; không Studio.
 * - Đóng bằng Escape/click ngoài/focus-out; arrow/Home/End; focus trả trigger.
 */
function AccountMenu({
  user,
  roleLabel,
  isAdmin,
  placement,
  pending,
  logoutError,
  onLogout,
}: {
  user: { displayName: string } | undefined;
  roleLabel: string | null;
  isAdmin: boolean;
  placement: AccountPlacement;
  pending: boolean;
  logoutError: string | null;
  onLogout: () => void;
}) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const logoutRef = useRef<HTMLButtonElement>(null);
  /** Mục cần focus ngay sau khi menu mở (ArrowUp → mục cuối). */
  const initialFocusRef = useRef<'first' | 'last'>('first');

  const displayName = user?.displayName || 'Tài khoản';

  const closeMenu = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setConfirming(false);
    if (returnFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  // Đổi trang thì menu không được dính lại trên màn mới.
  useEffect(() => {
    setOpen(false);
    setConfirming(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"], button:not([disabled])',
      ) ?? [],
    );
    const target = initialFocusRef.current === 'last' ? items[items.length - 1] : items[0];
    target?.focus();
    initialFocusRef.current = 'first';

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeMenu(true);
    };
    const closeOnOutside = (event: Event) => {
      if (!(event.target instanceof Node)) return;
      if (containerRef.current?.contains(event.target)) return;
      closeMenu(false);
    };
    const closeOnFocusOut = (event: FocusEvent) => {
      if (!(event.target instanceof Node)) return;
      if (containerRef.current?.contains(event.target)) return;
      closeMenu(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('mousedown', closeOnOutside);
    document.addEventListener('focusin', closeOnFocusOut);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('mousedown', closeOnOutside);
      document.removeEventListener('focusin', closeOnFocusOut);
    };
  }, [open, closeMenu]);

  const focusMenuItem = (edge: 'first' | 'last') => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"], button:not([disabled])',
      ) ?? [],
    );
    (edge === 'last' ? items[items.length - 1] : items[0])?.focus();
  };

  // ArrowDown/ArrowUp trên trigger đang đóng cũng mở menu (ARIA APG menu button).
  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const edge = event.key === 'ArrowUp' ? 'last' : 'first';
    if (open) {
      if (!confirming) focusMenuItem(edge);
      return;
    }
    initialFocusRef.current = edge;
    setOpen(true);
    setConfirming(false);
  };

  // Điều hướng bằng mũi tên/Home/End cho role="menu" (ARIA APG).
  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (confirming) return;
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"], button:not([disabled])',
      ) ?? [],
    );
    if (items.length === 0) return;
    const activeIndex = items.indexOf(document.activeElement as HTMLElement);
    let nextIndex = 0;
    if (event.key === 'End') nextIndex = items.length - 1;
    else if (event.key === 'ArrowDown')
      nextIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % items.length;
    else if (event.key === 'ArrowUp') {
      nextIndex = activeIndex <= 0 ? items.length - 1 : activeIndex - 1;
    }
    event.preventDefault();
    items[nextIndex]?.focus();
  };

  const accountItemClass = (path: string) => {
    const active = location.pathname === path;
    return `shell__account-item${active ? ' is-active' : ''}`;
  };

  const closeAfterNavigate = () => closeMenu(false);

  return (
    <div className={`shell__account shell__account--${placement}`} ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        className="shell__account-trigger"
        aria-label={`Tài khoản của ${displayName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="shell-account-menu"
        onKeyDown={handleTriggerKeyDown}
        onClick={() => {
          if (open) {
            closeMenu(true);
            return;
          }
          setOpen(true);
          setConfirming(false);
        }}
      >
        <span className="shell__account-avatar" aria-hidden="true">
          {accountInitials(user?.displayName)}
        </span>
        <span className="shell__account-trigger-text">
          <span className="shell__account-trigger-name">{displayName}</span>
          {roleLabel ? <span className="shell__account-trigger-role">{roleLabel}</span> : null}
        </span>
        <span className="shell__account-chevron" aria-hidden="true">
          ▾
        </span>
      </button>

      {open ? (
        <div
          ref={menuRef}
          className="shell__account-menu"
          id="shell-account-menu"
          role="menu"
          aria-label="Tài khoản"
          onKeyDown={handleMenuKeyDown}
        >
          <div className="shell__account-head">
            <p className="shell__account-name">{displayName}</p>
            {roleLabel ? <p className="shell__account-role">{roleLabel}</p> : null}
          </div>

          <Link
            to="/app/settings"
            role="menuitem"
            className={accountItemClass('/app/settings')}
            aria-current={location.pathname === '/app/settings' ? 'page' : undefined}
            onClick={closeAfterNavigate}
          >
            Tài khoản
          </Link>
          {isAdmin ? (
            <Link
              to="/app/admin"
              role="menuitem"
              className={accountItemClass('/app/admin')}
              aria-current={location.pathname === '/app/admin' ? 'page' : undefined}
              onClick={closeAfterNavigate}
            >
              Quản trị
            </Link>
          ) : null}

          <div className="shell__account-row" role="none">
            <TextSizeToggle />
          </div>

          {confirming ? (
            <LogoutConfirm
              pending={pending}
              onConfirm={() => {
                setConfirming(false);
                onLogout();
              }}
              onCancel={() => {
                setConfirming(false);
                requestAnimationFrame(() => logoutRef.current?.focus());
              }}
            />
          ) : (
            <button
              ref={logoutRef}
              type="button"
              role="menuitem"
              className="shell__account-item shell__account-logout"
              disabled={pending}
              onClick={() => setConfirming(true)}
            >
              Đăng xuất
            </button>
          )}

          {logoutError ? (
            <p className="shell__error shell__account-error" role="alert">
              {logoutError}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Khung ứng dụng /app:
 * - Desktop ≥1024px: rail trắng 240px, sáu mục chính ở trên, avatar ở dưới.
 * - <1024px: header gọn (kèm lối vào Trợ lý) + thanh dưới năm mục; không menu "Thêm".
 * - Admin không hồ sơ: nav chỉ Quản trị (tránh các trang sức khỏe 404).
 * - Dòng ngữ cảnh "Người được theo dõi" đặt trên H1, chỉ ở 5 loại trang
 *   subject-scoped (Hôm nay kể cả alias, Sức khỏe, Lịch sử, Cảnh báo, Thiết bị).
 * - Mở SSE cho hồ sơ đang xem khi người xem có quyền nhận cảnh báo; mất SSE →
 *   banner role=status. Thiếu quyền thì không mở stream, không báo mất kết nối.
 * - Bị thu hồi quyền → banner role=alert + dọn cache đúng hồ sơ + điều hướng an toàn.
 */
export function AppShell() {
  const me = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const mainRef = useResetScrollOnNavigate();
  const routeTransition = useRouteTransition(location.pathname);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [revokedInfo, setRevokedInfo] = useState<{ subjectId: string; name: string } | null>(null);

  const subjects = useSubjects();
  const activeSubject = useActiveSubject(subjects.data);
  const user = me.data?.user;
  const isDesktop = useIsDesktop();
  const [navCollapsed, toggleNav] = useNavCollapsed();
  const collapsed = isDesktop && navCollapsed;

  // Danh sách hồ sơ tải lại (SSE, quay lại tab) cho thấy quyền đã đổi: dọn dữ liệu xem
  // theo quyền cũ và nói rõ, để người thân không thắc mắc vì sao mất/thêm một phần.
  const [changedPermissions, setChangedPermissions] = useState<string | null>(null);
  const knownPermissionsRef = useRef(new Map<string, string>());
  useEffect(() => {
    for (const subject of subjects.data ?? []) {
      if (subject.role === 'owner') continue;
      const current = JSON.stringify(normalizeCarePermissions(subject.permissions));
      const known = knownPermissionsRef.current.get(subject.id);
      knownPermissionsRef.current.set(subject.id, current);
      if (known === undefined || known === current) continue;
      resetSubjectData(queryClient, subject.id);
      setChangedPermissions(subject.id);
    }
  }, [subjects.data, queryClient]);
  const changedSubject = subjects.data?.find((subject) => subject.id === changedPermissions);

  const isAdmin = user?.role === 'admin';
  const subjectsData = subjects.data ?? [];
  const adminOnly = isAdmin && subjectsData.length === 0;
  const scope = resolveRouteScope(location.pathname, location.search);
  // Trang ghim theo URL (chi tiết cảnh báo, người xem cùng) tự nói tên người; không hiện
  // hồ sơ đang chọn ở khung để hai tên không mâu thuẫn nhau.
  const showSubject = !adminOnly && scope.context !== 'pinned';

  // Banner thông báo toàn tài khoản: tải 20 giây/lần (tab ẩn thì dừng)
  // hoặc ngay khi SSE `notification.sent` invalidate cùng query key.
  const notifications = useUnreadNotifications(me.isSuccess && subjects.isSuccess && !adminOnly);
  // Chỉ ẩn banner khi đang mở đúng incident của thông báo hoặc đúng chế độ inbox.
  const newNotification = notifications.newNotification;
  const onSameIncident =
    newNotification !== null && location.pathname === notificationPath(newNotification);
  const onInbox = scope.inbox;
  const openIncidentId = /^\/app\/alerts\/([^/]+)/.exec(location.pathname)?.[1];
  const dismissNewNotification = notifications.dismiss;
  // Có người xin quyền hoặc có trả lời: tải lại quyền và yêu cầu. Đây cũng là đường báo duy
  // nhất cho người thân không có quyền nhận cảnh báo, vì họ không có stream.
  useEffect(() => {
    if (newNotification?.kind !== 'sharing') return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.subjects, exact: true });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.permissionRequests(newNotification.subjectId),
    });
  }, [newNotification, queryClient]);

  // Quyền nhận cảnh báo: chủ hồ sơ luôn nhận; người thân cần cờ `canReceiveAlerts`.
  // Thiếu quyền là trạng thái nghiệp vụ: không mở SSE (server trả 403), không tải badge.
  const canReceiveAlerts = Boolean(
    activeSubject &&
      !adminOnly &&
      (activeSubject.role === 'owner' || activeSubject.permissions.canReceiveAlerts),
  );

  const subjectEvents = useSubjectEvents(canReceiveAlerts ? (activeSubject?.id ?? null) : null, {
    onRevoked: (subjectId) => {
      const name =
        subjects.data?.find((item) => item.id === subjectId)?.displayName ??
        activeSubject?.displayName ??
        'hồ sơ này';
      setRevokedInfo({ subjectId, name });
      purgeSubjectData(queryClient, subjectId);
      void queryClient.invalidateQueries({ queryKey: queryKeys.subjects });
      if (getActiveSubjectId() === subjectId) setActiveSubjectId(null);
      navigate('/app', { replace: true });
    },
  });
  const realtimeLost = subjectEvents.retryAttempt > 0 && subjectEvents.status !== 'revoked';

  // Badge cảnh báo đang mở của hồ sơ đang xem: cùng query key với danh sách ngắn
  // trên Hôm nay nên hai nơi dùng chung một lần tải.
  const openAlerts = useQuery({
    queryKey: activeSubject
      ? queryKeys.dashboardOpenAlerts(activeSubject.id)
      : (['subjects', 'none', 'alerts', 'shell'] as const),
    queryFn: ({ signal }) =>
      activeSubject ? fetchOpenAlerts(activeSubject.id, OPEN_ALERTS_LIMIT, signal) : null,
    enabled: canReceiveAlerts,
    staleTime: 15_000,
  });
  // Người khác bị ngã phải thấy được dù đang xem ai: vừa đếm vào badge, vừa hiện dải đầu trang.
  const otherAlerts = useOtherPeopleAlerts(
    adminOnly ? [] : subjectsData,
    activeSubject?.id ?? null,
  );
  const inOtherAlerts = otherAlerts.waiting.some(
    ({ incident }) => incident.id === newNotification?.incidentId,
  );
  useEffect(() => {
    if (!newNotification?.incidentId) return;
    void queryClient.invalidateQueries({
      queryKey: queryKeys.dashboardOpenAlerts(newNotification.subjectId),
    });
  }, [newNotification, queryClient]);
  const openAlertCount = (openAlerts.data?.items.length ?? 0) + otherAlerts.waiting.length;
  const openAlertCapped = Boolean(openAlerts.data?.nextCursor);
  const openAlertLabel = `${openAlertCapped ? `${openAlertCount}+` : openAlertCount} cảnh báo đang mở`;

  // Quản lý hay xem cùng là theo từng người được theo dõi, nên nằm cạnh tên người đó
  // (SubjectContextLine). Cạnh tên tài khoản chỉ ghi vai trò của tài khoản.
  const roleLabel = isAdmin ? 'Quản trị' : null;

  const handleLogout = () => {
    setLogoutError(null);
    logout.mutate(undefined, {
      onSuccess: () => navigate('/', { replace: true }),
      onError: () => {
        setLogoutError('Không đăng xuất được — kiểm tra kết nối và thử lại.');
      },
    });
  };

  type NavItem = {
    section: NavSection;
    label: string;
    to: string;
    icon: NavIconName;
    bottom?: false;
  };

  const navItems: NavItem[] = adminOnly
    ? [{ section: 'admin', label: 'Quản trị', to: '/app/admin', icon: 'admin' }]
    : NAV_SECTIONS.map((item) => ({ ...item, icon: NAV_ICONS[item.section] ?? 'home' }));

  const renderNavItem = (item: NavItem, placement: 'rail' | 'bottom') => {
    const active = scope.section === item.section;
    const className =
      placement === 'rail'
        ? `shell__nav-link${active ? ' is-active' : ''}`
        : `${active ? 'is-active' : ''}`;
    return (
      <Link
        key={item.to}
        to={item.to}
        className={className || undefined}
        aria-current={active ? 'page' : undefined}
        title={placement === 'rail' && collapsed ? item.label : undefined}
      >
        <NavIcon name={item.icon} />
        <span className="shell__nav-label">{item.label}</span>
        {item.section === 'alerts' ? (
          <NavBadge count={openAlertCount} capped={openAlertCapped} label={openAlertLabel} />
        ) : null}
      </Link>
    );
  };

  const accountMenu = (
    <AccountMenu
      user={user}
      roleLabel={roleLabel}
      isAdmin={isAdmin}
      placement={isDesktop ? 'sidebar' : 'topbar'}
      pending={logout.isPending}
      logoutError={logoutError}
      onLogout={handleLogout}
    />
  );

  return (
    <div className={`shell${collapsed ? ' shell--rail' : ''}`}>
      <SkipLink />

      <aside className="shell__sidebar">
        <div className="shell__brand">
          <Brand to="/app" />
          <button
            type="button"
            className="icon-button shell__toggle"
            aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
            title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
            aria-expanded={!collapsed}
            aria-controls="shell-nav"
            onClick={toggleNav}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4v16" />
              <path d={collapsed ? 'm13.5 9 3 3-3 3' : 'm16.5 9-3 3 3 3'} />
            </svg>
          </button>
        </div>
        {adminOnly ? null : (
          <div className="shell__subject" title={collapsed ? activeSubject?.displayName : undefined}>{isDesktop && showSubject ? <SubjectContextLine scope="selected" /> : null}</div>
        )}
        <nav id="shell-nav" className="shell__nav" aria-label="Điều hướng ứng dụng">
          {navItems.map((item) => renderNavItem(item, 'rail'))}
        </nav>
        {isDesktop ? accountMenu : null}
      </aside>

      <div className="shell__body">
        <header className="shell__topbar">
          <div className="shell__topbar-row">
            <div className="shell__mobile-brand">
              {!isDesktop && showSubject ? (
                <>
                  <Link to="/app" className="brand" aria-label="Về Hôm nay">
                    <BrandMark />
                  </Link>
                  <SubjectContextLine scope="selected" />
                </>
              ) : (
                <Brand to="/app" />
              )}
            </div>
            <div className="shell__topbar-actions">
              {adminOnly ? null : (
                <Link
                  to="/app/assistant"
                  className={`shell__topbar-link${scope.section === 'assistant' ? ' is-active' : ''}`}
                  aria-current={scope.section === 'assistant' ? 'page' : undefined}
                >
                  Trợ lý
                </Link>
              )}
              {isDesktop ? null : accountMenu}
            </div>
          </div>
        </header>

        <main
          id="main"
          ref={mainRef}
          tabIndex={-1}
          className="shell__main"
        >
          <div className="shell__content">
            <OtherPeopleAlertsBanner alerts={otherAlerts} hiddenIncidentId={openIncidentId} />
            {revokedInfo ? (
              <Alert tone="warning" announce="alert" title="Bạn không còn xem được người này">
                Bạn không còn xem được <strong>{revokedInfo.name}</strong>. Dữ liệu đã được xóa khỏi
                màn hình.
                <div className="shell__banner-actions">
                  <Button variant="secondary" size="sm" onClick={() => setRevokedInfo(null)}>
                    Đã hiểu
                  </Button>
                </div>
              </Alert>
            ) : null}
            {changedSubject ? (
              <Alert tone="info" title="Quyền xem của bạn vừa thay đổi">
                Người quản lý đã đổi quyền của bạn với hồ sơ <strong>{changedSubject.displayName}</strong>.
                Hiện tại: {describePermissions(changedSubject.permissions)}.
                <div className="shell__banner-actions">
                  <Button variant="secondary" size="sm" onClick={() => setChangedPermissions(null)}>
                    Đã hiểu
                  </Button>
                </div>
              </Alert>
            ) : null}
            {newNotification && !onSameIncident && !onInbox && !inOtherAlerts ? (
              <div className="shell__banner shell__banner--notice" role="status">
                <p className="shell__banner-text">
                  Thông báo mới về{' '}
                  <strong>{newNotification.subjectName}</strong>
                </p>
                <div className="shell__banner-actions">
                  <ButtonLink
                    to={notificationPath(newNotification)}
                    variant="secondary"
                    size="sm"
                  >
                    Xem
                  </ButtonLink>
                  <Button
                    variant="subtle"
                    size="sm"
                    aria-label="Đóng thông báo mới"
                    onClick={dismissNewNotification}
                  >
                    Đóng
                  </Button>
                </div>
              </div>
            ) : null}
            {realtimeLost ? (
              <div className="shell__banner shell__banner--warning" role="status">
                <p className="shell__banner-text">
                  Mất kết nối, đang thử lại. Cảnh báo mới có thể đến chậm.
                </p>
              </div>
            ) : null}

            {/* Key theo pathname: lỗi của trang trước không dính sang trang mới. */}
            <div
              key={routeTransition.path}
              className={`shell__route${routeTransition.animate ? ' shell__route--enter' : ''}`}
            >
              <AppErrorBoundary>
                <Outlet />
              </AppErrorBoundary>
            </div>
          </div>
        </main>

        <nav className="shell__bottomnav" aria-label="Điều hướng ứng dụng">
          {navItems
            .filter((item) => item.bottom !== false)
            .map((item) => renderNavItem(item, 'bottom'))}
        </nav>
      </div>
    </div>
  );
}
