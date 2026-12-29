import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ZodError, ZodIssue } from 'zod';
import {
  MAX_REMINDER_TIMES,
  automaticOverdueMinutes,
  createReminderSchema,
  type CreateReminderInput,
  type ReminderKind,
} from '@heart-iot/contracts/reminders';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { TextField } from '../../components/Field';
import { formatDayKey, todayInTimeZone } from '../../lib/format';
import {
  REMINDER_KIND_OPTIONS,
  REMINDER_NOTE_MAX_LENGTH,
  REMINDER_TITLE_MAX_LENGTH,
  WEEKDAY_OPTIONS,
} from './labels';
import { formatMinutes } from './timing';

/** Lựa chọn sẵn; giá trị khác (đặt qua API) vẫn được giữ khi sửa. */
const OVERDUE_CHOICES = [15, 30, 60, 120, 240];

export interface ReminderFormErrors {
  fields: Record<string, string>;
  general: string[];
}

export const EMPTY_REMINDER_FORM_ERRORS: ReminderFormErrors = { fields: {}, general: [] };

interface ReminderFormProps {
  mode: 'create' | 'edit';
  subjectTimezone: string;
  initial?: CreateReminderInput & { id?: string };
  submitLabel?: string;
  pending: boolean;
  /** Lỗi 422 từ API — gắn theo trường khi đường dẫn khớp. */
  serverErrors?: ReminderFormErrors | null;
  onSubmit: (input: CreateReminderInput) => void;
  onCancel: () => void;
  onEdit?: () => void;
  /** Mẫu chọn nhanh: điền sẵn, người dùng vẫn xem lại rồi mới lưu. */
  preset?: ReminderPreset;
}

export type ReminderPreset = Pick<CreateReminderInput, 'kind' | 'title' | 'times'>;

interface FormValues {
  kind: ReminderKind;
  title: string;
  note: string;
  times: string[];
  weekdays: number[];
  startsOn: string;
  endsOn: string;
  active: boolean;
  /** Null = tự động theo số lần trong ngày. */
  overdueAfterMinutes: number | null;
}

function initialValues(
  initial: (CreateReminderInput & { id?: string }) | undefined,
  timezone: string,
  preset?: ReminderPreset,
): FormValues {
  if (initial) {
    return {
      kind: initial.kind,
      title: initial.title,
      note: initial.note ?? '',
      times: initial.times.length > 0 ? [...initial.times] : ['08:00'],
      weekdays: [...initial.weekdays],
      startsOn: initial.startsOn,
      endsOn: initial.endsOn ?? '',
      active: initial.active,
      overdueAfterMinutes: initial.overdueAfterMinutes ?? null,
    };
  }
  return {
    kind: preset?.kind ?? 'medication',
    title: preset?.title ?? '',
    note: '',
    times: preset ? [...preset.times] : ['08:00'],
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    startsOn: todayInTimeZone(timezone),
    endsOn: '',
    active: true,
    overdueAfterMinutes: null,
  };
}

