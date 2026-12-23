import { useLayoutEffect, useState } from 'react';

export type PublicTheme = 'auto' | 'light' | 'dark';
const KEY = 'heart-iot:public-theme';

function readTheme(value: string | null | undefined): PublicTheme {
  return value === 'light' || value === 'dark' ? value : 'auto';
}

function getTheme(): PublicTheme {
  try { return readTheme(window.localStorage.getItem(KEY)); }
  catch { return readTheme(document.documentElement.dataset.uiTheme); }
}

export function applyInitialTheme() {
  document.documentElement.dataset.uiTheme = getTheme();
}

/** Tùy chọn hiển thị dùng chung cho web, tương thích giá trị đã lưu của Connect. */
export function usePublicTheme() {
  const [theme, setTheme] = useState(getTheme);
  useLayoutEffect(() => { document.documentElement.dataset.uiTheme = theme; }, [theme]);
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
