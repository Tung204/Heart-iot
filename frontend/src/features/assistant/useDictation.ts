import { useEffect, useRef, useState } from 'react';

/** Kiểu tối thiểu của Web Speech API; TypeScript chưa có sẵn trong lib.dom. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionClass = new () => Recognition;

const recognitionClass = (): RecognitionClass | undefined => {
  const scope = window as unknown as Record<string, RecognitionClass | undefined>;
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
};

const MESSAGES: Record<string, string> = {
  'not-allowed': 'Trình duyệt chưa cho dùng mic. Bấm biểu tượng ổ khóa cạnh địa chỉ web để cho phép.',
  'service-not-allowed': 'Trình duyệt này không cho nhập bằng giọng nói.',
  'audio-capture': 'Không tìm thấy mic trên máy này.',
  'no-speech': 'Chưa nghe thấy gì. Bấm mic rồi nói lại.',
  network: 'Cần có mạng để nhận giọng nói.',
};

/** Nói tiếng Việt thành chữ trong ô nhập. Người dùng vẫn tự xem lại rồi bấm gửi. */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef<Recognition | null>(null);
  const write = useRef(onText);
  write.current = onText;

  useEffect(() => () => active.current?.abort(), []);

  const toggle = (before: string) => {
    if (active.current) {
      active.current.stop();
      return;
    }
    const Recognizer = recognitionClass();
    if (!Recognizer) return;
    const recognition = new Recognizer();
    recognition.lang = 'vi-VN';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onresult = ({ results }) => {
      const heard = Array.from(results, (result) => result[0]?.transcript ?? '').join(' ');
      write.current(`${before.trim()} ${heard}`.replace(/\s+/g, ' ').trim());
    };
    recognition.onerror = ({ error: code }) => {
      if (code !== 'aborted') setError(MESSAGES[code] ?? 'Chưa nhận được giọng nói. Thử lại hoặc gõ chữ.');
    };
    recognition.onend = () => {
      active.current = null;
      setListening(false);
    };
    setError(null);
    try {
      recognition.start();
      active.current = recognition;
      setListening(true);
    } catch {
      setError('Chưa mở được mic. Thử lại hoặc gõ chữ.');
    }
  };

  return { supported: recognitionClass() !== undefined, listening, error, toggle, stop: () => active.current?.stop() };
}
