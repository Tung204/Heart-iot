import { useCallback, useEffect, useRef, type RefObject } from 'react';

type Focusable = HTMLElement & { disabled?: boolean };

/**
 * Trả con trỏ về một nút hoặc ô nhập sắp gắn lại hay sắp bật lại sau khi đổi trạng thái.
 * Chờ tới lần vẽ mà phần tử đã có thật, thay vì đoán bằng `requestAnimationFrame`: máy chậm
 * có thể chạy khung hình trước khi React vẽ xong, con trỏ rơi về đầu trang.
 */
export function useReturnFocus(ref: RefObject<Focusable | null>, options?: FocusOptions): () => void {
  const wanted = useRef(false);
  useEffect(() => {
    const target = ref.current;
    if (!wanted.current || !target || target.disabled) return;
    wanted.current = false;
    target.focus(options);
  });
  return useCallback(() => {
    wanted.current = true;
  }, []);
}
