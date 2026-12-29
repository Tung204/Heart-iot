import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { createDeviceSchema, type CreateDeviceInput, type DeviceAdminSummary } from '@heart-iot/contracts/devices';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { PageLoader } from '../../components/PageLoader';
import { pairingLink } from '@heart-iot/contracts/devices';
import { QrCode } from '../../components/QrCode';
import { StatusPill } from '../../components/StatusPill';
import type { PillTone } from '../../components/StatusPill';
import { getApiErrorMessage, isConflictError } from '../../lib/api';
import { TextField } from '../../components/Field';
import { formatDateTime, formatRelativeTime } from '../../lib/format';
import { Repairs } from '../tasks/Repairs';
import {
  adminQueryKeys,
  createAdminDevice,
  fetchAdminDevices,
  fetchPolicyState,
  issueAdminClaimCode,
  rotateAdminDeviceKey,
} from './api';

const DEVICE_STATUS_LABELS: Record<string, string> = {
  active: 'Đã kích hoạt',
  disabled: 'Đã vô hiệu hóa',
};

const DEVICE_STATUS_TONES: Record<string, PillTone> = {
  active: 'teal',
  disabled: 'brick',
};

type ConnectionState = 'online' | 'offline' | 'never' | 'unknown';

const CONNECTION_LABELS: Record<ConnectionState, string> = {
  online: 'Đang kết nối',
  offline: 'Mất kết nối',
  never: 'Chưa từng kết nối',
  unknown: 'Chưa rõ kết nối',
};

const CONNECTION_TONES: Record<ConnectionState, PillTone> = {
  online: 'teal',
  offline: 'brick',
  never: 'neutral',
  unknown: 'neutral',
};

type OneTimeSecret = {
  kind: 'claim' | 'key';
  deviceId: string;
  deviceLabel: string;
  deviceSerial: string;
  value: string;
  expiresAt: string | null;
};

type CopyState = 'idle' | 'copied' | 'failed';

/**
 * Kết nối chỉ suy ra từ `lastSeenAt` và ngưỡng ngoại tuyến của policy đang áp dụng.
 * Không có policy thì trả `unknown` — không đoán trực tuyến/ngoại tuyến.
 */
function connectionState(
  lastSeenAt: string | null,
  offlineAfterSeconds: number | undefined,
  now = Date.now(),
): ConnectionState {
  if (!lastSeenAt) return 'never';
  if (offlineAfterSeconds === undefined) return 'unknown';
  const seen = new Date(lastSeenAt).getTime();
  if (Number.isNaN(seen)) return 'unknown';
  return now - seen <= offlineAfterSeconds * 1000 ? 'online' : 'offline';
}

function DeviceSecretPanel({
  secret,
  onDismiss,
}: {
  secret: OneTimeSecret;
  onDismiss: () => void;
}) {
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const onCopy = () => {
    if (!navigator.clipboard?.writeText) {
      setCopyState('failed');
      return;
    }
    void navigator.clipboard
      .writeText(secret.value)
      .then(() => setCopyState('copied'))
      .catch(() => setCopyState('failed'));
  };
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isClaim = secret.kind === 'claim';

  // Đưa focus tới tiêu đề để người dùng bàn phím/screen reader biết vùng mã vừa xuất hiện.
  useEffect(() => {
    headingRef.current?.focus();
  }, [secret.kind, secret.value]);

  return (
    <section className="admin-device-secret" aria-labelledby={headingId}>
      <div className="admin-device-secret__head">
        <h2 id={headingId} className="section-title" tabIndex={-1} ref={headingRef}>
          {isClaim ? 'Mã gắn vòng đeo mới' : 'Khóa vòng đeo mới'}
        </h2>
        <StatusPill tone="sand">Chỉ hiển thị một lần</StatusPill>
      </div>
      <p className="admin-device-secret__lead">
        {isClaim ? 'Mã gắn vòng đeo' : 'Khóa vòng đeo'} cho{' '}
        <strong>{secret.deviceLabel || secret.deviceSerial}</strong>{' '}
        <span className="admin-device__serial">(serial {secret.deviceSerial})</span>.
      </p>
      {isClaim ? (
        <QrCode text={pairingLink(window.location.origin, secret.value)} label="Mã QR để gắn vòng đeo" />
      ) : null}
      <p className="admin-device-secret__value">
        <code>{secret.value}</code>
      </p>
      <div className="admin-device-secret__actions">
        <Button variant="secondary" size="sm" onClick={onCopy}>
          {copyState === 'copied'
            ? 'Đã sao chép'
            : isClaim
              ? 'Sao chép mã'
              : 'Sao chép khóa'}
        </Button>
        <Button variant="subtle" size="sm" onClick={onDismiss}>
          Tôi đã lưu, ẩn đi
        </Button>
      </div>
      {copyState === 'copied' ? (
        <p className="field__hint" role="status">
          Đã sao chép vào bộ nhớ tạm. Hãy dán vào nơi cần dùng rồi xóa khỏi bộ nhớ tạm.
        </p>
      ) : null}
      {copyState === 'failed' ? (
        <p className="field__hint" role="status">
          Trình duyệt chặn sao chép. Hãy chọn dòng ở trên rồi tự sao chép.
        </p>
      ) : null}
      {isClaim && secret.expiresAt ? (
        <p className="field__hint">Mã hết hạn lúc {formatDateTime(secret.expiresAt)}.</p>
      ) : null}
      <p className="admin-device-secret__warning">
        <strong>Không chia sẻ {isClaim ? 'mã này' : 'khóa này'} qua email, tin nhắn hay ảnh chụp màn hình.</strong>{' '}
        {isClaim
          ? 'Mã dùng một lần để gắn vòng đeo cho một người.'
          : 'Vòng đeo chỉ gửi được số đo sau khi nạp khóa mới.'}{' '}
        Sau khi ẩn, không xem lại được — nếu mất phải tạo lại.
      </p>
    </section>
  );
}

