import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMe } from '../auth/useAuth';
import { disablePush, enablePush, isPushSupported, readPushState, sendTestPush, setCarePush } from './push';

/** Nằm dưới `auth/me` để đăng nhập/đăng xuất làm mới theo. */
const pushKey = (userId: string) => ['auth', 'me', 'push', userId] as const;

export function usePush() {
  const me = useMe();
  const userId = me.data?.user.id;
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: pushKey(userId ?? '') });
  const state = useQuery({
    queryKey: pushKey(userId ?? ''),
    queryFn: ({ signal }) => readPushState(userId!, signal),
    enabled: Boolean(userId) && isPushSupported(),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const enable = useMutation({
    mutationFn: (options: { publicKey: string; care: boolean }) => enablePush(userId!, options),
    onSettled: refresh,
  });
  const disable = useMutation({ mutationFn: disablePush, onSettled: refresh });
  const test = useMutation({
    mutationFn: sendTestPush,
    onSuccess: (status) => {
      if (status === 'gone') void refresh();
    },
  });
  const care = useMutation({ mutationFn: setCarePush, onSettled: refresh });
  return { state, enable, disable, test, care };
}