/** Thông điệp tiếng Việt theo trường; giới hạn đọc từ issue, không hard-code luật. */
function messageForReminderField(
  field: string,
  issue: ZodIssue,
  values: Record<string, unknown>,
): string {
  switch (field) {
    case 'title': {
      if (String(values.title ?? '').trim() === '') return 'Vui lòng nhập tiêu đề lịch nhắc.';
      if (issue.code === 'too_small') return 'Tiêu đề cần ít nhất 2 ký tự.';
      if (issue.code === 'too_big')
        return `Tiêu đề quá dài (tối đa ${String(issue.maximum)} ký tự).`;
      return 'Tiêu đề chưa hợp lệ.';
    }
    case 'note':
      if (issue.code === 'too_big')
        return `Ghi chú quá dài (tối đa ${String(issue.maximum)} ký tự).`;
      return 'Ghi chú chưa hợp lệ.';
    case 'times': {
      if (Array.isArray(values.times) && values.times.length === 0) {
        return 'Cần ít nhất một giờ nhắc.';
      }
      if (Array.isArray(values.times) && values.times.length > MAX_REMINDER_TIMES) {
        return `Tối đa ${MAX_REMINDER_TIMES} giờ nhắc cho một lịch.`;
      }
      if (issue.code === 'too_small') return 'Cần ít nhất một giờ nhắc.';
      if (issue.code === 'too_big') return `Tối đa ${MAX_REMINDER_TIMES} giờ nhắc cho một lịch.`;
      return 'Giờ nhắc phải có dạng HH:MM và tăng dần, không trùng nhau.';
    }
    case 'weekdays': {
      if (Array.isArray(values.weekdays) && values.weekdays.length === 0) {
        return 'Cần chọn ít nhất một ngày trong tuần.';
      }
      if (issue.code === 'too_big') return 'Tối đa 7 ngày trong tuần.';
      return 'Ngày trong tuần chưa hợp lệ.';
    }
    case 'startsOn':
      return 'Ngày bắt đầu phải có dạng YYYY-MM-DD.';
    case 'endsOn':
      return issue.message || 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.';
    case 'kind':
      return 'Loại lịch nhắc chưa hợp lệ.';
    default:
      return issue.message;
  }
}

function mapZodErrors(error: ZodError, values: Record<string, unknown>): ReminderFormErrors {
  const fields: Record<string, string> = {};
  const general: string[] = [];
  for (const issue of error.issues) {
    const path = issue.path.map(String).join('.');
    // `times.0`, `times.1`... cùng thuộc vùng giờ nhắc; tương tự weekdays.
    const field = path.startsWith('times') ? 'times' : path.startsWith('weekdays') ? 'weekdays' : path;
    const message = messageForReminderField(field, issue, values);
    if (field) fields[field] ??= message;
    else general.push(message);
  }
  return { fields, general };
}

const two = (value: number) => String(value).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, hour) => two(hour));
const MINUTES = Array.from({ length: 12 }, (_, index) => two(index * 5));

/**
 * Giờ 24 tiếng bằng hai danh sách chọn. Ô giờ của trình duyệt đổi sang AM/PM theo ngôn ngữ
 * của máy nên người dùng Việt dễ đặt nhầm sáng với tối.
 */
