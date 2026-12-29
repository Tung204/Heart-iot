import { formatRecoveryCode, normalizeRecoveryCode } from '@heart-iot/contracts/auth';
import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { PasswordField, TextField } from '../../components/Field';
import { PageLoader } from '../../components/PageLoader';
import { getApiErrorMessage } from '../../lib/api';
import { useSafeNext, withNext } from '../../lib/next';
import { zodFieldErrorMap } from '../../lib/validation';
import { recoverPasswordSchema } from './api';
import { AuthLayout } from './AuthLayout';
import { RecoveryCodeNotice } from './RecoveryCodeNotice';
import { useMe, useRecoverPassword } from './useAuth';
import { useFocusErrorAlert, useFocusFirstError } from './useFocusFirstError';

const FIELD_ORDER = [
  ['email', 'recover-email'],
  ['code', 'recover-code'],
  ['newPassword', 'recover-password'],
] as const;

const PASSWORD_MIN = recoverPasswordSchema.shape.newPassword.minLength ?? 10;
const isBlank = (value: unknown) => String(value ?? '').trim() === '';

/** `/recover` — quên mật khẩu: đặt mật khẩu mới bằng mã khôi phục đã cất. */
export function RecoverPage() {
  const me = useMe();
  const recover = useRecoverPassword();
  const navigate = useNavigate();
  const next = useSafeNext();

  // Email đã gõ ở trang Đăng nhập được mang sang (qua state, không đưa lên URL).
  const carried = (useLocation().state as { email?: unknown } | null)?.email;
  const [email, setEmail] = useState(typeof carried === 'string' ? carried : '');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const submitLock = useRef(false);

  useFocusFirstError(fieldErrors, FIELD_ORDER);
  const formErrorRef = useFocusErrorAlert(formError);

  // Đứng trước mọi chuyển hướng: phiên mới đã có nhưng người dùng chưa cất mã mới.
  if (recover.data) {
    return (
      <AuthLayout title="Đã đổi mật khẩu" intro="Các máy khác đã bị đăng xuất. Đây là mã mới, mã cũ hết dùng.">
        <RecoveryCodeNotice
          recovery={recover.data.recoveryCode}
          onDone={() => navigate(next, { replace: true })}
        />
      </AuthLayout>
    );
  }
  if (me.isSuccess && !recover.isPending) return <Navigate to={next} replace />;
  if (me.isPending) return <PageLoader label="Đang kiểm tra phiên đăng nhập…" />;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitLock.current) return;
    setFormError(null);
    const values = { email, code, newPassword };
    const parsed = recoverPasswordSchema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(
        zodFieldErrorMap(parsed.error, values, {
          email: (_issue, value) => (isBlank(value) ? 'Vui lòng nhập email.' : 'Email chưa hợp lệ.'),
          code: (_issue, value) =>
            isBlank(value) ? 'Vui lòng nhập mã khôi phục.' : 'Mã khôi phục gồm đúng 20 chữ số.',
          newPassword: (issue, value) => {
            if (isBlank(value)) return 'Vui lòng nhập mật khẩu mới.';
            return issue.code === 'too_big'
              ? 'Mật khẩu mới quá dài.'
              : `Mật khẩu mới cần ít nhất ${PASSWORD_MIN} ký tự.`;
          },
        }).fields,
      );
      return;
    }
    setFieldErrors({});
    submitLock.current = true;
    recover.mutate(parsed.data, {
      onError: (error) => {
        submitLock.current = false;
        setFormError(getApiErrorMessage(error));
      },
    });
  };

  return (
    <AuthLayout
      title="Quên mật khẩu"
      intro="Dùng mã khôi phục bạn đã cất để đặt mật khẩu mới."
      footer={
        <>
          <details className="recover-help">
            <summary>Không còn mã khôi phục?</summary>
            <p>
              Khi không có mã, ứng dụng chưa có cách lấy lại tài khoản. Bạn có thể tạo tài khoản mới
              rồi nhờ người thân mời xem cùng.
            </p>
          </details>
          <p className="auth-switch">
            Nhớ ra mật khẩu? <Link to={withNext('/login', next)}>Đăng nhập</Link>
          </p>
        </>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <div className="auth-form__error" ref={formErrorRef} tabIndex={-1}>
            <Alert tone="error" title="Chưa đặt lại được mật khẩu">
              {formError}
            </Alert>
          </div>
        ) : null}
        <TextField
          id="recover-email"
          label="Email"
          type="email"
          autoComplete="username"
          required
          inputMode="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldErrors.email}
        />
        <TextField
          id="recover-code"
          label="Mã khôi phục"
          type="text"
          autoComplete="off"
          inputMode="numeric"
          required
          hint="20 chữ số, có khoảng trắng hay không đều được."
          value={code}
          onChange={(event) => setCode(event.target.value)}
          // Tách nhóm bốn số khi gõ xong để dò lại với tờ giấy; không chen lúc đang gõ.
          onBlur={() => {
            if (/^\d+$/.test(normalizeRecoveryCode(code))) setCode(formatRecoveryCode(code));
          }}
          error={fieldErrors.code}
        />
        <PasswordField
          id="recover-password"
          label="Mật khẩu mới"
          autoComplete="new-password"
          required
          hint={`Tối thiểu ${PASSWORD_MIN} ký tự.`}
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          error={fieldErrors.newPassword}
        />
        <Button type="submit" fullWidth disabled={recover.isPending}>
          {recover.isPending ? 'Đang đổi mật khẩu…' : 'Đổi mật khẩu'}
        </Button>
      </form>
    </AuthLayout>
  );
}
