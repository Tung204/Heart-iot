import { useQuery } from '@tanstack/react-query';
import {
  adminJobsSchema,
  adminOutboxSummarySchema,
  retentionPreviewSchema,
  type AdminJobHealthStatus,
  type RetentionLayer,
} from '@heart-iot/contracts/admin';
import type { ReactNode } from 'react';
import { Button } from '../../components/Button';
import { StatusPill, type PillTone } from '../../components/StatusPill';
import { apiRequest, getApiErrorMessage, parseResponse } from '../../lib/api';
import { formatNumber, formatRelativeTime } from '../../lib/format';

const JOB_LABELS = {
  alert_escalation: 'Báo lại cảnh báo',
  care_scheduler: 'Nhắc việc và bản tin',
  retention: 'Dọn dữ liệu cũ',
} as const;

const JOB_STATUS: Record<AdminJobHealthStatus, { label: string; tone: PillTone }> = {
  ok: { label: 'Tốt', tone: 'success' },
  failed: { label: 'Có lỗi', tone: 'danger' },
  stale: { label: 'Quá hạn', tone: 'warning' },
  never: { label: 'Chưa chạy', tone: 'neutral' },
};

const LAYER_LABELS: Record<RetentionLayer, string> = {
  telemetry: 'Số đo',
  notifications: 'Thông báo',
  realtime: 'Tin trực tiếp',
  aiSummaries: 'Tóm tắt của trợ lý',
  assistantDrafts: 'Lịch nháp',
};

function SystemPanel({
  id,
  title,
  query,
  children,
}: {
  id: string;
  title: string;
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  children: ReactNode;
}) {
  return (
    <section className="panel" aria-labelledby={id}>
      <h2 id={id} className="panel__title">
        {title}
      </h2>
      {query.isPending ? (
        <p className="panel__note" role="status">
          Đang tải…
        </p>
      ) : query.isError ? (
        <div role="alert">
          <p className="panel__note">{getApiErrorMessage(query.error)}</p>
          <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

/** Tình trạng vận hành, chỉ đọc: việc chạy nền, hàng gửi thông báo, dữ liệu sắp dọn (FR-18). */
export function SystemHealth() {
  const jobs = useQuery({
    queryKey: ['admin', 'jobs'],
    queryFn: async ({ signal }) =>
      parseResponse(adminJobsSchema, await apiRequest<unknown>('/admin/jobs', { signal })),
    staleTime: 30_000,
  });
  const outbox = useQuery({
    queryKey: ['admin', 'outbox'],
    queryFn: async ({ signal }) =>
      parseResponse(adminOutboxSummarySchema, await apiRequest<unknown>('/admin/outbox/summary', { signal })),
    staleTime: 30_000,
  });
  const retention = useQuery({
    queryKey: ['admin', 'retention'],
    queryFn: async ({ signal }) =>
      parseResponse(retentionPreviewSchema, await apiRequest<unknown>('/admin/retention/preview', { signal })),
    staleTime: 30_000,
  });

  const layers = retention.data?.layers.filter((layer) => layer.days !== null) ?? [];

  return (
    <div className="admin-system">
      <SystemPanel id="admin-jobs-title" title="Việc chạy nền" query={jobs}>
        <ul className="admin-system__list">
          {jobs.data?.jobs.map((job) => (
            <li key={job.key}>
              <span>
                <strong>{JOB_LABELS[job.key]}</strong>
                {job.lastRun ? <small>{formatRelativeTime(job.lastRun.startedAt)}</small> : null}
              </span>
              <StatusPill tone={JOB_STATUS[job.status].tone}>{JOB_STATUS[job.status].label}</StatusPill>
            </li>
          ))}
        </ul>
      </SystemPanel>

      <SystemPanel id="admin-outbox-title" title="Gửi thông báo" query={outbox}>
        {outbox.data ? (
          <>
            <ul className="admin-system__list">
              {(
                [
                  ['Đã gửi', outbox.data.byStatus.sent],
                  ['Đang chờ', outbox.data.inFlight],
                  ['Gửi lỗi', outbox.data.byStatus.failed],
                ] as const
              ).map(([label, value]) => (
                <li key={label}>
                  <span>{label}</span>
                  {label === 'Gửi lỗi' && value > 0 ? (
                    <StatusPill tone="danger">{formatNumber(value)}</StatusPill>
                  ) : (
                    <strong>{formatNumber(value)}</strong>
                  )}
                </li>
              ))}
            </ul>
            {outbox.data.oldestOpenAt ? (
              <p className="panel__note">Tin chờ lâu nhất: {formatRelativeTime(outbox.data.oldestOpenAt)}.</p>
            ) : null}
          </>
        ) : null}
      </SystemPanel>

      <SystemPanel id="admin-retention-title" title="Dọn dữ liệu cũ" query={retention}>
        {retention.data ? (
          <>
            <p>
              <StatusPill tone={retention.data.enabled ? 'success' : 'neutral'}>
                {retention.data.enabled ? 'Đang bật' : 'Đang tắt'}
              </StatusPill>
            </p>
            {layers.length > 0 ? (
              <ul className="admin-system__list">
                {layers.map((layer) => (
                  <li key={layer.layer}>
                    <span>
                      <strong>{LAYER_LABELS[layer.layer]}</strong>
                      <small>giữ {layer.days} ngày</small>
                    </span>
                    <span>{formatNumber(layer.wouldDelete)} dòng quá hạn</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="panel__note">Chưa đặt thời hạn giữ. Thời hạn đặt trong cấu hình máy chủ.</p>
            )}
          </>
        ) : null}
      </SystemPanel>
    </div>
  );
}
