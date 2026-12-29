import { useEffect, useRef, useState } from 'react';
import type { RecoveryCode } from '@heart-iot/contracts/auth';
import { Button } from '../../components/Button';

interface RecoveryCodeNoticeProps {
  recovery: RecoveryCode;
  onDone: () => void;
}

/**
 * Mã khôi phục, chỉ hiện một lần. Dùng sau khi đăng ký, sau khi đặt lại mật khẩu và
 * trong Tài khoản. Nút xong nói rõ "đã cất" để người dùng không bấm qua theo quán tính.
 */
export function RecoveryCodeNotice({ recovery, onDone }: RecoveryCodeNoticeProps) {
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  const codeRef = useRef<HTMLParagraphElement>(null);

  // Form vừa gửi đã biến mất: đưa con trỏ tới mã để trình đọc màn hình đọc ngay. Trang giữ
  // vị trí cuộn của form dài nên phải kéo mã vào giữa màn, không thì máy nhỏ chỉ thấy nút.
  useEffect(() => {
    codeRef.current?.focus({ preventScroll: true });
    codeRef.current?.scrollIntoView?.({ block: 'center' });
  }, []);

  const copy = () => {
    if (!navigator.clipboard?.writeText) {
      setCopied('failed');
      return;
    }
    navigator.clipboard.writeText(recovery.code).then(
      () => setCopied('yes'),
      () => setCopied('failed'),
    );
  };

  return (
    <div className="recovery-code">
      <p ref={codeRef} tabIndex={-1} className="recovery-code__value">
        <span className="visually-hidden">Mã khôi phục: </span>
        {recovery.code}
      </p>
      <p className="recovery-code__note">
        Ghi ra giấy, cất nơi an toàn. Mã chỉ hiện lần này và dùng để vào lại khi quên mật khẩu.
      </p>
      <div className="recovery-code__actions">
        <Button onClick={onDone}>Tôi đã cất mã</Button>
        <Button variant="secondary" onClick={copy}>
          Chép mã
        </Button>
      </div>
      <p className="recovery-code__status" role="status">
        {copied === 'yes'
          ? 'Đã chép.'
          : copied === 'failed'
            ? 'Không chép được, hãy ghi lại mã ở trên.'
            : ''}
      </p>
    </div>
  );
}
