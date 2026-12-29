import { useState, type FormEvent, type ReactNode } from 'react';
import { pairingCodeFrom } from '@heart-iot/contracts/devices';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { TextField } from '../../components/Field';
import { BluetoothPairing, canUseBluetooth } from './BluetoothPairing';
import { QrScanner } from './QrScanner';

type Way = 'qr' | 'bluetooth' | 'code';

const ICONS: Record<Way, ReactNode> = {
  qr: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z" />,
  bluetooth: <path d="m7 7 10 10-5 4V3l5 4L7 17" />,
  code: <path d="M3 7h18v10H3zM7 11v2M11 11v2M15 11v2" />,
};

/** Gắn vòng đeo: quét QR, tìm qua Bluetooth, hoặc gõ mã khi hai cách kia không dùng được. */
export function AddDevice({ subjectName, pending, error, initialCode = '', onClaim, onCancel }: {
  subjectName: string;
  pending: boolean;
  error: string | null;
  /** Mã trong đường dẫn khi quét QR bằng camera của điện thoại; vẫn phải bấm xác nhận. */
  initialCode?: string;
  onClaim: (code: string) => void;
  onCancel?: () => void;
}) {
  const [way, setWay] = useState<Way | null>(initialCode ? 'code' : null);
  const [code, setCode] = useState(initialCode);
  const [invalid, setInvalid] = useState('');

  const claim = (value: string) => {
    setCode(value);
    setWay('code');
    onClaim(value);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = pairingCodeFrom(code);
    if (!parsed) {
      setInvalid(code.trim() === '' ? 'Vui lòng nhập mã vòng đeo.' : 'Mã gồm 9 chữ và số.');
      document.getElementById('claim-code')?.focus();
      return;
    }
    onClaim(parsed);
  };

  const option = (kind: Way, title: string, note: string) => (
    <button type="button" className="pair-way" onClick={() => setWay(kind)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {ICONS[kind]}
      </svg>
      <strong>{title}</strong>
      <span>{note}</span>
    </button>
  );

  return (
    <div className="pair">
      {way === null ? (
        <>
          <div className="pair-ways">
            {option('qr', 'Quét mã QR', 'Mở camera, đưa mã vào khung')}
            {canUseBluetooth() ? option('bluetooth', 'Tìm qua Bluetooth', 'Vòng đeo đang bật, để gần máy') : null}
            {option('code', 'Nhập mã', '9 chữ và số')}
          </div>
          {onCancel ? <Button variant="subtle" onClick={onCancel}>Hủy</Button> : null}
        </>
      ) : way === 'qr' ? (
        <QrScanner onCode={claim} onClose={() => setWay(null)} />
      ) : way === 'bluetooth' ? (
        <BluetoothPairing onCode={claim} onClose={() => setWay(null)} />
      ) : (
        <form className="people-form" onSubmit={submit} noValidate>
          {initialCode ? <p>Gắn vòng đeo này cho <strong>{subjectName}</strong>?</p> : null}
          <TextField
            id="claim-code"
            label="Mã vòng đeo"
            required
            value={code}
            error={invalid || undefined}
            hint="Ví dụ: A3B7K9Q2W. Mã dùng một lần, trong 15 phút."
            onChange={(event) => {
              setCode(event.target.value.toUpperCase());
              setInvalid('');
            }}
            autoComplete="off"
            maxLength={128}
            spellCheck={false}
          />
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="people-form__actions">
            <Button type="submit" disabled={pending}>{pending ? 'Đang gắn…' : 'Gắn vòng đeo'}</Button>
            <Button variant="subtle" disabled={pending} onClick={() => setWay(null)}>Cách khác</Button>
          </div>
        </form>
      )}
    </div>
  );
}