/** Thêm vòng đeo mới (FR-11). Khóa và mã gắn hiện đúng một lần sau khi tạo. */
function CreateDeviceForm({
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  pending: boolean;
  error: unknown;
  onSubmit: (input: CreateDeviceInput) => void;
  onCancel: () => void;
}) {
  const [serial, setSerial] = useState('');
  const [label, setLabel] = useState('');
  const [errors, setErrors] = useState<{ serial?: string; label?: string }>({});
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = createDeviceSchema.safeParse({ serial: serial.trim(), label });
    if (parsed.success) {
      setErrors({});
      onSubmit(parsed.data);
      return;
    }
    const failed = new Set(parsed.error.issues.map((issue) => issue.path[0]));
    setErrors({
      serial: failed.has('serial')
        ? 'Số sê-ri dài 3–64 ký tự, chỉ gồm chữ không dấu, số và các dấu . _ -'
        : undefined,
      label: failed.has('label') ? 'Nhập tên vòng đeo, tối đa 80 ký tự.' : undefined,
    });
  };
  return (
    <form className="admin-device-form" onSubmit={submit} noValidate aria-label="Thêm vòng đeo">
      <TextField
        id="admin-device-serial"
        label="Số sê-ri"
        value={serial}
        onChange={(event) => setSerial(event.target.value)}
        error={errors.serial}
        hint="Số in trên vòng đeo, ví dụ HEART-0002."
        autoComplete="off"
        maxLength={64}
      />
      <TextField
        id="admin-device-label"
        label="Tên vòng đeo"
        value={label}
        onChange={(event) => setLabel(event.target.value)}
        error={errors.label}
        hint="Tên người dùng nhìn thấy, ví dụ Vòng tay của bà An."
        autoComplete="off"
        maxLength={80}
      />
      {error ? (
        <Alert tone="error" title="Chưa thêm được vòng đeo">
          {isConflictError(error) ? 'Số sê-ri này đã có trong hệ thống.' : getApiErrorMessage(error)}
        </Alert>
      ) : null}
      <div className="admin-device-form__actions">
        <Button type="submit" disabled={pending}>
          {pending ? 'Đang thêm…' : 'Thêm vòng đeo'}
        </Button>
        <Button variant="subtle" onClick={onCancel} disabled={pending}>
          Hủy
        </Button>
      </div>
    </form>
  );
}

/**
 * Tab Vòng đeo trong Admin (FR-11):
 * - Đọc GET /admin/devices (serial, nhãn, trạng thái, hồ sơ đang gắn, firmware, lần thấy cuối).
 * - Tạo claim code / rotate key qua endpoint admin; mã và khóa chỉ hiển thị một lần.
 * - Không hiển thị nhịp tim hay bất kỳ dữ liệu sức khỏe nào; API admin cũng không trả các trường đó.
 */
