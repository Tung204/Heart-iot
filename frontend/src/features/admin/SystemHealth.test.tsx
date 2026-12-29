import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { errorEnvelope, mockResponse, renderPage } from '../../test/utils';
import { notificationKindSchema } from '@heart-iot/contracts/notifications';
import { SystemHealth } from './SystemHealth';

const NOW = '2026-11-14T08:00:00.000Z';
const counts = { pending: 1, sending: 1, sent: 1200, failed: 3, superseded: 0 };
const job = (key: string, status: string) => ({
  key,
  label: key,
  expectedIntervalSeconds: 60,
  staleAfterSeconds: 300,
  status,
  lastRunAgeSeconds: null,
  lastRun: null,
  lastSuccessAt: null,
  lastFailureAt: null,
});
const KINDS = notificationKindSchema.options;

function handler(url: string) {
  if (url.endsWith('/admin/jobs')) {
    return mockResponse({
      generatedAt: NOW,
      jobs: [job('alert_escalation', 'failed'), job('care_scheduler', 'ok'), job('retention', 'never')],
    });
  }
  if (url.endsWith('/admin/retention/preview')) {
    return mockResponse({
      enabled: false,
      configured: true,
      generatedAt: NOW,
      totalWouldDelete: 1500,
      layers: ['telemetry', 'notifications', 'realtime', 'aiSummaries', 'assistantDrafts'].map((layer, index) => ({
        layer,
        days: index === 0 ? 90 : null,
        cutoff: index === 0 ? NOW : null,
        wouldDelete: index === 0 ? 1500 : 0,
      })),
    });
  }
  return mockResponse(errorEnvelope('Máy chủ đang bận.', 'INTERNAL'), 500);
}

describe('Tình trạng hệ thống trên Quản trị', () => {
  it('việc chạy nền ghi bằng lời; dọn dữ liệu chỉ nêu lớp đã cấu hình; một khung lỗi không kéo khung khác', async () => {
    renderPage(<SystemHealth />, handler);

    const jobs = within(screen.getByRole('region', { name: 'Việc chạy nền' }));
    expect(await jobs.findByText('Có lỗi')).toBeInTheDocument();
    expect(jobs.getByText('Tốt')).toBeInTheDocument();
    expect(jobs.getByText('Chưa chạy')).toBeInTheDocument();

    const retention = within(screen.getByRole('region', { name: 'Dọn dữ liệu cũ' }));
    expect(await retention.findByText('Đang tắt')).toBeInTheDocument();
    expect(retention.getByText('1.500 dòng quá hạn')).toBeInTheDocument();
    expect(retention.getAllByRole('listitem')).toHaveLength(1);

    const outbox = within(screen.getByRole('region', { name: 'Gửi thông báo' }));
    expect(await outbox.findByRole('alert')).toHaveTextContent('Máy chủ đang bận.');
    expect(outbox.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });

  it('gửi thông báo: tách đã gửi, đang chờ, gửi lỗi', async () => {
    renderPage(<SystemHealth />, (url) =>
      url.endsWith('/admin/outbox/summary')
        ? mockResponse({
            generatedAt: NOW,
            total: 1205,
            inFlight: 2,
            dueNow: 1,
            oldestOpenAt: null,
            oldestOpenAgeSeconds: null,
            byStatus: counts,
            byChannel: ['in_app', 'web_push'].map((channel) => ({ channel, counts })),
            byKind: KINDS.map((kind) => ({ kind, counts })),
          })
        : handler(url),
    );
    const outbox = within(screen.getByRole('region', { name: 'Gửi thông báo' }));
    expect((await outbox.findByText('Đã gửi')).closest('li')).toHaveTextContent('1.200');
    expect(outbox.getByText('Đang chờ').closest('li')).toHaveTextContent('2');
    expect(outbox.getByText('Gửi lỗi').closest('li')).toHaveTextContent('3');
  });
});
