import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  normalizeCarePermissions,
  type CarePermissions,
  type ResolvedCarePermissions,
} from '@heart-iot/contracts';
import { updateCareLinkSchema } from '@heart-iot/contracts/care';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { getApiErrorMessage } from '../../lib/api';
import { CarePermissionFields } from './CarePermissionFields';

interface EditPermissionsProps {
  id: string;
  title: string;
  permissions: CarePermissions;
  /** Điền sẵn khi duyệt yêu cầu; vẫn phải bấm lưu mới có hiệu lực. */
  proposed?: ResolvedCarePermissions;
  historyHint: string;
  /** Hiện khi vừa bỏ quyền nhận cảnh báo. */
  alertsOffWarning: string;
  /** Câu cuối form: thay đổi có tác dụng thế nào. */
  effect: string;
  onSave: (permissions: ResolvedCarePermissions) => Promise<unknown>;
  onClose: () => void;
}

/** Form sửa quyền tại chỗ, dùng cho người đang xem cùng và lời mời đang chờ. */
export function EditPermissions({
  id,
  title,
  permissions,
  proposed,
  historyHint,
  alertsOffWarning,
  effect,
  onSave,
  onClose,
}: EditPermissionsProps) {
  const initial = normalizeCarePermissions(permissions);
  const [value, setValue] = useState<ResolvedCarePermissions>(proposed ?? initial);
  const [historyDaysError, setHistoryDaysError] = useState<string>();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const changed = (Object.keys(value) as Array<keyof ResolvedCarePermissions>).some(
    (key) => value[key] !== initial[key],
  );

  useEffect(() => headingRef.current?.focus(), []);

  const save = useMutation({ mutationFn: () => onSave(value) });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!updateCareLinkSchema.safeParse({ permissions: value }).success) {
      setHistoryDaysError('Số ngày lịch sử phải là số nguyên từ 1 đến 3650.');
      return;
    }
    setHistoryDaysError(undefined);
    save.mutate();
  };

  return (
    <form
      className="people-form"
      aria-label={title}
      onSubmit={handleSubmit}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || save.isPending) return;
        event.stopPropagation();
        onClose();
      }}
      noValidate
    >
      <h4 className="people-surface__title share-edit__title" tabIndex={-1} ref={headingRef}>
        {title}
      </h4>
      <CarePermissionFields
        idPrefix={`edit-${id}`}
        legend="Quyền"
        person="người này"
        value={value}
        onChange={setValue}
        historyHint={historyHint}
        historyDaysError={historyDaysError}
      />
      {initial.canReceiveAlerts && !value.canReceiveAlerts ? (
        <Alert tone="warning">{alertsOffWarning}</Alert>
      ) : null}
      {save.isError ? (
        <Alert tone="error" title="Chưa lưu được quyền">
          {getApiErrorMessage(save.error)}
        </Alert>
      ) : null}
      <div className="people-form__actions">
        <Button type="submit" disabled={!changed || save.isPending}>
          {save.isPending ? 'Đang lưu…' : 'Lưu quyền'}
        </Button>
        <Button type="button" variant="subtle" disabled={save.isPending} onClick={onClose}>
          Hủy
        </Button>
      </div>
      <p className="field__hint">{effect}</p>
    </form>
  );
}
