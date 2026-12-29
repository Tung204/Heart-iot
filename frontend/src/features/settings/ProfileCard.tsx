import { useRef, useState, type FormEvent } from 'react';
import type { UserSummary } from '@heart-iot/contracts';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { TextField } from '../../components/Field';
import { getApiErrorMessage } from '../../lib/api';
import { apiValidationFieldErrors, fieldErrorMap } from '../../lib/validation';
import { useReturnFocus } from '../../lib/useReturnFocus';
import { updateProfileSchema } from '../auth/api';
import { SettingRow } from './SettingRow';
import { useUpdateProfile } from './useAccountSettings';

interface ProfileCardProps {
  user: UserSummary;
}

/** Giới hạn đọc từ hợp đồng, không hard-code lần thứ hai. */
const DISPLAY_NAME_MAX = updateProfileSchema.shape.displayName.maxLength ?? 120;

/**
 * Tên của bạn — tên hiển thị của **tài khoản đăng nhập**, không phải tên hồ sơ
 * người được theo dõi. Id người dùng luôn do server lấy từ phiên.
 */
export function ProfileCard({ user }: ProfileCardProps) {
  const update = useUpdateProfile();
  const [displayName, setDisplayName] = useState(user.displayName);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  const editRef = useRef<HTMLButtonElement | null>(null);
  const returnFocus = useReturnFocus(editRef);

  const close = () => {
    setEditing(false);
    setDisplayName(user.displayName);
    setFieldError(undefined);
    setFormError(null);
    returnFocus();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSaved(false);
    const values = { displayName };
    const parsed = updateProfileSchema.safeParse(values);
    if (!parsed.success) {
      const errors = fieldErrorMap(parsed.error, values).fields;
      setFieldError(errors.displayName ?? 'Tên hiển thị chưa hợp lệ.');
      return;
    }
    if (parsed.data.displayName === user.displayName) {
      // Không gọi API khi không có gì thay đổi.
      close();
      return;
    }
    setFieldError(undefined);
    update.mutate(parsed.data, {
      onSuccess: (me) => {
        close();
        setDisplayName(me.user.displayName);
        setSaved(true);
      },
      onError: (error) => {
        const apiFields = apiValidationFieldErrors(error);
        if (apiFields?.fields.displayName) {
          setFieldError(apiFields.fields.displayName);
          return;
        }
        setFormError(apiFields?.general[0] ?? getApiErrorMessage(error));
      },
    });
  };

  return (
    <SettingRow
      id="settings-profile"
      title="Tên của bạn"
      summary={
        <>
          <p className="setting-row__value">{user.displayName}</p>
          <p>{user.email}</p>
          {saved ? <p role="status">Đã lưu tên hiển thị.</p> : null}
        </>
      }
      action={
        editing ? null : (
          <Button
            ref={editRef}
            variant="secondary"
            size="sm"
            aria-label="Sửa tên của bạn"
            onClick={() => {
              setDisplayName(user.displayName);
              setSaved(false);
              setEditing(true);
            }}
          >
            Sửa
          </Button>
        )
      }
    >
      {editing ? (
        <form className="people-form" onSubmit={handleSubmit} noValidate>
          {formError ? (
            <Alert tone="error" title="Chưa lưu được tên hiển thị">
              {formError}
            </Alert>
          ) : null}
          <TextField
            id="settings-display-name"
            label="Tên hiển thị"
            type="text"
            autoComplete="name"
            autoFocus
            required
            maxLength={DISPLAY_NAME_MAX}
            hint="Cả nhà thấy tên này."
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            error={fieldError}
          />
          <div className="people-form__actions">
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? 'Đang lưu…' : 'Lưu'}
            </Button>
            <Button variant="subtle" disabled={update.isPending} onClick={close}>
              Hủy
            </Button>
          </div>
        </form>
      ) : null}
    </SettingRow>
  );
}
