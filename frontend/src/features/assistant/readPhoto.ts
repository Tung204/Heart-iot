import coreUrl from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url';
import workerUrl from 'tesseract.js/dist/worker.min.js?url';

/** Ảnh điện thoại 12 MP làm chậm và tốn bộ nhớ; 2000 px đủ rõ cho chữ in trên đơn. */
const MAX_SIDE = 2000;

async function shrink(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const ratio = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * ratio);
  canvas.height = Math.round(bitmap.height * ratio);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

/**
 * Đọc chữ tiếng Việt trong ảnh ngay trên máy người dùng: ảnh không gửi đi đâu.
 * Bộ đọc và dữ liệu tiếng Việt tải từ chính máy chủ web, chỉ khi dùng lần đầu.
 */
export async function readPhoto(file: Blob, onProgress: (percent: number) => void): Promise<string> {
  const [{ createWorker }, image] = await Promise.all([import('tesseract.js'), shrink(file)]);
  const worker = await createWorker('vie', 1, {
    workerPath: new URL(workerUrl, location.href).href,
    corePath: new URL(coreUrl, location.href).href,
    langPath: new URL('/ocr', location.href).href,
    logger: (message) => {
      if (message.status === 'recognizing text') onProgress(Math.round(message.progress * 100));
    },
  });
  try {
    return (await worker.recognize(image)).data.text;
  } finally {
    await worker.terminate();
  }
}
