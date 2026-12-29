import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { SubjectSummary } from '@heart-iot/contracts/subjects';
import type { DeviceStatus } from '@heart-iot/contracts/telemetry';
import { formatRelativeTime } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import { fetchSubjectDevices } from '../devices/api';
import { fetchCareLinks } from '../share/api';
import { setActiveSubjectId } from './selection';

export const CONNECTION: Record<DeviceStatus['freshness'], string> = {
  live: 'Đang kết nối',
  stale: 'Chưa có số đo mới',
  offline: 'Mất kết nối',
  never: 'Chưa từng kết nối',
};

function heartText(devices: DeviceStatus[]): string {
  const latest = devices
    .filter((device) => device.lastHeartRateBpm !== null && device.lastHeartRateQuality === 'valid')
    .sort((a, b) => (b.lastMeasuredAt ?? '').localeCompare(a.lastMeasuredAt ?? ''))[0];
  if (!latest) return 'Chưa có số đo';
  const when = latest.lastMeasuredAt ? formatRelativeTime(latest.lastMeasuredAt) : null;
  return `${latest.lastHeartRateBpm} nhịp/phút${when ? ` · ${when}` : ''}`;
}

function deviceText(devices: DeviceStatus[]): string {
  const device = devices[0];
  if (!device) return 'Chưa có vòng đeo';
  if (devices.length > 1) return `${devices.length} vòng đeo`;
  const battery = device.batteryPercent !== null ? ` · Pin ${device.batteryPercent}%` : '';
  return CONNECTION[device.freshness] + battery;
}

/**
 * Ba lối vào của một người, mỗi ô nói luôn tình hình hiện tại.
 * Chưa tải được thì ghi ô đó dùng để làm gì, không để trống và không báo lỗi riêng.
 */
export function PersonLinks({ subject }: { subject: SubjectSummary }) {
  const owner = subject.role === 'owner';
  const devices = useQuery({
    queryKey: queryKeys.subjectDevices(subject.id),
    queryFn: ({ signal }) => fetchSubjectDevices(subject.id, signal),
    staleTime: 15_000,
  });
  const careLinks = useQuery({
    queryKey: queryKeys.subjectCareLinks(subject.id),
    queryFn: ({ signal }) => fetchCareLinks(subject.id, signal),
    enabled: owner,
    staleTime: 15_000,
  });

  const items = devices.data?.items;
  const people = careLinks.data?.items.filter((link) => link.status === 'active');
  const links = [
    {
      to: '/app/overview',
      label: 'Sức khỏe',
      icon: 'heart',
      hint:
        subject.permissions.canViewMeasurements === false
          ? 'Bạn chưa được xem'
          : items
            ? heartText(items)
            : 'Nhịp tim, bước chân',
    },
    {
      to: `/app/subjects/${subject.id}/share`,
      label: owner ? 'Người xem cùng' : 'Quyền của tôi',
      icon: 'user',
      hint: !owner
        ? 'Xem và xin thêm'
        : !people
          ? 'Mời, sửa quyền, số khẩn cấp'
          : people.length === 0
            ? 'Chưa mời ai'
            : people.length === 1
              ? people[0]!.caregiver.displayName
              : `${people.length} người`,
    },
    {
      to: '/app/devices',
      label: 'Vòng đeo',
      icon: 'watch',
      hint: items ? deviceText(items) : 'Pin, kết nối',
    },
  ];

  return (
    <ul className="person__links">
      {links.map((link) => (
        <li key={link.label}>
          <Link
            className={`person__link person__link--${link.icon}`}
            to={link.to}
            onClick={() => setActiveSubjectId(subject.id)}
          >
            <strong>{link.label}</strong>{' '}
            <span>{link.hint}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
