import type { CareRuleKind } from '@heart-iot/contracts/care-rules';
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError, isUnauthorizedError } from './api';
import { redirectToLogin } from './session';

/** Query keys tập trung — dễ truy vết và invalidate đúng phạm vi. */
export const queryKeys = {
  me: ['auth', 'me'] as const,
  subjects: ['subjects'] as const,
  subject: (id: string) => ['subjects', id] as const,
  subjectStatus: (id: string) => ['subjects', id, 'status'] as const,
  subjectDevices: (id: string) => ['subjects', id, 'devices'] as const,
  subjectAlerts: (id: string, state: 'open' | 'closed') =>
    ['subjects', id, 'alerts', state] as const,
  /** Danh sách ngắn trên dashboard — key riêng để không đụng bộ đệm trang cảnh báo. */
  dashboardOpenAlerts: (id: string) => ['subjects', id, 'alerts', 'dashboard'] as const,
  alert: (id: string) => ['alerts', id] as const,
  measurements: (id: string, params: { from: string; to: string }) =>
    ['subjects', id, 'measurements', params.from, params.to] as const,
  dailySummary: (id: string, date: string) => ['subjects', id, 'daily-summary', date] as const,
  /** Báo lại khi cảnh báo chưa ai nhận (chỉ chủ hồ sơ). */
  alertPolicy: (id: string) => ['subjects', id, 'alert-policy'] as const,
  notifications: ['notifications'] as const,
  invitation: (token: string) => ['invitations', token] as const,
  subjectInvitations: (id: string) => ['subjects', id, 'invitations'] as const,
  subjectCareLinks: (id: string) => ['subjects', id, 'care-links'] as const,
  /** Yêu cầu xin thêm quyền: chủ hồ sơ thấy mọi yêu cầu chờ, người thân thấy của mình. */
  permissionRequests: (id: string) => ['subjects', id, 'permission-requests'] as const,
  /** Lịch nhắc chăm sóc của một hồ sơ (danh sách đầy đủ). */
  reminders: (id: string) => ['subjects', id, 'reminders'] as const,
  /** Occurrence "hôm nay" theo timezone hồ sơ — cùng cache với thẻ trên Hôm nay. */
  remindersToday: (id: string) => ['subjects', id, 'reminders', 'today'] as const,
  /** Occurrence của một ngày khác; nằm dưới `remindersToday` để làm mới cùng nhau. */
  remindersOn: (id: string, date: string) => ['subjects', id, 'reminders', 'today', date] as const,
  /** Tổng hợp tuân thủ theo khoảng 7/30 ngày. */
  careAdherence: (id: string, days: 7 | 30) =>
    ['subjects', id, 'care', 'adherence', days] as const,
  /** Tiền tố để invalidate mọi khoảng sau khi đánh dấu/sửa lịch. */
  careAdherenceAll: (id: string) => ['subjects', id, 'care', 'adherence'] as const,
  /** Quy tắc chăm sóc chủ động theo loại (V9.2). */
  careRule: (id: string, kind: CareRuleKind) =>
    ['subjects', id, 'care-rules', kind] as const,
  /** Tiền tố để invalidate mọi quy tắc sau khi lưu. */
  careRulesAll: (id: string) => ['subjects', id, 'care-rules'] as const,
  /** Phiếu đi khám theo khoảng ngày địa phương (YYYY-MM-DD). */
  visitReport: (id: string, params: { from?: string; to?: string }) =>
    ['subjects', id, 'visit-report', params.from ?? '', params.to ?? ''] as const,
};

/**
 * Registry key có `subjectId` — một nguồn để dọn cache khi mất quyền.
 * Lane thêm key subject-scoped mới (studio/task...) thì đăng ký factory ở đây
 * thay vì tự removeQueries rải rác trong component.
 */
type SubjectKeyFactory = (subjectId: string) => readonly unknown[];

const subjectScopedKeyFactories: SubjectKeyFactory[] = [
  (subjectId) => queryKeys.subject(subjectId),
];

