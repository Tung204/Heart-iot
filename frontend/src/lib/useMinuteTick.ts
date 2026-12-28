import { useEffect, useState } from 'react';

/** Giờ hiện tại (ms), làm mới mỗi phút: nhãn theo giờ tự đổi khi màn hình để mở. */
export function useMinuteTick(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