export function AdminDevicesTab() {
  const [secrets, setSecrets] = useState<OneTimeSecret[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [rotateTargetId, setRotateTargetId] = useState<string | null>(null);
  const claimHintBaseId = useId();

  const devices = useQuery({
    queryKey: adminQueryKeys.devices,
    queryFn: ({ signal }) => fetchAdminDevices(signal),
    staleTime: 15_000,
  });

  // Ngưỡng offline của policy giúp nhãn kết nối khớp với tổng quan admin.
  const policy = useQuery({
    queryKey: adminQueryKeys.policy('device_runtime'),
    queryFn: ({ signal }) => fetchPolicyState('device_runtime', signal),
    staleTime: 60_000,
  });

  const create = useMutation({
    mutationFn: createAdminDevice,
    onSuccess: ({ device, deviceKey, claimCode, claimCodeExpiresAt }) => {
      const owner = { deviceId: device.id, deviceLabel: device.label, deviceSerial: device.serial };
      setSecrets([
        { ...owner, kind: 'key', value: deviceKey, expiresAt: null },
        { ...owner, kind: 'claim', value: claimCode, expiresAt: claimCodeExpiresAt },
      ]);
      setFormOpen(false);
      void devices.refetch();
    },
  });

  const issueClaim = useMutation({
    mutationFn: (device: DeviceAdminSummary) => issueAdminClaimCode(device.id),
    onSuccess: (result, device) => {
      setSecrets([{
        kind: 'claim',
        deviceId: device.id,
        deviceLabel: device.label,
        deviceSerial: device.serial,
        value: result.claimCode,
        expiresAt: result.expiresAt,
      }]);
    },
    // UI có thể đang hiển thị danh sách cũ: server từ chối vì vòng đeo đã gắn hồ sơ
    // thì tải lại để nút khóa đúng trạng thái thay vì lặp lại lời gọi.
    onError: (error) => {
      if (isConflictError(error)) void devices.refetch();
    },
  });

  const rotate = useMutation({
    mutationFn: (device: DeviceAdminSummary) => rotateAdminDeviceKey(device.id),
    onSuccess: (result, device) => {
      setSecrets([{
        kind: 'key',
        deviceId: device.id,
        deviceLabel: device.label,
        deviceSerial: device.serial,
        value: result.deviceKey,
        expiresAt: null,
      }]);
      setRotateTargetId(null);
    },
  });

  const startClaimCode = (device: DeviceAdminSummary) => {
    issueClaim.reset();
    rotate.reset();
    setRotateTargetId(null);
    issueClaim.mutate(device);
  };

  const startRotateConfirm = (device: DeviceAdminSummary) => {
    issueClaim.reset();
    rotate.reset();
    setRotateTargetId(device.id);
  };

  if (devices.isPending) return <PageLoader label="Đang tải danh sách vòng đeo…" />;
  if (devices.isError) {
    return (
      <ErrorState
        title="Không tải được danh sách vòng đeo"
        message={getApiErrorMessage(devices.error)}
        onRetry={() => void devices.refetch()}
      />
    );
  }

  const items = devices.data?.items ?? [];
  const offlineAfterSeconds = policy.data?.active.value.offlineAfterSeconds;

  return (
    <div className="stack">
      {secrets.map((secret) => (
        <DeviceSecretPanel
          key={`${secret.deviceId}-${secret.kind}-${secret.value}`}
          secret={secret}
          onDismiss={() => setSecrets((current) => current.filter((item) => item !== secret))}
        />
      ))}

      {issueClaim.isError ? (
        <Alert tone="error" title="Không tạo được mã gắn vòng đeo">
          {getApiErrorMessage(issueClaim.error)}
        </Alert>
      ) : null}
      {rotate.isError ? (
        <Alert tone="error" title="Không đổi được khóa vòng đeo">
          {getApiErrorMessage(rotate.error)}
        </Alert>
      ) : null}

      <section aria-labelledby="admin-devices-heading" className="admin-devices">
        <div className="admin-section-head">
          <div>
            <h2 id="admin-devices-heading" className="admin-section-title">
              Vòng đeo đã thêm
            </h2>
          </div>
          <div className="admin-device-form__actions">
            {formOpen ? null : (
              <Button
                size="sm"
                onClick={() => {
                  create.reset();
                  setFormOpen(true);
                }}
              >
                Thêm vòng đeo
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void devices.refetch()}
              disabled={devices.isFetching}
            >
              {devices.isFetching ? 'Đang tải lại…' : 'Tải lại'}
            </Button>
          </div>
        </div>
        {formOpen ? (
          <CreateDeviceForm
            pending={create.isPending}
            error={create.error}
            onSubmit={(input) => create.mutate(input)}
            onCancel={() => setFormOpen(false)}
          />
        ) : null}
        {items.length === 0 ? (
          <EmptyState
            title="Chưa có vòng đeo nào"
            description="Bấm “Thêm vòng đeo” để tạo khóa và mã gắn cho vòng đeo đầu tiên."
          />
        ) : (
          <ul className="admin-device-list" aria-label="Danh sách vòng đeo">
            {items.map((device) => {
              const connection = connectionState(device.lastSeenAt, offlineAfterSeconds);
              const statusLabel = DEVICE_STATUS_LABELS[device.status] ?? device.status;
              const statusTone = DEVICE_STATUS_TONES[device.status] ?? 'neutral';
              const relativeSeen = formatRelativeTime(device.lastSeenAt);
              const claimPending = issueClaim.isPending && issueClaim.variables?.id === device.id;
              const rotatePending = rotate.isPending && rotate.variables?.id === device.id;
              const assigned = device.assignedSubjectId !== null;
              const claimHintId = `${claimHintBaseId}-${device.id}`;

              return (
                <li key={device.id} className="admin-device">
                  <div className="admin-device__head">
                    <div className="admin-device__identity">
                      <h3 className="admin-device__name">{device.label || device.serial}</h3>
                      <p className="admin-device__serial">
                        Số sê-ri <code>{device.serial}</code>
                      </p>
                    </div>
                    <div className="admin-device__pills">
                      <StatusPill tone={statusTone}>{statusLabel}</StatusPill>
                      <StatusPill tone={CONNECTION_TONES[connection]}>
                        {CONNECTION_LABELS[connection]}
                      </StatusPill>
                      {connection === 'offline' && offlineAfterSeconds !== undefined ? (
                        <span className="admin-device__connection-hint">
                          Không gửi số đo hơn {offlineAfterSeconds} giây.
                        </span>
                      ) : null}
                      {connection === 'unknown' ? (
                        <span className="admin-device__connection-hint">
                          Chưa tải được cài đặt nên chưa rõ kết nối.
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <dl className="admin-device__facts">
                    <div>
                      <dt>Người đeo</dt>
                      <dd>
                        {device.assignedSubjectId ? (
                          <span className="admin-device__subject" title={device.assignedSubjectId}>
                            Mã{' '}
                            <code className="admin-device__id">
                              {device.assignedSubjectId.slice(0, 8)}
                            </code>
                          </span>
                        ) : (
                          'Chưa có người đeo'
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Phiên bản phần mềm</dt>
                      <dd>{device.firmwareVersion ?? 'Chưa rõ'}</dd>
                    </div>
                    <div>
                      <dt>Gửi số đo gần nhất</dt>
                      <dd>
                        {device.lastSeenAt ? (
                          <>
                            {formatDateTime(device.lastSeenAt)}
                            {relativeSeen ? ` · ${relativeSeen}` : ''}
                          </>
                        ) : (
                          'Chưa từng kết nối'
                        )}
                      </dd>
                    </div>
                  </dl>

                  <div className="admin-device__actions">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => startClaimCode(device)}
                      disabled={assigned || issueClaim.isPending || rotate.isPending}
                      aria-describedby={assigned ? claimHintId : undefined}
                    >
                      {claimPending ? 'Đang tạo mã…' : 'Tạo mã gắn vòng đeo'}
                    </Button>
                    {assigned ? (
                      <p id={claimHintId} className="field__hint admin-device__claim-hint">
                        Đang có người đeo. Gỡ vòng ra rồi mới tạo mã.
                      </p>
                    ) : null}
                    {rotateTargetId === device.id ? (
                      <div
                        className="admin-device__confirm"
                        role="group"
                        aria-label={`Xác nhận đổi khóa cho vòng đeo ${device.serial}`}
                      >
                        <p>
                          Vòng đeo sẽ ngừng gửi số đo đến khi được nạp khóa mới. Không hoàn tác được.
                        </p>
                        <div className="admin-device__confirm-actions">
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => rotate.mutate(device)}
                            disabled={rotate.isPending}
                          >
                            {rotatePending ? 'Đang đổi khóa…' : 'Xác nhận đổi khóa'}
                          </Button>
                          <Button
                            variant="subtle"
                            size="sm"
                            onClick={() => setRotateTargetId(null)}
                            disabled={rotate.isPending}
                          >
                            Hủy
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        variant="danger-quiet"
                        size="sm"
                        onClick={() => startRotateConfirm(device)}
                        disabled={issueClaim.isPending || rotate.isPending}
                      >
                        Đổi khóa vòng đeo
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <Repairs subject={null} />
    </div>
  );
}