export function registerSubjectScopedKey(factory: SubjectKeyFactory): void {
  if (!subjectScopedKeyFactories.includes(factory)) subjectScopedKeyFactories.push(factory);
}

/**
 * Dọn dữ liệu của đúng một hồ sơ khi quyền bị thu hồi:
 * - các key có subjectId (registry trên),
 * - chi tiết cảnh báo đang cache mà `data.subjectId` khớp,
 * - item thông báo toàn tài khoản của hồ sơ đó (không xoá cả hộp thư của hồ sơ khác).
 * KHÔNG xoá toàn bộ tiền tố `['alerts']` hay hộp thư của người khác.
 */
export function purgeSubjectData(client: QueryClient, subjectId: string): void {
  for (const factory of subjectScopedKeyFactories) {
    client.removeQueries({ queryKey: factory(subjectId) });
  }

  for (const query of client.getQueryCache().findAll({ queryKey: ['alerts'] })) {
    const data = query.state.data as { subjectId?: unknown } | undefined;
    if (data && typeof data === 'object' && data.subjectId === subjectId) {
      client.removeQueries({ queryKey: query.queryKey, exact: true });
    }
  }

  client.setQueryData<{ items: Array<{ id: string; subjectId: string; readAt: string | null }>; unreadCount: number } | undefined>(
    queryKeys.notifications,
    (previous) => {
      if (!previous) return previous;
      const removed = previous.items.filter(
        (item) => item.subjectId === subjectId && item.readAt === null,
      ).length;
      return {
        items: previous.items.filter((item) => item.subjectId !== subjectId),
        unreadCount: Math.max(0, previous.unreadCount - removed),
      };
    },
  );
}

/**
 * Quyền đổi nhưng vẫn còn được xem hồ sơ: xóa dữ liệu cũ khỏi màn hình rồi tải lại theo
 * quyền mới. Khác `purgeSubjectData`, màn đang mở được tải lại thay vì bị bỏ trống.
 */
export function resetSubjectData(client: QueryClient, subjectId: string): void {
  for (const factory of subjectScopedKeyFactories) {
    void client.resetQueries({ queryKey: factory(subjectId) });
  }
  void client.resetQueries({
    queryKey: ['alerts'],
    predicate: (query) =>
      (query.state.data as { subjectId?: unknown } | undefined)?.subjectId === subjectId,
  });
  void client.invalidateQueries({ queryKey: queryKeys.notifications });
}

/**
 * Xử lý 401 tập trung cho query + mutation: phiên hết hạn ở bất kỳ truy vấn
 * nghiệp vụ nào cũng đưa về /login?next=... — không lặp lại logic mỗi trang.
 * Ngoại lệ: query `['auth','me']` là truy vấn KIỂM TRA phiên của trang công khai
 * (header, trang lời mời) — 401 ở đó là tín hiệu "chưa đăng nhập" bình thường,
 * không phải phiên đột ngột hết hạn, nên KHÔNG chuyển hướng.
 */
function handleUnauthorized(error: unknown, query?: { queryKey: readonly unknown[] }): void {
  if (!isUnauthorizedError(error)) return;
  if (query && query.queryKey[0] === 'auth' && query.queryKey[1] === 'me') return;
  const path = window.location.pathname + window.location.search;
  if (path.startsWith('/login') || path.startsWith('/register')) return;
  redirectToLogin(path);
}

/**
 * Chính sách cache mặc định.
 * Dữ liệu sức khỏe KHÔNG được cache quá 30 giây (staleTime ≤ 30_000).
 * Đặt rõ ở từng query nghiệp vụ, không tăng mặc định này.
 */
export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => handleUnauthorized(error, query),
  }),
  mutationCache: new MutationCache({
    onError: (error) => handleUnauthorized(error),
  }),
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        // Không tự retry lỗi 4xx (sai mật khẩu, thiếu quyền...).
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
          return false;
        }
        return failureCount < 1;
      },
      staleTime: 30_000,
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: false,
    },
  },
});
