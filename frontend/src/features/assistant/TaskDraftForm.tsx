import { useEffect, useState, type FormEvent } from 'react';
import {
  assistantTaskDraftInputSchema,
  type AssistantTaskDraftInput,
} from '@heart-iot/contracts/assistant';
import type { SubjectDevicesResponse } from '@heart-iot/contracts/measurements';

type AttachedDevice = SubjectDevicesResponse['items'][number];
import { Alert } from '../../components/Alert';
import { Button, ButtonLink } from '../../components/Button';
import { TextField } from '../../components/Field';
import { zodFieldErrorMap } from '../../lib/validation';

export const TASK_KIND_LABELS: Record<AssistantTaskDraftInput['kind'], string> = {
  maintenance: 'Bảo trì định kỳ',
  signal_check: 'Kiểm tra tín hiệu',
  battery_check: 'Kiểm tra pin',
  device_check: 'Kiểm tra thiết bị',
  other: 'Việc khác',
};

const TASK_KIND_OPTIONS: ReadonlyArray<{
  value: AssistantTaskDraftInput['kind'];
  label: string;
}> = [
  { value: 'maintenance', label: TASK_KIND_LABELS.maintenance },
  { value: 'signal_check', label: TASK_KIND_LABELS.signal_check },
  { value: 'battery_check', label: TASK_KIND_LABELS.battery_check },
  { value: 'device_check', label: TASK_KIND_LABELS.device_check },
  { value: 'other', label: TASK_KIND_LABELS.other },
];

function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

interface TaskDraftFormProps {
  devices: AttachedDevice[];
  initial?: AssistantTaskDraftInput;
  pending: boolean;
  submitLabel: string;
  serverError?: string | null;
  onSubmit: (input: AssistantTaskDraftInput) => void;
  onCancel: () => void;
}

