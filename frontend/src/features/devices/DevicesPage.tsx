import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { pairingCodeFrom } from '@heart-iot/contracts/devices';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from '../../components/Alert';
import { BackLink } from '../../components/BackLink';
import { Button, ButtonLink } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { PageHeader } from '../../components/PageHeader';
import { PageLoader } from '../../components/PageLoader';
import { StatusPill } from '../../components/StatusPill';
import type { PillTone } from '../../components/StatusPill';
import { formatDateTime, formatRelativeTime } from '../../lib/format';
import { getApiErrorMessage } from '../../lib/api';
import { queryKeys } from '../../lib/query';
import { useActiveSubject } from '../subjects/selection';
import { useSubjects } from '../subjects/useSubjects';
import { Repairs } from '../tasks/Repairs';
import { AddDevice } from './AddDevice';
import { claimDevice, fetchSubjectDevices, releaseDevice } from './api';
import '../../styles/people.css';
import './devices.css';

const FRESHNESS_LABELS = {
  live: 'Đang kết nối',
  stale: 'Chưa có số đo mới',
  offline: 'Mất kết nối',
  never: 'Chưa từng kết nối',
} as const;

/**
 * Freshness chỉ dùng amber/neutral: offline/stale của thiết bị không phải sự cố
 * an toàn như incident nên không tô đỏ khẩn.
 */
const FRESHNESS_TONES: Record<keyof typeof FRESHNESS_LABELS, PillTone> = {
  live: 'success',
  stale: 'warning',
  offline: 'warning',
  never: 'neutral',
};

const BACK = <BackLink to="/app/subjects" label="Gia đình" />;

/**
 * /app/devices — thiết bị của hồ sơ đang xem:
 * - Chỉ chủ hồ sơ mới thấy/gửi claim & release; người thân chỉ đọc metadata theo
 *   quyền và không phát sinh request ghi.
 * - Nhịp tim chỉ hiện khi có quyền xem số đo; pin/trạng thái kết nối luôn có.
 * - Claim thành công chỉ báo “Đã gắn thiết bị”, KHÔNG hứa thiết bị đã trực tuyến.
 * - Đổi hồ sơ sẽ reset mã/lỗi/xác nhận; response muộn của hồ sơ cũ không ghi
 *   trạng thái sang hồ sơ mới.
 */
