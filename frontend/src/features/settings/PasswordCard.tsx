import { useRef, useState, type FormEvent } from 'react';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { PasswordField } from '../../components/Field';
import { getApiErrorMessage } from '../../lib/api';
import { apiValidationFieldErrors, zodFieldErrorMap } from '../../lib/validation';
import { useReturnFocus } from '../../lib/useReturnFocus';
import { changePasswordSchema } from '../auth/api';
import { RecoveryCodeNotice } from '../auth/RecoveryCodeNotice';
import { SettingRow } from './SettingRow';
import { useChangePassword } from './useAccountSettings';

/** Giới hạn lấy từ hợp đồng `changePasswordSchema`, không hard-code lần hai. */
const NEW_PASSWORD_MIN = changePasswordSchema.shape.newPassword.minLength ?? 10;

/**
 * Mật khẩu: xác minh mật khẩu hiện tại, mật khẩu mới ≥10 và khác mật khẩu cũ.
 * Đổi xong KHÔNG đăng xuất: server giữ phiên hiện tại, chỉ thu hồi phiên khác.
 * Mã khôi phục cũ bị hủy theo mật khẩu cũ nên hiện mã mới trước khi quay lại form.
 */
export function PasswordCard() {
  const change = useChangePassword();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [open, setOpen] = useState(false);
  const openRef = useRef<HTMLButtonElement | null>(null);
  const returnFocus = useReturnFocus(openRef);

  const clearSecretFields = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const close = () => {
    clearSecretFields();
    setFieldErrors({});
    setFormError(null);
    setOpen(false);
    returnFocus();
  };

  const focusField = (id: string) => {
    document.getElementById(id)?.focus();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSaved(false);
    const values = { currentPassword, newPassword };
    const parsed = changePasswordSchema.safeParse(values);
    if (!parsed.success) {
      const { fields } = zodFieldErrorMap(parsed.error, values, {
        currentPassword: (_issue, value) =>
          String(value ?? '').trim() === ''
            ? 'Vui lòng nhập mật khẩu hiện tại.'
            : 'Mật khẩu hiện tại chưa hợp lệ.',
        newPassword: (issue, value) => {
          if (String(value ?? '').trim() === '') return 'Vui lòng nhập mật khẩu mới.';
          if (issue.code === 'too_small') {
            return `Mật khẩu mới cần ít nhất ${NEW_PASSWORD_MIN} ký tự.`;
          }
          if (issue.code === 'too_big') return 'Mật khẩu mới quá dài.';
          return 'Mật khẩu mới chưa hợp lệ.';
        },
      });
      setFieldErrors(fields);
      focusField(fields.currentPassword ? 'settings-current-password' : 'settings-new-password');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFieldErrors({ confirmPassword: 'Mật khẩu nhập lại không khớp.' });
      focusField('settings-confirm-password');
      return;
    }
    if (parsed.data.newPassword === parsed.data.currentPassword) {
      setFieldErrors({ newPassword: 'Mật khẩu mới phải khác mật khẩu hiện tại.' });
      focusField('settings-new-password');
      return;
    }
    setFieldErrors({});
    change.mutate(parsed.data, {
      onSuccess: () => {
        clearSecretFields();
        setOpen(false);
        setSaved(true);
      },
      onError: (error) => {
        const apiFields = apiValidationFieldErrors(error);
        if (apiFields && Object.keys(apiFields.fields).length > 0) {
          setFieldErrors(apiFields.fields);
        }
        setFormError(apiFields?.general[0] ?? getApiErrorMessage(error));
      },
    });
  };

  const recovery = change.data ?? null;

  return (
    <SettingRow
      id="settings-password"
      title="Mật khẩu"
      summary={recovery || saved ? null : 'Đổi khi nghi có người khác biết.'}
      action={
        open || recovery ? null : (
          <Button
            ref={openRef}
            variant="secondary"
            size="sm"
            aria-label="Đổi mật khẩu"
            onClick={() => {
              setSaved(false);
              setOpen(true);
            }}
          >
            Đổi
          </Button>
        )
      }
    >
      {recovery ? (
        <div className="people-form">
          <Alert tone="success" title="Đã đổi mật khẩu">
            Các máy khác đã bị đăng xuất. Đây là mã khôi phục mới, mã cũ hết dùng.
          </Alert>
          <RecoveryCodeNotice recovery={recovery} onDone={() => change.reset()} />
        </div>
      ) : open ? (
        <form className="people-form" onSubmit={handleSubmit} noValidate>
          {formError ? (
            <Alert tone="error" title="Chưa đổi được mật khẩu">
              {formError}
            </Alert>
          ) : null}
          <PasswordField
            id="settings-current-password"
            label="Mật khẩu hiện tại"
            autoComplete="current-password"
            autoFocus
            required
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            error={fieldErrors.currentPassword}
          />
          <PasswordField
            id="settings-new-password"
            label="Mật khẩu mới"
            autoComplete="new-password"
            required
            hint={`Tối thiểu ${NEW_PASSWORD_MIN} ký tự và khác mật khẩu hiện tại.`}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            error={fieldErrors.newPassword}
          />
          <PasswordField
            id="settings-confirm-password"
            label="Nhập lại mật khẩu mới"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            error={fieldErrors.confirmPassword}
          />
          <div className="people-form__actions">
            <Button type="submit" disabled={change.isPending}>
              {change.isPending ? 'Đang đổi mật khẩu…' : 'Đổi mật khẩu'}
            </Button>
            <Button variant="subtle" disabled={change.isPending} onClick={close}>
              Hủy
            </Button>
          </div>
        </form>
      ) : saved ? (
        <Alert tone="success" title="Đã đổi mật khẩu">
          Các máy khác đã bị đăng xuất.
        </Alert>
      ) : null}
    </SettingRow>
  );
}
