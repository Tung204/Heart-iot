import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { SubjectSummary } from '@heart-iot/contracts/subjects';
import { formatRelativeTime } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import { toTelHref } from '../contacts/phone';
import { useEmergencyContacts } from '../contacts/useEmergencyContacts';
import { fetchSubjectDevices } from '../devices/api';
import { describePermissions } from '../share/permissions';
import { fetchCareLinks } from '../share/api';
import { CONNECTION } from './PersonLinks';

/**
 * Chỉ theo dõi một người thì trang Gia đình hiện thẳng nội dung thay cho ba ô dẫn đường:
 * vòng đeo, ai đang xem cùng, và số để gọi. Chưa tải được thì vẫn còn lối mở từng phần.
 */
export function PersonOverview({ subject }: { subject: SubjectSummary }) {
  const owner = subject.role === 'owner';
  const canSeeContacts = owner || subject.permissions.canReceiveAlerts;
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
  const contacts = useEmergencyContacts(subject.id, { enabled: canSeeContacts });
  const people = careLinks.data?.items.filter((link) => link.status === 'active') ?? [];
  const share = `/app/subjects/${subject.id}/share`;

  return (
    <div className="person-overview">
      <section className="panel" aria-labelledby="person-device">
        <h3 id="person-device" className="panel__title person-overview__title person-overview__title--watch">
          Vòng đeo
        </h3>
        {devices.data?.items.length ? (
          <ul className="person-overview__list">
            {devices.data.items.map((device) => (
              <li key={device.deviceId}>
                <strong>{device.label || device.serial}</strong>
                <span>
                  {CONNECTION[device.freshness]}
                  {device.lastSeenAt ? ` · ${formatRelativeTime(device.lastSeenAt)}` : ''}
                </span>
                {device.batteryPercent === null ? null : <span>Pin {device.batteryPercent}%</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="panel__note">{devices.data ? 'Chưa có vòng đeo' : 'Xem pin và kết nối'}</p>
        )}
        <Link className="button button--secondary button--sm" to="/app/devices">
          {owner && devices.data?.items.length === 0 ? 'Kết nối vòng đeo' : 'Mở vòng đeo'}
        </Link>
      </section>

      <section className="panel" aria-labelledby="person-people">
        <h3 id="person-people" className="panel__title person-overview__title person-overview__title--user">
          {owner ? 'Người xem cùng' : 'Quyền của tôi'}
        </h3>
        {people.length ? (
          <ul className="person-overview__list">
            {people.map((link) => (
              <li key={link.id}>
                <strong>{link.caregiver.displayName}</strong>
                <span>{describePermissions(link.permissions)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="panel__note">
            {!owner ? describePermissions(subject.permissions) : careLinks.data ? 'Chưa mời ai' : 'Mời và sửa quyền'}
          </p>
        )}
        <Link className="button button--secondary button--sm" to={share}>
          {owner ? (people.length ? 'Mời và sửa quyền' : 'Mời người nhà') : 'Xem và xin thêm quyền'}
        </Link>
      </section>

      {canSeeContacts ? (
        <section className="panel" aria-labelledby="person-contacts">
          <h3 id="person-contacts" className="panel__title person-overview__title person-overview__title--phone">
            Liên hệ khẩn cấp
          </h3>
          {contacts.data?.items.length ? (
            <ul className="person-overview__list">
              {contacts.data.items.map((contact) => (
                <li key={contact.id}>
                  <strong>{contact.name}</strong>
                  <a href={toTelHref(contact.phone)} aria-label={`Gọi ${contact.name}`}>
                    {contact.phone}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="panel__note">Chưa có số nào để gọi</p>
          )}
          {owner ? (
            <Link className="button button--secondary button--sm" to={share}>
              {contacts.data?.items.length ? 'Sửa liên hệ' : 'Thêm liên hệ'}
            </Link>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
