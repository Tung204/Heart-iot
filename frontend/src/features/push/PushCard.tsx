import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { getApiErrorMessage, isApiError } from '../../lib/api';
import { isPushSupported } from './push';
import { usePush } from './usePush';

const isAppleMobile = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

/** Cài đặt › Thông báo: nhận cảnh báo trên máy này cả khi đã đóng ứng dụng (FR-12). */
export function PushCard() {
  const { state, enable, disable, test } = usePush();
  const push = state.data;
  const busy = enable.isPending || disable.isPending;
  const actionError = enable.error ?? disable.error ?? test.error;

  return (
    <section className="people-settings-section" id="thong-bao" aria-labelledby="settings-push-heading">
      <div className="people-settings-section__head">
        <h2 id="settings-push-heading" className="people-settings-section__title">
          Thông báo
        </h2>
        <p className="people-settings-section__lead">
          Cần có mạng. Ứng dụng không nhắn tin, không gọi cấp cứu.
        </p>
      </div>
      <div className="people-settings-section__body settings-push">
      {!isPushSupported() ? (
        <p>
          {isAppleMobile()
            ? 'Trên iPhone và iPad, hãy thêm trang này vào Màn hình chính rồi mở từ đó để bật thông báo.'
            : 'Trình duyệt này không nhận được thông báo khi đóng ứng dụng. Hãy thử Chrome, Edge hoặc Firefox bản mới.'}
        </p>
      ) : state.isPending ? (
        <p role="status">Đang kiểm tra…</p>
      ) : state.isError ? (
        <Alert tone="error" title="Chưa kiểm tra được thông báo">
          {getApiErrorMessage(state.error)}
          <div>
            <Button variant="secondary" size="sm" onClick={() => void state.refetch()}>
              Thử lại
            </Button>
          </div>
        </Alert>
      ) : push?.kind === 'unavailable' ? (
        <p>Hiện chỉ thấy cảnh báo khi đang mở ứng dụng.</p>
      ) : push?.kind === 'blocked' ? (
        <p>
          Bạn đã chặn thông báo của trang này. Mở cài đặt trang trong trình duyệt, cho phép Thông báo
          rồi tải lại.
        </p>
      ) : push?.kind === 'on' ? (
        <>
          <p>
            <strong>Máy này đang nhận cảnh báo</strong>, kể cả khi bạn đóng trang này. Trên máy tính, hãy
            để trình duyệt chạy; tắt hẳn trình duyệt có thể không nhận được.
            {push.otherDevices > 0 ? ` Còn ${push.otherDevices} máy khác cũng đang nhận.` : ''}
          </p>
          <div className="settings-push__actions">
            <Button
              variant="secondary"
              disabled={busy || test.isPending}
              onClick={() => test.mutate(push.subscriptionId)}
            >
              {test.isPending ? 'Đang gửi…' : 'Gửi thử'}
            </Button>
            <Button variant="subtle" disabled={busy} onClick={() => disable.mutate(push.subscriptionId)}>
              {disable.isPending ? 'Đang tắt…' : 'Tắt trên máy này'}
            </Button>
          </div>
          {test.data === 'sent' ? (
            <p role="status">
              Đã gửi. Nếu không thấy thông báo trong vài giây, kiểm tra chế độ Không làm phiền của máy.
            </p>
          ) : test.data === 'failed' ? (
            <Alert tone="warning" title="Chưa gửi được">
              Dịch vụ thông báo không phản hồi. Thử lại sau ít phút.
            </Alert>
          ) : null}
        </>
      ) : push?.kind === 'off' ? (
        <>
          <p>Bật để máy này báo khi có ngã, SOS hoặc tới giờ nhắc, kể cả khi bạn đóng trang này.</p>
          <div className="settings-push__actions">
            <Button disabled={busy} onClick={() => enable.mutate(push.publicKey)}>
              {enable.isPending ? 'Đang bật…' : 'Bật trên máy này'}
            </Button>
          </div>
          {enable.isPending ? <p role="status">Lần đầu có thể mất tới một phút, đừng đóng trang.</p> : null}
          {enable.data === 'blocked' ? (
            <p role="status">Trình duyệt chưa cho phép thông báo nên chưa bật được.</p>
          ) : null}
        </>
      ) : null}
      {actionError ? (
        <Alert tone="error" title="Chưa thực hiện được">
          {isApiError(actionError)
            ? getApiErrorMessage(actionError)
            : 'Trình duyệt không kết nối được dịch vụ thông báo. Kiểm tra mạng rồi thử lại.'}
        </Alert>
      ) : null}
      </div>
    </section>
  );
}
