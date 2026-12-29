import { useMutation, useQuery, useQueryClient, hashKey, type QueryClient } from '@tanstack/react-query';
import type { UserSummary } from '@heart-iot/contracts';
import type { Me, RegisterInput } from '@heart-iot/contracts/auth';
import { queryKeys } from '../../lib/query';
import { forgetPushOnThisBrowser } from '../push/push';
import { createRecoveryCode, fetchMe, login, logout, recoverPassword, register } from './api';

/** Phiên hiện tại. 401 → chưa đăng nhập; lỗi mạng → phân biệt, không coi là đã đăng xuất. */
export function useMe() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: ({ signal }) => fetchMe(signal),
    retry: false,
    staleTime: 60_000,
  });
}

/**
 * Vào phiên mới. Phiên trước có thể hết hạn chứ không đăng xuất nên cache còn dữ liệu của
 * tài khoản đó: bỏ hết trừ `me` (trang đang theo dõi) để người vào sau không thấy.
 */
function enterSession(queryClient: QueryClient, user: UserSummary): void {
  queryClient.removeQueries({
    predicate: ({ queryHash }) => queryHash !== hashKey(queryKeys.me),
  });
  const me: Me = { user };
  queryClient.setQueryData(queryKeys.me, me);
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: login,
    onSuccess: (session) => enterSession(queryClient, session.user),
  });
}

/**
 * Đăng ký rồi lấy luôn mã khôi phục bằng mật khẩu vừa đặt, lúc người dùng chưa phải gõ lại.
 * Lấy mã lỗi thì tài khoản vẫn dùng được; tạo mã sau trong Tài khoản.
 */
export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RegisterInput) => {
      const session = await register(input);
      const recoveryCode = await createRecoveryCode({ currentPassword: input.password }).catch(
        () => null,
      );
      return { ...session, recoveryCode };
    },
    onSuccess: (session) => enterSession(queryClient, session.user),
  });
}

export function useRecoverPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: recoverPassword,
    onSuccess: (result) => enterSession(queryClient, result.user),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSuccess: () => {
      // Xóa toàn bộ cache sau khi server đã xóa phiên.
      queryClient.removeQueries();
      void forgetPushOnThisBrowser();
      try {
        for (const key of Object.keys(sessionStorage)) {
          if (key.startsWith('assistant-command-v1:')) sessionStorage.removeItem(key);
        }
      } catch { /* Storage bị chặn không được biến logout đã thành công thành lỗi. */ }
    },
  });
}
