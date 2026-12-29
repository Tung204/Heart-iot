import { useState } from 'react';

export type PublicTheme = 'auto' | 'light' | 'dark';
const KEY = 'heart-iot:public-theme';

/** Tùy chọn hiển thị chung cho ba trang công khai, không chạm theme /app. */
export function usePublicTheme() {
  const [theme, setTheme] = useState<PublicTheme>(() => {
    try {
      const saved = localStorage.getItem(KEY);
      return saved === 'light' || saved === 'dark' ? saved : 'auto';
    } catch { return 'auto'; }
  });
  function changeTheme(value: PublicTheme) {
    setTheme(value);
    try { localStorage.setItem(KEY, value); } catch { /* Dùng được khi storage bị chặn. */ }
  }
  return [theme, changeTheme] as const;
}

export function PublicThemeSelect({ theme, onChange }: { theme: PublicTheme; onChange: (value: PublicTheme) => void }) {
  return (
    <label className="public-theme home-theme">
      <span>Giao diện</span>
      <select aria-label="Giao diện" value={theme} onChange={(event) => onChange(event.target.value as PublicTheme)}>
        <option value="auto">Tự động</option>
        <option value="light">Sáng</option>
        <option value="dark">Tối</option>
      </select>
    </label>
  );
}
