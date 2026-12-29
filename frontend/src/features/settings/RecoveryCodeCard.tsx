import { useState, type FormEvent } from 'react';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { PasswordField } from '../../components/Field';
import { getApiErrorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { RecoveryCodeNotice } from '../auth/RecoveryCodeNotice';
import { SettingRow } from './SettingRow';
import { useCreateRecoveryCode, useRecoveryCodeStatus } from './useAccountSettings';

/** Mã khôi phục: xem đã có chưa, tạo mới (mã cũ hết dùng). Không xem lại được mã cũ. */
export function RecoveryCodeCard() {
  const status = useRecoveryCodeStatus();
  const create = useCreateRecoveryCode();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setOpen(false);
    setPassword('');
    setError(null);
    create.reset();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (create.isPending) return;
    if (password === '') {
      setError('Vui lòng nhập mật khẩu hiện tại.');
      document.getElementById('settings-recovery-password')?.focus();
      return;
    }
    setError(null);
    create.mutate(
      { currentPassword: password },
      {
        onSuccess: () => {
          setPassword('');
          setOpen(false);
        },
        onError: (failure) => {
          setError(getApiErrorMessage(failure));
          document.getElementById('settings-recovery-password')?.focus();
        },
      },
    );
  };

  const createdAt = status.data?.createdAt ?? null;
  // Đổi mật khẩu ở thẻ bên trên sẽ hủy mã này: không để mã đã chết nằm trên màn.
  const shown = create.data?.createdAt === createdAt ? create.data : undefined;

  const ready = status.isSuccess && !shown;

  return (
    <SettingRow
      id="settings-recovery"
      title="Mã khôi phục"
      summary={
        status.isPending ? (
          <p role="status">Đang tải…</p>
        ) : ready ? (
          createdAt ? (
            `Đã tạo ${formatDateTime(createdAt)}. Làm mất thì tạo mã mới.`
          ) : (
            <p className="setting-row__warning">Chưa có. Quên mật khẩu sẽ không vào lại được.</p>
          )
        ) : null
      }
      action={
        ready && !open ? (
          <Button
            variant={createdAt ? 'secondary' : 'primary'}
            size="sm"
            aria-label={createdAt ? 'Tạo mã khôi phục mới' : 'Tạo mã khôi phục'}
            onClick={() => setOpen(true)}
          >
            {createdAt ? 'Tạo mã mới' : 'Tạo mã'}
          </Button>
        ) : null
      }
    >
      {shown ? (
        <RecoveryCodeNotice recovery={shown} onDone={close} />
      ) : status.isError ? (
        <Alert tone="error" title="Không xem được mã khôi phục">
          {getApiErrorMessage(status.error)}
          <div>
            <Button variant="secondary" size="sm" onClick={() => void status.refetch()}>
              Thử lại
            </Button>
          </div>
        </Alert>
      ) : ready && open ? (
        <form className="people-form" onSubmit={handleSubmit} noValidate>
          <PasswordField
            id="settings-recovery-password"
            label="Nhập mật khẩu để tạo mã"
            autoComplete="current-password"
            autoFocus
            required
            hint={createdAt ? 'Mã cũ sẽ hết dùng.' : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={error ?? undefined}
          />
          <div className="people-form__actions">
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Đang tạo mã…' : 'Tạo mã'}
            </Button>
            <Button variant="subtle" disabled={create.isPending} onClick={close}>
              Hủy
            </Button>
          </div>
        </form>
      ) : null}
    </SettingRow>
  );
}
