import { useRef, useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useReturnFocus } from './useReturnFocus';

it('khung hình chạy trước khi nút gắn lại → con trỏ vẫn về đúng nút', async () => {
  // Máy chậm: khung hình tới ngay, trước cả lần vẽ của React.
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    run(0);
    return 0;
  });
  let finish!: () => void;
  function Example() {
    const [open, setOpen] = useState(true);
    const button = useRef<HTMLButtonElement>(null);
    const returnFocus = useReturnFocus(button);
    finish = () => {
      setOpen(false);
      returnFocus();
    };
    return open ? <p>form</p> : <button ref={button}>Mở lại</button>;
  }
  render(<Example />);
  await act(async () => {
    await Promise.resolve();
    finish();
  });
  expect(screen.getByRole('button', { name: 'Mở lại' })).toHaveFocus();
});
