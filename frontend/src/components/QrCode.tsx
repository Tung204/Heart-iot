import { useEffect, useState } from 'react';

/** Mã QR dạng SVG, vẽ ngay trên máy; nội dung không gửi tới dịch vụ tạo QR nào. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let current = true;
    void import('qrcode').then(({ toString }) =>
      toString(text, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' }).then((result) => {
        if (current) setSvg(result);
      }),
    ).catch(() => undefined);
    return () => { current = false; };
  }, [text]);
  if (!svg) return null;
  return <img className="qr-code" alt={label} src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`} />;
}
