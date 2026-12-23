import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NotificationPreferencesUpdate } from '@heart-iot/contracts/notification-preferences';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { ErrorState } from '../../components/ErrorState';
import { PageLoader } from '../../components/PageLoader';
import { StatusPill } from '../../components/StatusPill';
import { getApiErrorMessage, isConflictError } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import {
  deletePushSubscription,
  fetchNotificationPreferences,
  fetchPushSubscriptions,
  registerPushSubscription,
  updateNotificationPreferences,
} from '../notifications/api';
import {
  clearLocalPushSubscriptionId,
  getBrowserPushPermission,
  getLocalPushSubscriptionId,
  hasActiveBrowserPushSubscription,
  isWebPushSupported,
  saveLocalPushSubscriptionId,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
  type BrowserPushPermission,
} from '../notifications/push';

interface NotificationsCardProps {
  userId: string;
}

/**
 * Thẻ "Thông báo trình duyệt (Web Push)" trong /app/settings (V10b).
 *
 * - Phạm vi tài khoản (không gắn một hồ sơ).
 * - Luôn hiển thị rõ trạng thái cờ máy chủ, hỗ trợ trình duyệt và quyền Notification.
 * - Tách hai công tắc: cảnh báo khẩn/nhắc lại (`webPush`) và nhắc chăm sóc/bản tin
 *   (`webPushCare` — mặc định tắt, không lộ số đo trên màn hình khóa).
 */
