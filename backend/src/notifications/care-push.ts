import type { NotificationKind } from '@heart-iot/contracts/notifications';

type PushText = { title: string; body: string };

/**
 * Mọi câu của nhóm chăm sóc được phép hiện trên màn hình khóa. Không nêu số đo hay tên việc:
 * tên việc do người dùng nhập có thể là tên thuốc, và thông báo đi qua dịch vụ bên thứ ba.
 */
export const CARE_PUSH = {
  due: { title: 'Đến giờ một việc cần làm', body: 'Mở ứng dụng để xem và đánh dấu.' },
  overdue: { title: 'Có việc chưa được đánh dấu', body: 'Mở ứng dụng để xem lịch nhắc hôm nay.' },
  inactivity: { title: 'Nhắc vận động', body: 'Mở ứng dụng để xem hôm nay đã đi lại bao nhiêu.' },
  digest: { title: 'Bản tin chăm sóc', body: 'Có bản tin chăm sóc mới. Mở ứng dụng để xem.' },
  other: { title: 'Nhắc chăm sóc', body: 'Mở ứng dụng để xem.' },
} as const satisfies Record<string, PushText>;

/** Worker không tin nội dung trong hàng đợi: chỉ gửi câu có trong danh sách trên. */
export function carePushText(kind: NotificationKind, title: string | null): PushText {
  if (kind === 'care_digest') return CARE_PUSH.digest;
  return Object.values(CARE_PUSH).find((text) => text.title === title) ?? CARE_PUSH.other;
}
