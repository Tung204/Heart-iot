import { Card } from '../../components/Card';
import { ButtonLink } from '../../components/Button';
import { toTelHref } from './phone';
import { primaryContactOf, useEmergencyContacts } from './useEmergencyContacts';
import './contacts.css';

interface EmergencyContactCardProps {
  subjectId: string;
  /** Chủ hồ sơ thấy gợi ý thêm liên hệ khi danh sách trống. */
  isOwner: boolean;
  /** Gọi API hay không — trang cảnh báo tắt khi người xem thiếu quyền nhận cảnh báo. */
  enabled?: boolean;
  /** Trang đã nói rõ ứng dụng không tự gọi cấp cứu thì không lặp lại. */
  hint?: boolean;
  /** Trang đã đặt nút Gọi liên hệ chính ở chỗ dễ thấy hơn: chỉ còn tên và số. */
  callElsewhere?: boolean;
}

/**
 * Card "Liên hệ khẩn cấp" trên chi tiết cảnh báo:
 * - Chỉ hiển thị khi tải được danh sách; lỗi tải không chặn nội dung cảnh báo.
 * - Liên hệ chính + nút gọi `tel:`; các liên hệ khác thu gọn trong `<details>`.
 * - Không có nút sửa/xóa: người thân chỉ đọc.
 */
export function EmergencyContactCard({
  subjectId,
  isOwner,
  enabled = true,
  hint = true,
  callElsewhere = false,
}: EmergencyContactCardProps) {
  const contacts = useEmergencyContacts(subjectId, { enabled });

  // Lỗi/đang tải: im lặng để không làm nhiễu phần cảnh báo đang hiển thị.
  if (!enabled || contacts.isPending || contacts.isError) return null;

  const items = contacts.data.items;
  if (items.length === 0) {
    return (
      <Card title="Liên hệ khẩn cấp">
        {isOwner ? (
          <>
            <p className="field__hint">
              Chưa có số nào để gọi khi có cảnh báo.
            </p>
            <ButtonLink
              to={`/app/subjects/${subjectId}/share`}
              variant="secondary"
              size="sm"
            >
              Thêm liên hệ khẩn cấp
            </ButtonLink>
          </>
        ) : (
          <p className="field__hint">Chưa có số nào.</p>
        )}
      </Card>
    );
  }

  const primary = primaryContactOf(items);
  if (!primary) return null;
  const others = items.filter((item) => item.id !== primary.id);

  return (
    <Card title="Liên hệ khẩn cấp">
      <div className="contact-primary">
        <div className="contact-primary__main">
          <p className="contact-primary__name">{primary.name}</p>
          <p className="people-meta">
            {primary.relationship} · {primary.phone}
          </p>
        </div>
        {callElsewhere ? null : (
          <a
            className="button button--primary button--md"
            href={toTelHref(primary.phone)}
            aria-label={`Gọi ${primary.name}`}
          >
            Gọi
          </a>
        )}
      </div>

      {others.length > 0 ? (
        <details className="contact-more">
          <summary className="contact-more__summary">Liên hệ khác ({others.length})</summary>
          <ul className="people-list">
            {others.map((contact) => (
              <li key={contact.id} className="people-row">
                <div className="people-row__identity">
                  <p className="people-row__name">{contact.name}</p>
                  <p className="people-row__meta">
                    <span>{contact.relationship}</span>
                  </p>
                </div>
                <div className="people-row__actions">
                  <a
                    className="contact-phone"
                    href={toTelHref(contact.phone)}
                    aria-label={`Gọi ${contact.name}`}
                  >
                    {contact.phone}
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {hint ? <p className="field__hint">Ứng dụng không tự gọi cấp cứu.</p> : null}
    </Card>
  );
}
