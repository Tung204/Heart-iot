import type {
  PublicationStatus,
  ViewScope,
  ViewStatus,
  WidgetType,
} from '@heart-iot/contracts/studio';

/** Nhãn tiếng Việt cho enum hợp đồng — chữ là tín hiệu, màu chỉ hỗ trợ. */
export const SCOPE_LABELS: Record<ViewScope, string> = {
  user: 'Chỉ mình tôi',
  subject: 'Người xem cùng',
  global: 'Mọi người',
};

export const VIEW_STATUS_LABELS: Record<ViewStatus, string> = {
  draft: 'Bản nháp',
  published: 'Đã công bố',
  archived: 'Lưu trữ',
};

export const VIEW_STATUS_TONES: Record<ViewStatus, 'sand' | 'teal' | 'neutral'> = {
  draft: 'sand',
  published: 'teal',
  archived: 'neutral',
};

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  active: 'Đang dùng',
  superseded: 'Bản cũ',
  rolled_back: 'Bản cũ',
};

export const PUBLICATION_STATUS_TONES: Record<PublicationStatus, 'teal' | 'neutral' | 'sand'> = {
  active: 'teal',
  superseded: 'neutral',
  rolled_back: 'sand',
};

export const WIDGET_TYPE_LABELS: Record<WidgetType, string> = {
  metric: 'Số lớn',
  chart: 'Biểu đồ',
  alerts: 'Cảnh báo',
  summary: 'Tóm tắt',
  tasks: 'Việc sửa chữa',
};

export const FRESHNESS_LABELS = {
  live: 'Vừa đo',
  stale: 'Chưa cập nhật gần đây',
  offline: 'Mất kết nối',
  never: 'Chưa từng kết nối',
} as const;

export const QUALITY_LABELS = {
  valid: 'Tín hiệu tốt',
  poor_signal: 'Tín hiệu kém',
  not_worn: 'Không đeo vòng',
  sensor_error: 'Lỗi cảm biến',
} as const;

export const TASK_STATUS_LABELS = {
  open: 'Chưa làm',
  in_progress: 'Đang làm',
  done: 'Xong',
  cancelled: 'Đã hủy',
} as const;

/**
 * Nhãn nguồn dữ liệu theo `summary.source` của hợp đồng studio.
 * `synthetic` = telemetry tổng hợp, khác "dữ liệu mẫu" (bản xem trước không gắn hồ sơ nào).
 */
export function dataSourceLabel(source: string | null | undefined): string | null {
  switch (source) {
    case 'synthetic':
      return 'Dữ liệu mô phỏng';
    case 'sample':
      return 'Dữ liệu mẫu';
    case 'device':
      return 'Số đo từ vòng đeo';
    default:
      return null;
  }
}
