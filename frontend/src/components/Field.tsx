import { useState, type ComponentProps, type ReactNode } from 'react';

interface TextFieldProps extends Omit<ComponentProps<'input'>, 'id' | 'className'> {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  /** Nút nằm trong ô nhập, sát mép phải. */
  trailing?: ReactNode;
}

/**
 * Trường nhập có label thật, hint và thông báo lỗi.
 * Khi cùng có hint + error, `aria-describedby` nối cả hai (không nuốt hint).
 * Lỗi có `role="alert"` và giữ id ổn định theo field để caller focus được.
 */
export function TextField({ id, label, error, hint, required, trailing, ...inputProps }: TextFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  const input = (
    <input
      id={id}
      className={`field__input${error ? ' field__input--error' : ''}`}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      required={required}
      {...inputProps}
    />
  );

  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
        {required ? (
          <span className="field__required" aria-hidden="true">
            {' '}
            *
          </span>
        ) : null}
      </label>
      {hint ? (
        <p className="field__hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {trailing ? (
        <div className="field__control">
          {input}
          {trailing}
        </div>
      ) : (
        input
      )}
      {error ? (
        <p className="field__error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Ô mật khẩu có nút xem lại chữ đã gõ; mặc định luôn che. */
export function PasswordField(props: Omit<TextFieldProps, 'type' | 'trailing'>) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      autoCapitalize="none"
      spellCheck={false}
      trailing={
        <button
          type="button"
          className="field__toggle"
          aria-controls={props.id}
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? 'Ẩn' : 'Hiện'}{' '}
          <span className="visually-hidden">{props.label.toLowerCase()}</span>
        </button>
      }
    />
  );
}
