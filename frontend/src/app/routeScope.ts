/**
 * Một nguồn duy nhất quyết định:
 * - mục điều hướng nào đang active (kể cả subroute như /app/history → Sức khỏe),
 * - shell có render dòng ngữ cảnh `selected` hay không,
 * - trang nào là chế độ hộp thông báo (không có select hồ sơ).
 *
 * Không page nào tự regex pathname để chọn nav/context; mọi nơi import hàm này.
 */

export type NavSection = 'today' | 'alerts' | 'health' | 'care' | 'assistant' | 'people' | 'admin' | 'none';

/**
 * - `selected`: shell render dòng chọn hồ sơ (các trang subject-scoped).
 * - `pinned`: trang ghim đối tượng từ URL/API và tự render dòng nhận diện.
 * - `collection`: danh sách nhiều hồ sơ ("Các hồ sơ bạn có quyền xem").
 * - `none`: không có ngữ cảnh hồ sơ trên trang.
 */
export type ContextScope = 'selected' | 'pinned' | 'collection' | 'none';

export interface RouteScope {
  section: NavSection;
  context: ContextScope;
  /** Đang ở inbox `?view=notifications` của Cảnh báo. */
  inbox: boolean;
}

const ASSISTANT_PATHS = new Set(['/app/assistant', ...(import.meta.env.DEV ? ['/app/assistant/planner-preview', '/app/assistant/automation-preview'] : [])]);
const HEALTH_PATHS = new Set(['/app/overview', '/app/history', '/app/history/report']);

export function resolveRouteScope(pathname: string, search = ''): RouteScope {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const inbox = pathname === '/app/alerts' && params.get('view') === 'notifications';

  if (pathname === '/app' || pathname === '/app/') {
    return { section: 'today', context: 'selected', inbox: false };
  }

  if (ASSISTANT_PATHS.has(pathname)) {
    return { section: 'assistant', context: 'selected', inbox: false };
  }

  if (pathname === '/app/alerts' || pathname.startsWith('/app/alerts/')) {
    const isDetail = pathname !== '/app/alerts' && pathname !== '/app/alerts/';
    return {
      section: 'alerts',
      context: inbox ? 'none' : isDetail ? 'pinned' : 'selected',
      inbox,
    };
  }

  if (HEALTH_PATHS.has(pathname)) {
    return { section: 'health', context: 'selected', inbox: false };
  }

  if (pathname === '/app/devices') {
    return { section: 'people', context: 'selected', inbox: false };
  }

  if (pathname === '/app/care' || pathname === '/app/care/') {
    return { section: 'care', context: 'selected', inbox: false };
  }

  if (pathname === '/app/subjects' || pathname === '/app/subjects/') {
    return { section: 'people', context: 'collection', inbox: false };
  }

  if (pathname.startsWith('/app/subjects/')) {
    // Chia sẻ / liên hệ: ghim theo id trong URL, trang tự render dòng nhận diện.
    return { section: 'people', context: 'pinned', inbox: false };
  }

  if (pathname === '/app/tasks') {
    return { section: 'people', context: 'collection', inbox: false };
  }

  if (pathname.startsWith('/app/studio/')) {
    return { section: 'health', context: 'pinned', inbox: false };
  }

  if (pathname === '/app/studio') {
    return { section: 'health', context: 'none', inbox: false };
  }

  if (pathname === '/app/admin') {
    return { section: 'admin', context: 'none', inbox: false };
  }

  // /app/settings, route 404 trong khung: không có ngữ cảnh hồ sơ.
  return { section: 'none', context: 'none', inbox: false };
}

/**
 * Mục điều hướng chính. `bottom: false` nghĩa là không nằm ở thanh dưới trên màn hẹp
 * (Trợ lý có lối vào riêng ở topbar) để năm mục còn lại đủ rộng cho chữ.
 */
export const NAV_SECTIONS: ReadonlyArray<{
  section: NavSection;
  label: string;
  to: string;
  bottom?: false;
}> = [
  { section: 'today', label: 'Hôm nay', to: '/app' },
  { section: 'alerts', label: 'Cảnh báo', to: '/app/alerts' },
  { section: 'health', label: 'Sức khỏe', to: '/app/overview' },
  { section: 'care', label: 'Lịch nhắc', to: '/app/care' },
  { section: 'assistant', label: 'Trợ lý', to: '/app/assistant', bottom: false },
  { section: 'people', label: 'Gia đình', to: '/app/subjects' },
];
