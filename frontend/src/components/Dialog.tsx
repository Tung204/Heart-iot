import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/**
 * Hộp thoại dùng `<dialog>` của trình duyệt: giữ focus bên trong, Escape để đóng, nền phía sau không bấm được.
 * Bấm ra ngoài không đóng, để chạm nhầm không mất phần đang nhập.
 */
export function Dialog({
  title,
  onClose,
  children,
  id,
  size = 'md',
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  id?: string;
  size?: 'md' | 'lg';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  // Ghi lại nút đã mở trước khi ô nhập bên trong tự nhận focus, để đóng xong trả về đúng nút đó.
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const active = document.activeElement;
    const focused = dialog.contains(active) ? active : null;
    // jsdom chưa có showModal; trình duyệt thật luôn đi đường này.
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    if (focused instanceof HTMLElement) focused.focus();
    return () => {
      if (typeof dialog.close === 'function') dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [opener]);

  return (
    <dialog
      ref={ref}
      id={id}
      className={`dialog dialog--${size}`}
      aria-labelledby={headingId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="dialog__head">
        <h2 id={headingId} className="dialog__title">
          {title}
        </h2>
        <button type="button" className="icon-button" aria-label="Đóng" onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </header>
      <div className="dialog__body">{children}</div>
    </dialog>
  );
}
