import { useCallback, useEffect, useState } from 'react';

/**
 * Chế độ giao diện toàn ứng dụng (Sáng / Tối / Tự động theo hệ thống).
 * Lưu tại localStorage và đồng bộ giữa các trang công khai và khu vực /app/*.
 */
export type AppTheme = 'auto' | 'light' | 'dark';

const STORAGE_KEY = 'heart-iot:theme';
const LEGACY_PUBLIC_KEY = 'heart-iot:public-theme';
const CHANGE_EVENT = 'an:theme-change';

const LIGHT_THEME_COLOR = '#F6F7F9';
const DARK_THEME_COLOR = '#0D1016';

function isValidTheme(value: string | null): value is AppTheme {
  return value === 'auto' || value === 'light' || value === 'dark';
}

export function readStoredTheme(): AppTheme {
  try {
    const primary = window.localStorage.getItem(STORAGE_KEY);
    if (isValidTheme(primary)) return primary;
    const legacy = window.localStorage.getItem(LEGACY_PUBLIC_KEY);
    if (isValidTheme(legacy)) return legacy;
  } catch {
    // Hoạt động bình thường khi trình duyệt chặn storage.
  }
  return 'auto';
}

function resolveEffectiveDark(theme: AppTheme): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

export function applyTheme(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', resolveEffectiveDark(theme) ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
  }
}

export function storeTheme(theme: AppTheme): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
    window.localStorage.setItem(LEGACY_PUBLIC_KEY, theme);
  } catch {
    // Chỉ áp dụng trong phiên hiện tại khi storage bị chặn.
  }
  applyTheme(theme);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<AppTheme>(CHANGE_EVENT, { detail: theme }));
  }
}

/** Áp dụng theme đã lưu trước lần render đầu tiên để tránh nhấp nháy. */
export function applyInitialTheme(): void {
  applyTheme(readStoredTheme());
}

export function useAppTheme(): readonly [AppTheme, (next: AppTheme) => void] {
  const [theme, setThemeState] = useState<AppTheme>(() => readStoredTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const sync = (event: Event) => {
      const detail = (event as CustomEvent<AppTheme>).detail;
      if (isValidTheme(detail)) {
        setThemeState(detail);
      }
    };
    window.addEventListener(CHANGE_EVENT, sync);
    return () => window.removeEventListener(CHANGE_EVENT, sync);
  }, []);

  useEffect(() => {
    if (theme !== 'auto' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('auto');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme]);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
    storeTheme(next);
  }, []);

  return [theme, setTheme] as const;
}
