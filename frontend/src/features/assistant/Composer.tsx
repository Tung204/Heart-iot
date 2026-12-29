import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { PHOTO_PREFIX, prescriptionText } from './intent';
import { useDictation } from './useDictation';

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

/** Ô nhập chung: gõ, nói, hoặc chụp đơn thuốc. Enter gửi, Shift+Enter xuống dòng. */
export function Composer({ value, onChange, onSend, busy, disabled, inputRef, fileRef, canUsePhoto, canSchedule, error }: {
  value: string;
  onChange: (text: string) => void;
  onSend: () => void;
  busy: boolean;
  disabled: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  fileRef: RefObject<HTMLInputElement | null>;
  canUsePhoto: boolean;
  /** Người xem cùng không đặt được lịch nên ô nhập không mời họ làm việc đó. */
  canSchedule: boolean;
  error: string;
}) {
  const [photo, setPhoto] = useState<{ url: string; status: string; failed?: boolean } | null>(null);
  const mounted = useRef(true);
  const dictation = useDictation(onChange);
  const reading = photo !== null && photo.status.startsWith('Đang');
  const locked = disabled || busy || reading;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo?.url]);
  // Gửi xong ô trống thì ảnh nhỏ cũng hết việc; ảnh lỗi thì giữ để đọc cách chụp lại.
  const failed = photo?.failed === true;
  useEffect(() => { if (value === '' && !reading && !failed) setPhoto(null); }, [value, reading, failed]);
  // Ô cao theo nội dung để thấy hết chữ đọc được từ đơn.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 240)}px`;
  }, [value, inputRef]);

  const choosePhoto = async (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPhoto({ url, status: 'Đang đọc chữ trong ảnh…' });
    try {
      const { readPhoto } = await import('./readPhoto');
      const text = prescriptionText(await readPhoto(file, (percent) => {
        if (mounted.current) setPhoto({ url, status: `Đang đọc chữ trong ảnh… ${percent}%` });
      }));
      if (!mounted.current) return;
      if (text.length < 8) {
        setPhoto({ url, failed: true, status: 'Không đọc được chữ. Chụp lại gần hơn, đủ sáng và thẳng tờ giấy.' });
        return;
      }
      onChange(`${PHOTO_PREFIX}\n${text}`);
      setPhoto({ url, status: 'Xem lại tên thuốc và giờ, sửa nếu sai, rồi bấm Gửi.' });
      inputRef.current?.focus();
    } catch {
      if (mounted.current) setPhoto({ url, failed: true, status: 'Chưa đọc được ảnh này. Thử ảnh khác hoặc gõ tên việc và giờ.' });
    }
  };

  const handleKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    onSend();
  };

  return (
    <form className="composer" noValidate onSubmit={(event) => { event.preventDefault(); onSend(); }}>
      {photo ? (
        <div className="composer__photo">
          <img src={photo.url} alt="Ảnh vừa chọn" />
          <p role={photo.failed ? 'alert' : 'status'}>{photo.status}</p>
          {reading ? null : (
            <button type="button" className="composer__icon" aria-label="Bỏ ảnh" onClick={() => setPhoto(null)}>
              <Glyph><path d="M6 6l12 12M18 6 6 18" /></Glyph>
            </button>
          )}
        </div>
      ) : null}
      <div className="composer__box">
        <textarea
          ref={inputRef}
          id="assistant-input"
          aria-label="Nói với trợ lý"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'assistant-input-error' : undefined}
          rows={1}
          maxLength={1500}
          value={value}
          disabled={locked}
          placeholder={dictation.listening ? 'Đang nghe…' : canSchedule ? 'Hỏi, hoặc nhờ đặt lịch nhắc…' : 'Hỏi trợ lý…'}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKey}
        />
        <div className="composer__tools">
          {canUsePhoto ? (
            <button type="button" className="composer__icon" aria-label="Chụp hoặc chọn ảnh đơn thuốc" title="Ảnh đơn thuốc" disabled={locked} onClick={() => fileRef.current?.click()}>
              <Glyph><path d="M4 8h3l2-3h6l2 3h3q1 0 1 1v9q0 1-1 1H4q-1 0-1-1V9q0-1 1-1Z" /><circle cx="12" cy="13" r="3.5" /></Glyph>
            </button>
          ) : null}
          {dictation.supported ? (
            <button type="button" className={`composer__icon${dictation.listening ? ' is-on' : ''}`} aria-label={dictation.listening ? 'Dừng nghe' : 'Nói bằng giọng'} aria-pressed={dictation.listening} title="Nói" disabled={locked} onClick={() => dictation.toggle(value)}>
              <Glyph><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></Glyph>
            </button>
          ) : null}
          <button type="submit" className="composer__send" disabled={locked || value.trim() === ''}>
            <Glyph><path d="M4 12 20 4l-5 16-3-6-8-2Z" /></Glyph>
            <span>{busy ? 'Đang gửi…' : 'Gửi'}</span>
          </button>
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        data-testid="assistant-photo"
        onChange={(event) => {
          void choosePhoto(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      {error || dictation.error ? <p id="assistant-input-error" className="field__error" role="alert">{error || dictation.error}</p> : null}
    </form>
  );
}