/** Form tạo/sửa nháp việc bảo trì thiết bị (FR-21). */
export function TaskDraftForm({
  devices,
  initial,
  pending,
  submitLabel,
  serverError,
  onSubmit,
  onCancel,
}: TaskDraftFormProps) {
  const [deviceId, setDeviceId] = useState(
    () => initial?.deviceId ?? devices[0]?.deviceId ?? '',
  );
  const [kind, setKind] = useState<AssistantTaskDraftInput['kind']>(
    () => initial?.kind ?? 'device_check',
  );
  const [title, setTitle] = useState(() => initial?.title ?? '');
  const [priority, setPriority] = useState(() => String(initial?.priority ?? 50));
  const [dueLocal, setDueLocal] = useState(() => toDatetimeLocal(initial?.dueAt));
  const [notes, setNotes] = useState(() => initial?.notes ?? '');
  const [errors, setErrors] = useState<{ fields: Record<string, string>; general: string[] }>({
    fields: {},
    general: [],
  });

  useEffect(() => {
    if (!deviceId && devices[0]?.deviceId) {
      setDeviceId(devices[0].deviceId);
    }
  }, [deviceId, devices]);

  if (devices.length === 0) {
    return (
      <div className="assistant-draft-form">
        <Alert tone="info" title="Hồ sơ chưa gắn thiết bị nào">
          Việc bảo trì cần gắn với một thiết bị đang hoạt động của hồ sơ. Hãy gắn thiết bị trước
          rồi quay lại tạo nháp.
          <div>
            <ButtonLink to="/app/devices" variant="secondary" size="sm">
              Mở trang Thiết bị
            </ButtonLink>
          </div>
        </Alert>
        <div className="assistant-draft-form__actions">
          <Button variant="subtle" size="sm" onClick={onCancel}>
            Đóng
          </Button>
        </div>
      </div>
    );
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;

    const dueAt =
      dueLocal.trim() === ''
        ? undefined
        : Number.isNaN(Date.parse(dueLocal))
          ? 'invalid'
          : new Date(dueLocal).toISOString();

    const trimmedNotes = notes.trim();
    const raw = {
      deviceId,
      kind,
      title: title.trim(),
      priority: Number(priority),
      ...(dueAt !== undefined ? { dueAt } : {}),
      ...(trimmedNotes !== '' ? { notes: trimmedNotes } : {}),
    };

    const parsed = assistantTaskDraftInputSchema.safeParse(raw);
    if (!parsed.success) {
      setErrors(
        zodFieldErrorMap(parsed.error, raw, {
          deviceId: () => 'Vui lòng chọn thiết bị đang gắn.',
          title: (issue, value) => {
            if (String(value ?? '').trim() === '') return 'Vui lòng nhập tiêu đề công việc.';
            if (issue.code === 'too_small') return 'Tiêu đề cần ít nhất 4 ký tự.';
            return 'Tiêu đề quá dài (tối đa 200 ký tự).';
          },
          priority: () => 'Mức ưu tiên cần là số nguyên từ 0 đến 100.',
          dueAt: () => 'Hạn xử lý không hợp lệ.',
          notes: () => 'Ghi chú tối đa 2000 ký tự.',
        }),
      );
      return;
    }

    setErrors({ fields: {}, general: [] });
    onSubmit(parsed.data);
  };

  return (
    <form
      className="assistant-draft-form"
      onSubmit={handleSubmit}
      noValidate
      aria-label="Biểu mẫu nháp việc bảo trì"
    >
      <div className="assistant-draft-form__grid">
        <div className="field">
          <label className="field__label" htmlFor="draft-task-device">
            Thiết bị
          </label>
          <select
            id="draft-task-device"
            className={`field__input${errors.fields.deviceId ? ' field__input--error' : ''}`}
            value={deviceId}
            onChange={(event) => setDeviceId(event.target.value)}
          >
            {devices.map((device) => (
              <option key={device.deviceId} value={device.deviceId}>
                {device.label} ({device.serial})
              </option>
            ))}
          </select>
          {errors.fields.deviceId ? (
            <p className="field__error" role="alert">
              {errors.fields.deviceId}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="draft-task-kind">
            Loại việc
          </label>
          <select
            id="draft-task-kind"
            className="field__input"
            value={kind}
            onChange={(event) => setKind(event.target.value as AssistantTaskDraftInput['kind'])}
          >
            {TASK_KIND_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <TextField
        id="draft-task-title"
        label="Tiêu đề công việc"
        required
        hint="4–200 ký tự. Ví dụ: Kiểm tra pin và dây sạc vòng tay."
        value={title}
        error={errors.fields.title}
        maxLength={200}
        onChange={(event) => setTitle(event.target.value)}
      />

      <div className="assistant-draft-form__grid">
        <TextField
          id="draft-task-priority"
          label="Mức ưu tiên (0–100)"
          type="number"
          min={0}
          max={100}
          value={priority}
          error={errors.fields.priority}
          onChange={(event) => setPriority(event.target.value)}
        />
        <TextField
          id="draft-task-due"
          label="Hạn xử lý (tuỳ chọn)"
          type="datetime-local"
          value={dueLocal}
          error={errors.fields.dueAt}
          onChange={(event) => setDueLocal(event.target.value)}
        />
      </div>

      <div className="field">
        <label className="field__label" htmlFor="draft-task-notes">
          Ghi chú (tuỳ chọn)
        </label>
        <textarea
          id="draft-task-notes"
          className="field__input"
          rows={2}
          maxLength={500}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
        {errors.fields.notes ? (
          <p className="field__error" role="alert">
            {errors.fields.notes}
          </p>
        ) : null}
      </div>

      {serverError ? (
        <Alert tone="error" title="Chưa tạo được nháp việc bảo trì">
          {serverError}
        </Alert>
      ) : null}

      <div className="assistant-draft-form__actions">
        <Button type="submit" disabled={pending}>
          {pending ? 'Đang tạo nháp…' : submitLabel}
        </Button>
        <Button variant="subtle" onClick={onCancel} disabled={pending}>
          Huỷ
        </Button>
      </div>
    </form>
  );
}
