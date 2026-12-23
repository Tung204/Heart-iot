import { useAppTheme, type AppTheme } from '../lib/theme';

const OPTIONS: readonly { value: AppTheme; label: string }[] = [
  { value: 'auto', label: 'Tự động' },
  { value: 'light', label: 'Sáng' },
  { value: 'dark', label: 'Tối' },
];

/**
 * Bộ chọn chế độ hiển thị Sáng / Tối / Tự động trong menu tài khoản.
 * Dùng nhóm nút aria-pressed để dễ chạm (>=44px) và không đóng nhầm menu.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useAppTheme();

  return (
    <div className="theme-toggle" role="group" aria-label="Chế độ giao diện">
      <span className="theme-toggle__label">Giao diện</span>
      <div className="theme-toggle__options">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className="theme-toggle__option"
            aria-pressed={theme === option.value}
            onClick={() => setTheme(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