export function DevicesPage() {
  const subjects = useSubjects();
  const activeSubject = useActiveSubject(subjects.data);
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  /** Quét QR bằng camera điện thoại sẽ mở `/app/devices?code=…`. */
  const linkedCode = pairingCodeFrom(params.get('code') ?? '') ?? '';
  const [releasingId, setReleasingId] = useState<string | null>(null);
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimNotice, setClaimNotice] = useState<string | null>(null);
  const [releaseError, setReleaseError] = useState<string | null>(null);
  /** Thiết bị cần focus lại khi nút “Tháo gắn” được mount lại sau khi huỷ. */
  const pendingFocusRef = useRef<string | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const releaseTriggerRef = useRef<HTMLButtonElement | null>(null);
  const currentSubjectId = activeSubject?.id ?? null;
  const activeSubjectIdRef = useRef<string | null>(currentSubjectId);
  activeSubjectIdRef.current = currentSubjectId;

  const isOwner = activeSubject?.role === 'owner';
  const canSeeMeasurements = activeSubject?.permissions.canViewMeasurements !== false;

  const devices = useQuery({
    queryKey: activeSubject
      ? queryKeys.subjectDevices(activeSubject.id)
      : (['subjects', 'none', 'devices'] as const),
    queryFn: ({ signal }) =>
      activeSubject ? fetchSubjectDevices(activeSubject.id, signal) : Promise.resolve(null),
    enabled: Boolean(activeSubject),
    staleTime: 15_000,
  });

  // Xác nhận tháo gắn mở ra thì focus vào “Hủy” để Escape dùng được ngay.
  useEffect(() => {
    if (releasingId) cancelButtonRef.current?.focus();
  }, [releasingId]);

  const claim = useMutation({
    mutationFn: ({ subjectId, code }: { subjectId: string; code: string }) =>
      claimDevice(subjectId, { claimCode: code }),
    onSuccess: (_result, { subjectId }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.subjectDevices(subjectId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.subjectStatus(subjectId) });
      // Response của hồ sơ cũ không được đổi form/thông báo của hồ sơ đang xem.
      if (activeSubjectIdRef.current !== subjectId) return;
      setClaimOpen(false);
      if (params.has('code')) setParams({}, { replace: true });
      setClaimNotice(
        'Đã gắn vòng đeo. Bật vòng đeo để bắt đầu gửi dữ liệu.',
      );
    },
  });

  const release = useMutation({
    mutationFn: ({ deviceId }: { subjectId: string; deviceId: string }) =>
      releaseDevice(deviceId),
    onSuccess: (_result, { subjectId }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.subjectDevices(subjectId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.subjectStatus(subjectId) });
      if (activeSubjectIdRef.current !== subjectId) return;
      setReleasingId(null);
      setReleaseError(null);
    },
    onError: (error) => setReleaseError(getApiErrorMessage(error)),
  });

  // Đổi hồ sơ: bỏ mã đang nhập, lỗi, xác nhận và thông báo của hồ sơ trước —
  // kể cả lỗi của mutation đang bay từ hồ sơ cũ.
  useEffect(() => {
    setReleasingId(null);
    setClaimOpen(false);
    setClaimNotice(null);
    setReleaseError(null);
    claim.reset();
    release.reset();
  }, [currentSubjectId]);

  if (!activeSubject && !subjects.isPending && !subjects.isError) {
    return (
      <div className="stack people-page">
        <PageHeader title="Vòng đeo" breadcrumb={BACK} />
        <EmptyState
          art="user"
          title="Chưa có ai để theo dõi"
          description="Thêm người thân trước, rồi gắn vòng đeo."
          action={<ButtonLink to="/app/subjects">Thêm người</ButtonLink>}
        />
      </div>
    );
  }

  const cancelRelease = (deviceId: string) => {
    pendingFocusRef.current = deviceId;
    setReleasingId(null);
  };

  const handleReleaseKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || release.isPending) return;
    event.preventDefault();
    event.stopPropagation();
    if (releasingId) cancelRelease(releasingId);
  };

  const items = devices.data?.items ?? [];
  const hasDevices = items.length > 0;
  const showClaimForm = isOwner && (claimOpen || !hasDevices || linkedCode !== '');

  return (
    <div className="stack people-page">
      <PageHeader
        title="Vòng đeo"
        breadcrumb={BACK}
        actions={
          isOwner && hasDevices && !showClaimForm ? (
            <Button variant="secondary" onClick={() => setClaimOpen(true)}>
              Thêm vòng đeo
            </Button>
          ) : null
        }
      />

      {devices.isSuccess && showClaimForm ? (
        <section aria-labelledby="claim-heading" className={`panel${hasDevices ? '' : ' devices-first'}`}>
          <h2 id="claim-heading" className="panel__title">
            {hasDevices ? 'Thêm vòng đeo' : 'Kết nối vòng đeo'}
          </h2>
          {activeSubject ? (
            <AddDevice
              key={activeSubject.id}
              subjectName={activeSubject.displayName}
              pending={claim.isPending}
              error={claim.isError ? getApiErrorMessage(claim.error) : null}
              initialCode={linkedCode}
              onClaim={(code) => claim.mutate({ subjectId: activeSubject.id, code })}
              onCancel={hasDevices ? () => setClaimOpen(false) : undefined}
            />
          ) : null}
        </section>
      ) : null}

      <section aria-labelledby="device-list-heading" className="devices-block">
        <h2 id="device-list-heading" className="visually-hidden">
          Vòng đeo đang dùng
        </h2>
        {claimNotice ? <Alert tone="success">{claimNotice}</Alert> : null}
        {devices.isPending ? (
          <PageLoader label="Đang tải danh sách thiết bị…" />
        ) : devices.isError ? (
          <ErrorState
            headingLevel={2}
            title="Không tải được danh sách thiết bị"
            message={getApiErrorMessage(devices.error)}
            onRetry={() => void devices.refetch()}
          />
        ) : !hasDevices && isOwner ? null : !hasDevices ? (
          <EmptyState
            headingLevel={3}
            art="watch"
            title="Chưa có vòng đeo"
            description="Người quản lý chưa gắn vòng đeo."
          />
        ) : (
          <ul className="people-list" aria-label="Danh sách thiết bị">
            {items.map((device, index) => (
              <li key={device.deviceId} className="people-row">
                <div className="people-row__identity">
                  <p className="people-row__name">
                    <span>{device.label || device.serial}</span>
                    <StatusPill tone={FRESHNESS_TONES[device.freshness]}>
                      {FRESHNESS_LABELS[device.freshness]}
                    </StatusPill>
                  </p>
                  <dl className="tiles device-facts">
                    {device.batteryPercent !== null ? (
                      <div className="tile">
                        <dt>Pin</dt>
                        <dd>{device.batteryPercent}%</dd>
                      </div>
                    ) : null}
                    {canSeeMeasurements && device.healthDataVisible !== false ? (
                      <div className="tile tile--heart">
                        <dt>Nhịp tim gần nhất</dt>
                        <dd>
                          {device.lastHeartRateBpm !== null && device.lastHeartRateQuality === 'valid' ? (
                            <>
                              {device.lastHeartRateBpm}
                              <small>nhịp/phút</small>
                            </>
                          ) : (
                            '—'
                          )}
                        </dd>
                      </div>
                    ) : null}
                    <div className="tile tile--words">
                      <dt>Gửi dữ liệu lần cuối</dt>
                      <dd>{device.lastSeenAt ? formatRelativeTime(device.lastSeenAt) : 'Chưa lần nào'}</dd>
                    </div>
                  </dl>
                  <details className="device-tech">
                    <summary>Thông số kỹ thuật</summary>
                    <dl className="people-kv">
                      <dt>Số máy</dt>
                      <dd className="people-code">{device.serial}</dd>
                      <dt>Lần đo cuối</dt>
                      <dd>{device.lastMeasuredAt ? formatDateTime(device.lastMeasuredAt) : 'Chưa có'}</dd>
                      <dt>Phiên bản phần mềm</dt>
                      <dd>{device.firmwareVersion ?? 'Chưa rõ'}</dd>
                    </dl>
                  </details>
                </div>
                {isOwner ? (
                  <div className="people-row__actions">
                    {releasingId === device.deviceId ? (
                      <div
                        className="people-confirm"
                        role="group"
                        aria-label={`Xác nhận tháo gắn ${device.label || device.serial}`}
                        onKeyDown={handleReleaseKeyDown}
                      >
                        <p className="people-confirm__text">
                          Tháo <strong>{device.label || device.serial}</strong>? Dữ liệu đo mới
                          sẽ dừng.
                        </p>
                        <div className="people-confirm__actions">
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={release.isPending}
                            onClick={() =>
                              activeSubject &&
                              release.mutate({
                                subjectId: activeSubject.id,
                                deviceId: device.deviceId,
                              })
                            }
                          >
                            {release.isPending ? 'Đang tháo…' : 'Tháo ra'}
                          </Button>
                          <Button
                            ref={cancelButtonRef}
                            variant="subtle"
                            size="sm"
                            onClick={() => cancelRelease(device.deviceId)}
                            disabled={release.isPending}
                          >
                            Hủy
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        ref={(element) => {
                          if (!element) return;
                          releaseTriggerRef.current = element;
                          if (pendingFocusRef.current === device.deviceId) {
                            pendingFocusRef.current = null;
                            element.focus();
                          }
                        }}
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setReleaseError(null);
                          setReleasingId(device.deviceId);
                        }}
                        aria-label={`Tháo gắn ${device.label || device.serial}`}
                      >
                        Tháo ra
                      </Button>
                    )}
                  </div>
                ) : index === items.length - 1 ? (
                  <p className="people-meta">Chỉ người quản lý gắn hoặc tháo được vòng đeo.</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {releaseError ? <Alert tone="error">{releaseError}</Alert> : null}
      </section>

      {activeSubject && hasDevices ? (
        <Repairs key={activeSubject.id} subject={activeSubject} devices={items} />
      ) : null}
    </div>
  );
}
