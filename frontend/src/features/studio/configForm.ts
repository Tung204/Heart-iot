import { viewConfigSchema, type StudioWidget, type ViewConfig } from '@heart-iot/contracts/studio';
import type { ZodIssue } from 'zod';

/**
 * Form soạn bảng theo dõi (không kéo-thả, nút lên/xuống).
 * Tách phần thuần để UI và test dễ kiểm: lựa chọn của từng loại khung,
 * validate toàn config bằng viewConfigSchema, trả lỗi gắn đúng khung/trường.
 */

export interface WidgetFieldErrors {
  id?: string;
  type?: string;
  title?: string;
  span?: string;
}

export interface ConfigFormErrors {
  layout?: string;
  widgets: (WidgetFieldErrors | null)[];
  general: string[];
}

export function emptyConfigFormErrors(): ConfigFormErrors {
  return { widgets: [], general: [] };
}

export interface ConfigFormResult {
  config: ViewConfig | null;
  errors: ConfigFormErrors;
}

const DEFAULT_WIDGET: StudioWidget = {
  id: 'widget-1',
  type: 'metric',
  title: 'Nhịp tim',
  span: 1,
};

/** Config mặc định cho view mới — dùng cho form tạo view ở trang danh sách. */
export function defaultViewConfig(): ViewConfig {
  return { version: 1, layout: 'stack', widgets: [DEFAULT_WIDGET] };
}

/** Id gợi ý cho widget mới — không trùng id đã có. */
export function nextWidgetId(widgets: StudioWidget[]): string {
  const existing = new Set(widgets.map((widget) => widget.id));
  for (let i = widgets.length + 1; i < 1000; i += 1) {
    const candidate = `widget-${i}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `widget-${Date.now()}`;
}

/** Các lựa chọn có tác dụng trên giao diện của từng loại khung; giá trị `''` là để mặc định. */
export interface WidgetOptionField {
  key: string;
  label: string;
  choices: { value: string | number | boolean; label: string }[];
}

const LIMIT_FIELD: WidgetOptionField = {
  key: 'limit',
  label: 'Số dòng',
  choices: [3, 5, 10].map((value) => ({ value, label: `${value} dòng` })),
};

export const WIDGET_OPTION_FIELDS: Record<StudioWidget['type'], WidgetOptionField[]> = {
  metric: [
    {
      key: 'field',
      label: 'Số cần xem',
      choices: [
        { value: 'heartRateBpm', label: 'Nhịp tim' },
        { value: 'batteryPercent', label: 'Pin vòng đeo' },
      ],
    },
  ],
  chart: [
    {
      key: 'points',
      label: 'Số lần đo',
      choices: [10, 20, 30].map((value) => ({ value, label: `${value} lần gần nhất` })),
    },
  ],
  alerts: [
    LIMIT_FIELD,
    {
      key: 'includeResolved',
      label: 'Cảnh báo nào',
      choices: [
        { value: false, label: 'Chưa đóng' },
        { value: true, label: 'Tất cả' },
      ],
    },
  ],
  summary: [],
  tasks: [LIMIT_FIELD],
};

/** Đặt một lựa chọn, giữ nguyên các lựa chọn khác (kể cả thứ giao diện này không hiện). */
export function withOption(widget: StudioWidget, key: string, value: unknown): StudioWidget {
  return { ...widget, options: { ...widget.options, [key]: value } };
}

/** Mã nội bộ của bảng: bỏ dấu tên rồi thêm đuôi ngẫu nhiên để không trùng bảng khác. */
export function viewKeyFromName(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 30)
    .replace(/^-+|-+$/g, '');
  const tail = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  return slug ? `${slug}-${tail}` : `bang-${tail}`;
}

function issueMessage(issue: ZodIssue, value: unknown): string {
  const code = issue.code as string;
  const str = String(value ?? '');
  if (str.trim() === '' && (code === 'too_small' || code === 'invalid_type' || code === 'invalid_string')) {
    return 'Vui lòng nhập giá trị.';
  }
  if (code === 'too_small') return `Quá ngắn (tối thiểu ${(issue as { minimum?: unknown }).minimum}).`;
  if (code === 'too_big') return `Quá dài (tối đa ${(issue as { maximum?: unknown }).maximum}).`;
  if (code === 'invalid_string') return 'Chưa hợp lệ.';
  if (code === 'custom') return issue.message;
  if (code === 'invalid_value') return 'Giá trị không được hỗ trợ.';
  if (code === 'too_many_items') return 'Giá trị vượt quá số lượng cho phép.';
  return issue.message;
}

function setField(
  errors: ConfigFormErrors,
  index: number,
  field: keyof WidgetFieldErrors,
  message: string,
): void {
  while (errors.widgets.length <= index) errors.widgets.push(null);
  const entry = errors.widgets[index] ?? {};
  entry[field] ??= message;
  errors.widgets[index] = entry;
}

/**
 * Gộp config từ trạng thái form và kiểm hợp đồng.
 */
export function validateConfigForm(
  layout: 'stack' | 'grid',
  widgets: StudioWidget[],
): ConfigFormResult {
  const errors: ConfigFormErrors = emptyConfigFormErrors();

  const config: ViewConfig = { version: 1, layout, widgets };
  const result = viewConfigSchema.safeParse(config);
  if (!result.success) {
    for (const issue of result.error.issues) {
      const path = issue.path.map(String).join('.');
      const widgetMatch = /^widgets\.(\d+)(?:\.(.+))?$/.exec(path);
      if (widgetMatch) {
        const index = Number(widgetMatch[1]);
        const field = widgetMatch[2] as keyof WidgetFieldErrors | undefined;
        if (field === 'id' || field === 'type' || field === 'title' || field === 'span') {
          setField(errors, index, field, issueMessage(issue, widgets[index]?.[field]));
        } else {
          setField(errors, index, 'id', issue.message);
        }
      } else if (path === 'layout') {
        errors.layout ??= issueMessage(issue, layout);
      } else if (path === 'widgets') {
        errors.general.push(issue.message);
      } else {
        errors.general.push(issue.message);
      }
    }
  }

  const hasFieldErrors =
    Boolean(errors.layout) ||
    errors.widgets.some((entry) => entry !== null && Object.keys(entry).length > 0);
  if (hasFieldErrors) return { config: null, errors };
  return { config: result.success ? result.data : null, errors };
}