export function NotificationsCard({ userId }: NotificationsCardProps) {
  const queryClient = useQueryClient();
  const supported = isWebPushSupported();
  const [permission, setPermission] = useState<BrowserPushPermission>(() =>
    getBrowserPushPermission(),
  );
  const [browserSubscribed, setBrowserSubscribed] = useState(false);
  const [localSubId, setLocalSubId] = useState<string | null>(() =>
    getLocalPushSubscriptionId(userId),
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [browserError, setBrowserError] = useState<string | null>(null);

  useEffect(() => {
    setLocalSubId(getLocalPushSubscriptionId(userId));
    setPermission(getBrowserPushPermission());
    let active = true;
    void hasActiveBrowserPushSubscription()
      .then((subscribed) => {
        if (active) setBrowserSubscribed(subscribed);
      })
      .catch(() => {
        if (active) setBrowserSubscribed(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const preferences = useQuery({
    queryKey: queryKeys.notificationPreferences,
    queryFn: ({ signal }) => fetchNotificationPreferences(signal),
    staleTime: 30_000,
  });

  const subscriptions = useQuery({
    queryKey: queryKeys.pushSubscriptions,
    queryFn: ({ signal }) => fetchPushSubscriptions(signal),
    staleTime: 30_000,
  });

  const savePreferences = useMutation({
    mutationFn: (input: NotificationPreferencesUpdate) => updateNotificationPreferences(input),
    onSuccess: (updated) => {
      setBrowserError(null);
      setStatusMessage('Đã cập nhật tuỳ chọn thông báo.');
      queryClient.setQueryData(queryKeys.notificationPreferences, updated);
    },
  });

  const enableBrowser = useMutation({
    mutationFn: async (publicKey: string) => {
      const outcome = await subscribeBrowserPush(publicKey);
      setPermission(getBrowserPushPermission());
      if (outcome.status === 'denied') {
        throw new Error(
          'Bạn đã chặn quyền thông báo trên trình duyệt. Hãy mở cài đặt quyền của trình duyệt để cho phép lại.',
        );
      }
      if (outcome.status !== 'subscribed') {
        throw new Error('Bạn chưa cấp quyền thông báo trên trình duyệt.');
      }
      return registerPushSubscription(outcome.input);
    },
    onSuccess: (created) => {
      saveLocalPushSubscriptionId(userId, created.id);
      setLocalSubId(created.id);
      setBrowserSubscribed(true);
      setBrowserError(null);
      setStatusMessage('Đã đăng ký trình duyệt này nhận Web Push.');
      void queryClient.invalidateQueries({ queryKey: queryKeys.pushSubscriptions });
    },
    onError: (error) => {
      if (isConflictError(error)) {
        setBrowserError(
          'Trình duyệt này đang gắn với một tài khoản khác. Hãy đăng xuất tài khoản cũ hoặc hủy quyền thông báo của trang rồi thử lại.',
        );
        return;
      }
      setBrowserError(
        error instanceof Error
          ? error.message
          : getApiErrorMessage(error, 'Không đăng ký được Web Push trên trình duyệt này.'),
      );
    },
  });

  const disableBrowser = useMutation({
    mutationFn: async () => {
      if (localSubId) {
        try {
          await deletePushSubscription(localSubId);
        } catch {
          // Tiếp tục gỡ ở trình duyệt kể cả khi bản ghi server đã tự xóa (410).
        }
      }
      await unsubscribeBrowserPush();
    },
    onSuccess: () => {
      clearLocalPushSubscriptionId(userId);
      setLocalSubId(null);
      setBrowserSubscribed(false);
      setBrowserError(null);
      setStatusMessage('Đã tắt Web Push trên trình duyệt này.');
      void queryClient.invalidateQueries({ queryKey: queryKeys.pushSubscriptions });
    },
    onError: (error) => {
      setBrowserError(
        error instanceof Error
          ? error.message
          : getApiErrorMessage(error, 'Không hủy được đăng ký Web Push.'),
      );
    },
  });

  const removeDevice = useMutation({
    mutationFn: async (id: string) => {
      await deletePushSubscription(id);
      if (id === localSubId) {
        await unsubscribeBrowserPush().catch(() => false);
        clearLocalPushSubscriptionId(userId);
        setLocalSubId(null);
        setBrowserSubscribed(false);
      }
    },
    onSuccess: () => {
      setBrowserError(null);
      setStatusMessage('Đã xóa thiết bị nhận thông báo.');
      void queryClient.invalidateQueries({ queryKey: queryKeys.pushSubscriptions });
    },
  });

  const prefs = preferences.data;
  const items = subscriptions.data?.items ?? [];
  const serverAvailable = prefs?.webPushAvailable ?? false;
  const publicKey = prefs?.webPushPublicKey ?? null;
  const hasCurrentRegistered = Boolean(
    browserSubscribed || (localSubId && items.some((item) => item.id === localSubId)),
  );

  return (
    <section
      id="notifications"
      className="people-settings-section"
      aria-labelledby="settings-notifications-heading"
    >
      <div className="people-settings-section__head">
        <h2 id="settings-notifications-heading" className="people-settings-section__title">
          Thông báo trình duyệt
        </h2>
        <p className="people-settings-section__lead">
          Nhận thông báo Web Push ngoài tab ứng dụng. Thông báo trong ứng dụng luôn bật và là kênh
          chính.
        </p>
      </div>

      <div className="people-settings-section__body settings-push">
        {preferences.isPending ? (
          <PageLoader label="Đang tải cài đặt thông báo…" />
        ) : preferences.isError ? (
          <ErrorState
            headingLevel={3}
            title="Không tải được cài đặt thông báo"
            message={getApiErrorMessage(preferences.error)}
            onRetry={() => void preferences.refetch()}
          />
        ) : prefs ? (
          <>
            <div className="settings-push__row">
              <div>
                <p className="settings-push__label">Trong ứng dụng (In-app)</p>
                <p className="people-meta">
                  Cảnh báo và nhắc chăm sóc luôn hiển thị trong hộp thông báo khi ứng dụng mở.
                </p>
              </div>
              <StatusPill tone="teal">Luôn bật</StatusPill>
            </div>

            {!serverAvailable ? (
              <Alert tone="info" title="Web Push chưa được bật trên máy chủ">
                Máy chủ hiện đang tắt cờ Web Push. Bạn vẫn nhận đầy đủ cảnh báo và nhắc chăm sóc
                trong ứng dụng khi đang mở tab.
              </Alert>
            ) : !supported ? (
              <Alert tone="info" title="Trình duyệt hiện tại không hỗ trợ Web Push">
                Cần trình duyệt hỗ trợ Service Worker và Push API trên kết nối HTTPS (hoặc
                localhost).
              </Alert>
            ) : permission === 'denied' ? (
              <Alert tone="warning" title="Trình duyệt đang chặn quyền thông báo">
                Bạn đã từ chối quyền thông báo cho địa chỉ này. Hãy mở cài đặt quyền trang web trong
                trình duyệt để cho phép, sau đó tải lại trang.
              </Alert>
            ) : null}

            <div className="settings-push__toggles">
              <label className="settings-push__check">
                <input
                  type="checkbox"
                  checked={prefs.webPush}
                  disabled={!serverAvailable || savePreferences.isPending}
                  onChange={(event) => {
                    setStatusMessage(null);
                    savePreferences.mutate({ webPush: event.target.checked });
                  }}
                />
                <span>
                  <strong>Cảnh báo khẩn và nhắc lại</strong>
                  <span className="field__hint">
                    Đẩy thông báo khi có nghi ngã, yêu cầu trợ giúp (SOS) hoặc nhắc lại leo thang.
                  </span>
                </span>
              </label>

              <label className="settings-push__check">
                <input
                  type="checkbox"
                  checked={prefs.webPushCare}
                  disabled={!serverAvailable || savePreferences.isPending}
                  onChange={(event) => {
                    setStatusMessage(null);
                    savePreferences.mutate({ webPushCare: event.target.checked });
                  }}
                />
                <span>
                  <strong>Nhắc vận động và bản tin cuối ngày</strong>
                  <span className="field__hint">
                    Mặc định tắt. Nội dung thông báo trên trình duyệt chỉ là câu ngắn, không lộ số
                    đo sức khỏe trên màn hình khóa.
                  </span>
                </span>
              </label>
            </div>

            {savePreferences.isError ? (
              <Alert tone="error" title="Chưa lưu được tuỳ chọn thông báo">
                {getApiErrorMessage(savePreferences.error)}
              </Alert>
            ) : null}

            {serverAvailable && supported ? (
              <div className="settings-push__device">
                <p className="settings-push__label">Trình duyệt hiện tại</p>
                <p className="people-meta">
                  {hasCurrentRegistered
                    ? 'Trình duyệt này đã đăng ký nhận Web Push. Khi bạn đăng xuất, hệ thống sẽ tự gỡ đăng ký của trình duyệt này.'
                    : 'Trình duyệt này chưa đăng ký nhận Web Push.'}
                </p>
                <div className="people-actions">
                  {hasCurrentRegistered ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={disableBrowser.isPending}
                      onClick={() => {
                        setStatusMessage(null);
                        disableBrowser.mutate();
                      }}
                    >
                      {disableBrowser.isPending ? 'Đang hủy…' : 'Hủy trên trình duyệt này'}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={
                        enableBrowser.isPending || !publicKey || permission === 'denied'
                      }
                      onClick={() => {
                        if (!publicKey) return;
                        setStatusMessage(null);
                        enableBrowser.mutate(publicKey);
                      }}
                    >
                      {enableBrowser.isPending ? 'Đang đăng ký…' : 'Đăng ký trình duyệt này'}
                    </Button>
                  )}
                </div>
                {hasCurrentRegistered && !prefs.webPush && !prefs.webPushCare ? (
                  <p className="field__hint">
                    Trình duyệt đã đăng ký nhưng cả hai công tắc thông báo ở trên đang tắt. Hãy bật
                    ít nhất một mục để nhận thông báo.
                  </p>
                ) : null}
              </div>
            ) : null}

            {browserError ? (
              <Alert tone="error" title="Chưa cập nhật được thiết bị Web Push">
                {browserError}
              </Alert>
            ) : null}

            {statusMessage ? (
              <p className="settings-push__status" role="status">
                {statusMessage}
              </p>
            ) : null}

            <div className="settings-push__list-wrap">
              <h3 className="settings-push__subhead">Thiết bị đã đăng ký nhận Web Push</h3>
              {subscriptions.isPending ? (
                <PageLoader label="Đang tải danh sách thiết bị…" />
              ) : subscriptions.isError ? (
                <ErrorState
                  headingLevel={4}
                  title="Không tải được danh sách thiết bị Web Push"
                  message={getApiErrorMessage(subscriptions.error)}
                  onRetry={() => void subscriptions.refetch()}
                />
              ) : items.length === 0 ? (
                <p className="people-meta">Chưa có trình duyệt nào đăng ký nhận Web Push.</p>
              ) : (
                <ul className="people-list" aria-label="Thiết bị nhận Web Push">
                  {items.map((item) => {
                    const isCurrent = item.id === localSubId;
                    const removing = removeDevice.isPending && removeDevice.variables === item.id;
                    return (
                      <li key={item.id} className="people-row">
                        <div className="people-row__identity">
                          <p className="people-row__name">
                            {item.endpointHost}{' '}
                            {isCurrent ? <StatusPill tone="teal">Trình duyệt này</StatusPill> : null}
                          </p>
                          <p className="people-row__meta">
                            Đăng ký lúc {formatDateTime(item.createdAt)}
                            {item.lastUsedAt
                              ? ` · gửi gần nhất ${formatDateTime(item.lastUsedAt)}`
                              : ' · chưa gửi lần nào'}
                          </p>
                        </div>
                        <div className="people-row__actions">
                          <Button
                            variant="danger-quiet"
                            size="sm"
                            disabled={removing}
                            onClick={() => removeDevice.mutate(item.id)}
                            aria-label={`Xoá thiết bị ${item.endpointHost}`}
                          >
                            {removing ? 'Đang xoá…' : 'Xoá thiết bị'}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {removeDevice.isError ? (
                <Alert tone="error" title="Chưa xoá được thiết bị">
                  {getApiErrorMessage(removeDevice.error)}
                </Alert>
              ) : null}
            </div>

            <p className="field__hint">
              Web Push là kênh phụ: không thay thế cuộc gọi cấp cứu và không bảo đảm hoạt động trên
              mọi nền tảng khi đóng trình duyệt.
            </p>
          </>
        ) : null}
      </div>
    </section>
  );
}