function ClockSelect({ id, name, value, invalid, onChange }: {
  id: string;
  name: string;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  const [hour = '08', minute = '00'] = value.split(':');
  // Phút lẻ đặt bằng trợ lý hoặc API vẫn được giữ khi sửa.
  const minutes = MINUTES.includes(minute) ? MINUTES : [...MINUTES, minute].sort();
  const className = `field__input${invalid ? ' field__input--error' : ''}`;
  return (
    <span className="care-form__clock" role="group" aria-label={name}>
      <select id={id} aria-label={`${name}, giờ`} className={className} value={hour} onChange={(event) => onChange(`${event.target.value}:${minute}`)}>
        {HOURS.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
      <span aria-hidden="true">:</span>
      <select aria-label={`${name}, phút`} className={className} value={minute} onChange={(event) => onChange(`${hour}:${event.target.value}`)}>
        {minutes.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </span>
  );
}

/**
 * Form tạo/sửa lịch nhắc tại chỗ.
 * - Chỉ chủ hồ sơ thấy form (quyết định ở trang).
 * - Validate đúng `createReminderSchema` của hợp đồng, tự sắp giờ/thứ tăng dần
 *   trước khi gửi (API không tự sắp xếp lại).
 * - Không có trường liều lượng/chẩn đoán; nội dung do người dùng tự đặt.
 */
export function ReminderForm({
  mode,
  subjectTimezone,
  initial,
  pending,
  serverErrors,
  onSubmit,
  onCancel,
  onEdit,
  submitLabel,
  preset,
}: ReminderFormProps) {
  const [values, setValues] = useState<FormValues>(() =>
    initialValues(initial, subjectTimezone, preset),
  );
  const [errors, setErrors] = useState<ReminderFormErrors>(EMPTY_REMINDER_FORM_ERRORS);
  const titleRef = useRef<HTMLInputElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const fieldError = (field: string) => errors.fields[field] ?? serverErrors?.fields[field];

  const update = (patch: Partial<FormValues>): void => {
    setValues((previous) => ({ ...previous, ...patch }));
    setErrors((previous) => {
      if (Object.keys(previous.fields).length === 0 && previous.general.length === 0) {
        return previous;
      }
      return EMPTY_REMINDER_FORM_ERRORS;
    });
    onEdit?.();
  };

  const setTime = (index: number, value: string): void => {
    update({ times: values.times.map((time, i) => (i === index ? value : time)) });
  };

  const addTime = (): void => {
    if (values.times.length >= MAX_REMINDER_TIMES) return;
    const next = ['08:00', '12:00', '20:00', '16:00', '10:00', '14:00', '18:00', '22:00'].find((time) => !values.times.includes(time));
    update({ times: [...values.times, next ?? '06:00'] });
  };

  const removeTime = (index: number): void => {
    if (values.times.length <= 1) return;
    update({ times: values.times.filter((_time, i) => i !== index) });
  };

  const toggleWeekday = (weekday: number): void => {
    update({
      weekdays: values.weekdays.includes(weekday)
        ? values.weekdays.filter((value) => value !== weekday)
        : [...values.weekdays, weekday].sort((a, b) => a - b),
    });
  };

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    if (pending) return;

    const input = {
      kind: values.kind,
      title: values.title.trim(),
      note: values.note.trim() === '' ? null : values.note.trim(),
      times: values.times
        .map((time) => time.trim())
        .filter(Boolean)
        .sort(),
      weekdays: [...values.weekdays].sort((a, b) => a - b),
      startsOn: values.startsOn,
      endsOn: values.endsOn.trim() === '' ? null : values.endsOn,
      active: values.active,
      overdueAfterMinutes: values.overdueAfterMinutes,
    };

    const parsed = createReminderSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(mapZodErrors(parsed.error, input as unknown as Record<string, unknown>));
      return;
    }
    setErrors(EMPTY_REMINDER_FORM_ERRORS);
    onSubmit(parsed.data);
  };

  const overdueChoices = [...new Set([...OVERDUE_CHOICES, values.overdueAfterMinutes ?? 15])].sort(
    (a, b) => a - b,
  );
  const automatic = automaticOverdueMinutes([...new Set(values.times.filter(Boolean))]);

  const prefix = mode === 'create' ? 'reminder-create' : `reminder-edit-${initial?.id ?? ''}`;

  return (
    <form className="care-form" onSubmit={handleSubmit} noValidate aria-label={
      mode === 'create' ? 'Tạo lịch nhắc' : 'Sửa lịch nhắc'
    }>
      <div className="field care-form__what">
        <TextField
          id={`${prefix}-title`}
          ref={titleRef}
          label="Nhắc việc gì?"
          required
          placeholder="Uống thuốc huyết áp"
          value={values.title}
          error={fieldError('title')}
          maxLength={REMINDER_TITLE_MAX_LENGTH}
          onChange={(event) => update({ title: event.target.value })}
        />
        <div className="care-form__kinds" role="radiogroup" aria-label="Loại">
          {REMINDER_KIND_OPTIONS.map((option) => (
            <label key={option.value} className="care-form__weekday">
              <input
                type="radio"
                name={`${prefix}-kind`}
                checked={values.kind === option.value}
                onChange={() => update({ kind: option.value })}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
        {fieldError('kind') ? (
          <p className="field__error" role="alert">
            {fieldError('kind')}
          </p>
        ) : null}
      </div>

      <fieldset className="care-form__group care-form__when">
        <legend className="field__label">Lúc mấy giờ?</legend>
        <ul className="care-form__times">
          {values.times.map((time, index) => (
            <li key={index} className="care-form__time-row">
              <ClockSelect
                id={`${prefix}-time-${index}`}
                name={`Giờ nhắc ${index + 1}`}
                value={time}
                invalid={Boolean(fieldError('times'))}
                onChange={(value) => setTime(index, value)}
              />
              {values.times.length > 1 ? (
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => removeTime(index)}
                  aria-label={`Xóa giờ nhắc ${index + 1}`}
                >
                  Xóa
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {values.times.length < MAX_REMINDER_TIMES ? (
          <Button variant="secondary" size="sm" onClick={addTime}>
            + Thêm giờ
          </Button>
        ) : null}
        {fieldError('times') ? (
          <p className="field__error" role="alert">
            {fieldError('times')}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="care-form__group care-form__days">
        <legend className="field__label">Những ngày nào?</legend>
        <div className="care-form__weekdays">
          {WEEKDAY_OPTIONS.map((option) => (
            <label key={option.value} className="care-form__weekday">
              <input
                type="checkbox"
                checked={values.weekdays.includes(option.value)}
                onChange={() => toggleWeekday(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
        {fieldError('weekdays') ? (
          <p className="field__error" role="alert">
            {fieldError('weekdays')}
          </p>
        ) : null}
      </fieldset>

      <details
        className="care-form__more"
        open={moreOpen || Boolean(fieldError('note') || fieldError('startsOn') || fieldError('endsOn'))}
        onToggle={(event) => setMoreOpen(event.currentTarget.open)}
      >
        <summary>Thêm tùy chọn</summary>
        <div className="care-form__more-body">
          <div className="care-form__grid">
            <TextField
              id={`${prefix}-starts-on`}
              label="Từ ngày"
              required
              type="date"
              value={values.startsOn}
              error={fieldError('startsOn')}
              hint={formatDayKey(values.startsOn)}
              onChange={(event) => update({ startsOn: event.target.value })}
            />
            <TextField
              id={`${prefix}-ends-on`}
              label="Đến ngày"
              type="date"
              value={values.endsOn}
              error={fieldError('endsOn')}
              hint={values.endsOn ? formatDayKey(values.endsOn) : 'Trống là nhắc mãi'}
              onChange={(event) => update({ endsOn: event.target.value })}
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor={`${prefix}-overdue`}>
              Báo quá giờ
            </label>
            <select
              id={`${prefix}-overdue`}
              className="field__input"
              value={values.overdueAfterMinutes ?? ''}
              onChange={(event) =>
                update({
                  overdueAfterMinutes: event.target.value === '' ? null : Number(event.target.value),
                })
              }
            >
              <option value="">Tự động (sau {formatMinutes(automatic)})</option>
              {overdueChoices.map((minutes) => (
                <option key={minutes} value={minutes}>
                  Sau {formatMinutes(minutes)}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field__label" htmlFor={`${prefix}-note`}>
              Ghi chú
            </label>
            <textarea
              id={`${prefix}-note`}
              className={`field__input${fieldError('note') ? ' field__input--error' : ''}`}
              aria-invalid={fieldError('note') ? true : undefined}
              rows={2}
              value={values.note}
              maxLength={REMINDER_NOTE_MAX_LENGTH}
              onChange={(event) => update({ note: event.target.value })}
            />
            {fieldError('note') ? (
              <p className="field__error" role="alert">
                {fieldError('note')}
              </p>
            ) : null}
          </div>

          {mode === 'edit' ? (
            <label className="care-form__check">
              <input
                type="checkbox"
                checked={values.active}
                onChange={(event) => update({ active: event.target.checked })}
              />
              <span>Đang bật lịch nhắc này</span>
            </label>
          ) : null}
        </div>
      </details>

      {errors.general.length > 0 || serverErrors?.general.length ? (
        <Alert tone="error" title="Chưa lưu được lịch nhắc">
          <ul className="care-form__general">
            {(errors.general.length > 0 ? errors.general : serverErrors?.general ?? []).map(
              (message) => (
                <li key={message}>{message}</li>
              ),
            )}
          </ul>
        </Alert>
      ) : null}

      <div className="care-form__actions">
        <Button type="submit" disabled={pending}>
          {pending ? 'Đang lưu…' : submitLabel ?? (mode === 'create' ? 'Lưu lịch nhắc' : 'Lưu thay đổi')}
        </Button>
        <Button variant="subtle" onClick={onCancel} disabled={pending}>
          Hủy
        </Button>
      </div>
    </form>
  );
}
