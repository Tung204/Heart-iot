import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateTaskInput } from '@heart-iot/contracts/tasks';
import type { DeviceStatus } from '@heart-iot/contracts/telemetry';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { getApiErrorMessage, isApiError } from '../../lib/api';
import { createMaintenanceTask, tasksQueryKeys } from './api';

type Kind = CreateTaskInput['kind'];

const PROBLEMS: ReadonlyArray<{ kind: Kind; label: string; tip: string }> = [
  { kind: 'signal_check', label: 'Không gửi số đo', tip: 'Thử trước: sạc vòng đeo, để gần Wi-Fi rồi chờ vài phút.' },
  { kind: 'battery_check', label: 'Mau hết pin', tip: 'Thử trước: lau sạch chân sạc và sạc đầy một lần.' },
  { kind: 'device_check', label: 'Hỏng, không lên', tip: 'Thử trước: cắm sạc 15 phút rồi bật lại.' },
  { kind: 'other', label: 'Việc khác', tip: '' },
];

/** Đoán sẵn việc hỏng từ trạng thái vòng đeo để người dùng khỏi phải chọn. */
export function likelyProblem(device: DeviceStatus | undefined): Kind | null {
  if (!device) return null;
  if (device.batteryPercent !== null && device.batteryPercent <= 20) return 'battery_check';
  if (device.freshness === 'offline' || device.freshness === 'stale') return 'signal_check';
  return null;
}

function sendErrorMessage(error: unknown): string {
  if (isApiError(error)) {
    if (error.status === 403) return 'Chỉ người quản lý mới báo hỏng được.';
    if (error.status === 404) return 'Không tìm thấy vòng đeo. Hãy tải lại trang.';
  }
  return getApiErrorMessage(error, 'Chưa gửi được. Vui lòng thử lại.');
}

/** Báo hỏng: chọn việc, ghi thêm nếu cần. Vòng đeo chỉ phải chọn khi có nhiều cái. */
export function ReportProblem({
  subjectId,
  devices,
  onSent,
  onCancel,
}: {
  subjectId: string;
  devices: DeviceStatus[];
  onSent: (title: string) => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [deviceId, setDeviceId] = useState(devices[0]?.deviceId ?? '');
  const device = devices.find((item) => item.deviceId === deviceId);
  /** null: chưa chọn tay, dùng việc đoán theo vòng đeo đang chọn. */
  const [picked, setPicked] = useState<Kind | null>(null);
  const kind = picked ?? likelyProblem(device);
  const [notes, setNotes] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [error, setError] = useState<{ field: 'kind' | 'notes'; text: string } | null>(null);
  const problem = PROBLEMS.find((item) => item.kind === kind);

  const send = useMutation({
    mutationFn: createMaintenanceTask,
    onSuccess: (task) => {
      void queryClient.invalidateQueries({ queryKey: tasksQueryKeys.all });
      onSent(task.title);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (send.isPending) return;
    const text = notes.trim();
    if (!problem) {
      setError({ field: 'kind', text: 'Chọn vòng đeo bị gì.' });
      return;
    }
    if (problem.kind === 'other' && text.length < 4) {
      setError({ field: 'notes', text: 'Ghi rõ vòng đeo bị gì (ít nhất 4 ký tự).' });
      return;
    }
    setError(null);
    // “Việc khác” không có tên sẵn: lấy câu người dùng gõ làm tên, phần dài vẫn nằm trong ghi chú.
    const title = problem.kind === 'other' ? text.slice(0, 80) : problem.label;
    send.mutate({
      subjectId,
      deviceId,
      kind: problem.kind,
      title,
      priority: urgent ? 90 : 50,
      ...(text && text !== title ? { notes: text } : {}),
    });
  };

  return (
    <form
      className="panel report-problem"
      aria-label="Báo hỏng"
      onSubmit={submit}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== 'Escape' || send.isPending) return;
        event.stopPropagation();
        onCancel();
      }}
      noValidate
    >
      {devices.length > 1 ? (
        <div className="field">
          <label className="field__label" htmlFor="report-device">
            Vòng đeo nào?
          </label>
          <select
            id="report-device"
            className="field__input"
            value={deviceId}
            onChange={(event) => setDeviceId(event.target.value)}
          >
            {devices.map((item) => (
              <option key={item.deviceId} value={item.deviceId}>
                {item.label || item.serial}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <fieldset className="report-problem__kinds">
        <legend className="field__label">Vòng đeo bị gì?</legend>
        {PROBLEMS.map((item, index) => (
          <label key={item.kind} className="report-problem__kind">
            <input
              type="radio"
              name="report-kind"
              autoFocus={kind ? item.kind === kind : index === 0}
              checked={item.kind === kind}
              onChange={() => {
                setPicked(item.kind);
                setError(null);
              }}
            />
            {item.label}
          </label>
        ))}
      </fieldset>
      {error?.field === 'kind' ? (
        <p className="field__error" role="alert">
          {error.text}
        </p>
      ) : null}
      {problem?.tip ? <p className="report-problem__tip">{problem.tip}</p> : null}
      <div className="field">
        <label className="field__label" htmlFor="report-notes">
          {kind === 'other' ? 'Ghi rõ' : 'Ghi thêm (không bắt buộc)'}
        </label>
        <textarea
          id="report-notes"
          className={`field__input${error?.field === 'notes' ? ' field__input--error' : ''}`}
          rows={2}
          maxLength={2000}
          value={notes}
          aria-invalid={error?.field === 'notes' ? true : undefined}
          aria-describedby={error?.field === 'notes' ? 'report-notes-error' : undefined}
          onChange={(event) => setNotes(event.target.value)}
        />
        {error?.field === 'notes' ? (
          <p className="field__error" id="report-notes-error" role="alert">
            {error.text}
          </p>
        ) : null}
      </div>
      <label className="report-problem__urgent">
        <input type="checkbox" checked={urgent} onChange={(event) => setUrgent(event.target.checked)} />
        Cần sửa gấp
      </label>
      {send.isError ? (
        <Alert tone="error" title="Chưa gửi được">
          {sendErrorMessage(send.error)}
        </Alert>
      ) : null}
      <div className="people-form__actions">
        <Button type="submit" disabled={send.isPending}>
          {send.isPending ? 'Đang gửi…' : 'Gửi'}
        </Button>
        <Button variant="subtle" disabled={send.isPending} onClick={onCancel}>
          Hủy
        </Button>
      </div>
    </form>
  );
}
