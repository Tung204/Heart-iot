import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { SettingRow } from '../settings/SettingRow';
import { getApiErrorMessage, isApiError } from '../../lib/api';
import { isPushSupported } from './push';
import { usePush } from './usePush';

const isAppleMobile = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

/** Cài đặt › Thông báo: nhận cảnh báo trên máy này cả khi đã đóng ứng dụng (FR-12). */
export function PushCard() {
  const { state, enable, disable, test, care } = usePush();
  const push = state.data;
  const busy = enable.isPending || disable.isPending;
  const actionError = enable.error ?? disable.error ?? test.error ?? care.error;

  // Không có gì để bấm thì không chiếm chỗ.
  if (push?.kind === 'unavailable') return null;

  const on = push?.kind === 'on' ? push : null;
  const off = push?.kind === 'off' ? push : null;

  return (
    <SettingRow
      id="settings-push"
      title="Thông báo"
      summary={
        !isPushSupported() ? (
          isAppleMobile() ? (
            'Trên iPhone và iPad, hãy thêm trang này vào Màn hình chính rồi mở từ đó để bật thông báo.'
          ) : (
            'Trình duyệt này không nhận được thông báo khi đóng ứng dụng. Hãy thử Chrome, Edge hoặc Firefox bản mới.'
          )
        ) : state.isPending ? (
          <p role="status">Đang kiểm tra…</p>
        ) : push?.kind === 'blocked' ? (
          'Bạn đã chặn thông báo của trang này. Mở cài đặt trang trong trình duyệt, cho phép Thông báo rồi tải lại.'
        ) : on ? (
          <>
            <p>
              <strong>Máy này đang nhận cảnh báo</strong>, kể cả khi đóng trang. Trên máy tính, tắt hẳn
              trình duyệt thì có thể không nhận được.
              {on.otherDevices > 0 ? ` Còn ${on.otherDevices} máy khác cũng đang nhận.` : ''}
            </p>
            {test.data === 'sent' ? (
              <p role="status">
                Đã gửi. Nếu không thấy trong vài giây, kiểm tra chế độ Không làm phiền của máy.
              </p>
            ) : null}
          </>
        ) : off ? (
          <>
            <p>Báo ngã, SOS và giờ nhắc cả khi đã đóng trang.</p>
            {enable.isPending ? <p role="status">Lần đầu có thể mất tới một phút, đừng đóng trang.</p> : null}
            {enable.data === 'blocked' ? (
              <p role="status">Trình duyệt chưa cho phép thông báo nên chưa bật được.</p>
            ) : null}
          </>
        ) : null
      }
      action={
        on ? (
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy || test.isPending}
              onClick={() => test.mutate(on.subscriptionId)}
            >
              {test.isPending ? 'Đang gửi…' : 'Gửi thử'}
            </Button>
            <Button
              variant="subtle"
              size="sm"
              aria-label="Tắt trên máy này"
              disabled={busy}
              onClick={() => disable.mutate(on.subscriptionId)}
            >
              {disable.isPending ? 'Đang tắt…' : 'Tắt'}
            </Button>
          </>
        ) : off ? (
          <Button
            size="sm"
            aria-label="Bật trên máy này"
            disabled={busy}
            onClick={() => enable.mutate(off)}
          >
            {enable.isPending ? 'Đang bật…' : 'Bật'}
          </Button>
        ) : null
      }
    >
      {on ? (
        <label className="switch">
          <input
            type="checkbox"
            role="switch"
            checked={care.isPending ? care.variables : on.care}
            disabled={care.isPending}
            onChange={(event) => care.mutate(event.target.checked)}
          />
          Báo cả giờ nhắc và bản tin
        </label>
      ) : null}
      {isPushSupported() && state.isError ? (
        <Alert tone="error" title="Chưa kiểm tra được thông báo">
          {getApiErrorMessage(state.error)}
          <div>
            <Button variant="secondary" size="sm" onClick={() => void state.refetch()}>
              Thử lại
            </Button>
          </div>
        </Alert>
      ) : actionError ? (
        <Alert tone="error" title="Chưa thực hiện được">
          {isApiError(actionError)
            ? getApiErrorMessage(actionError)
            : 'Trình duyệt không kết nối được dịch vụ thông báo. Kiểm tra mạng rồi thử lại.'}
        </Alert>
      ) : test.data === 'failed' ? (
        <Alert tone="warning" title="Chưa gửi được">
          Dịch vụ thông báo không phản hồi. Thử lại sau ít phút.
        </Alert>
      ) : null}
    </SettingRow>
  );
}
