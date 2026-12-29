import { useEffect, useRef, useState } from 'react';
import { pairingCodeFrom } from '@heart-iot/contracts/devices';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';

/** Đọc QR trong một khung hình hoặc ảnh. */
async function decode(source: CanvasImageSource, width: number, height: number): Promise<string | null> {
  const { default: jsQR } = await import('jsqr');
  const ratio = Math.min(1, 960 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || canvas.width === 0) return null;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
}

/** Quét mã QR của vòng đeo bằng camera; không mở được camera thì chọn ảnh. */
export function QrScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState('Đưa mã QR vào giữa khung.');
  const found = useRef(onCode);
  found.current = onCode;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const stop = () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    const accept = (text: string | null) => {
      if (!text) return false;
      const code = pairingCodeFrom(text);
      if (!code) {
        setNotice('Đây không phải mã của vòng đeo.');
        return false;
      }
      stop();
      found.current(code);
      return true;
    };
    const tick = async () => {
      const video = videoRef.current;
      if (stopped || !video) return;
      if (video.readyState >= 2) {
        const text = await decode(video, video.videoWidth, video.videoHeight);
        if (stopped || accept(text)) return;
      }
      timer = window.setTimeout(() => void tick(), 200);
    };
    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setProblem('Trình duyệt không cho dùng camera ở địa chỉ này.');
        return;
      }
      try {
        const opened = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stopped) {
          opened.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = opened;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = opened;
        await video.play();
        void tick();
      } catch (cause) {
        if (stopped) return;
        setProblem(
          cause instanceof DOMException && cause.name === 'NotAllowedError'
            ? 'Bạn chưa cho phép dùng camera.'
            : 'Không mở được camera trên máy này.',
        );
      }
    })();
    return stop;
  }, []);

  const readImage = async (file: File | undefined) => {
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      const code = pairingCodeFrom((await decode(bitmap, bitmap.width, bitmap.height)) ?? '');
      bitmap.close();
      if (code) found.current(code);
      else setNotice('Không thấy mã vòng đeo trong ảnh này.');
    } catch {
      setNotice('Không đọc được ảnh này.');
    }
  };

  return (
    <div className="qr-scan">
      {problem ? (
        <Alert tone="warning" title={problem}>Bạn vẫn có thể chọn ảnh chụp mã QR.</Alert>
      ) : (
        <video ref={videoRef} className="qr-scan__video" muted playsInline aria-label="Hình từ camera" />
      )}
      <p role="status">{notice}</p>
      <div className="people-form__actions">
        <Button variant="secondary" onClick={() => fileRef.current?.click()}>Chọn ảnh mã QR</Button>
        <Button variant="subtle" onClick={onClose}>Đóng</Button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden data-testid="qr-image" onChange={(event) => {
        void readImage(event.target.files?.[0]);
        event.target.value = '';
      }} />
    </div>
  );
}
