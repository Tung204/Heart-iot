import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChangePasswordInput, Me } from '@heart-iot/contracts/auth';
import { queryKeys } from '../../lib/query';
import {
  changePassword,
  createRecoveryCode,
  fetchRecoveryCodeStatus,
  fetchSessions,
  revokeOtherSessions,
  revokeSession,
  updateProfile,
} from '../auth/api';

/**
 * Key riêng của feature cài đặt: nằm dưới nhánh `auth/me` để invalidate phiên
 * cũng làm mới danh sách, nhưng không đụng `queryKeys.me` của useMe.
 */
export const sessionsQueryKey = ['auth', 'me', 'sessions'] as const;

const recoveryCodeQueryKey = ['auth', 'me', 'recovery-code'] as const;

export function useRecoveryCodeStatus() {
  return useQuery({
    queryKey: recoveryCodeQueryKey,
    queryFn: ({ signal }) => fetchRecoveryCodeStatus(signal),
  });
}

/** Chỉ lưu mốc tạo vào cache; mã nằm trong mutation và mất khi đóng khung. */
export function useCreateRecoveryCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createRecoveryCode,
    gcTime: 0,
    onSuccess: ({ createdAt }) => {
      queryClient.setQueryData(recoveryCodeQueryKey, { createdAt });
    },
  });
}

/** Các phiên còn hiệu lực của chính mình (server đánh dấu `current`). */
export function useSessions() {
  return useQuery({
    queryKey: sessionsQueryKey,
    queryFn: ({ signal }) => fetchSessions(signal),
    staleTime: 15_000,
  });
}

/** Đổi tên hiển thị — cập nhật ngay query `me` để mọi màn hình dùng chung thấy tên mới. */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateProfile,
    onSuccess: (me: Me) => {
      queryClient.setQueryData(queryKeys.me, me);
    },
  });
}

/**
 * Đổi mật khẩu — server giữ phiên hiện tại, thu hồi phiên khác và hủy mã khôi phục cũ.
 * Lấy luôn mã mới bằng mật khẩu vừa đặt; lỗi thì trả null, thẻ Mã khôi phục sẽ nhắc tạo.
 */
export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ChangePasswordInput) => {
      await changePassword(input);
      return createRecoveryCode({ currentPassword: input.newPassword }).catch(() => null);
    },
    gcTime: 0,
    onSuccess: (recovery) => {
      queryClient.setQueryData(recoveryCodeQueryKey, { createdAt: recovery?.createdAt ?? null });
      void queryClient.invalidateQueries({ queryKey: sessionsQueryKey });
    },
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: revokeSession,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: sessionsQueryKey });
    },
  });
}

export function useRevokeOtherSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: revokeOtherSessions,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: sessionsQueryKey });
    },
  });
}
