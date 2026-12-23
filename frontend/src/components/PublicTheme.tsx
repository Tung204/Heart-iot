import { useAppTheme, type AppTheme } from '../lib/theme';

export type PublicTheme = AppTheme;

/** Dùng chung bộ theme toàn ứng dụng để trang công khai và /app đồng bộ. */
export function usePublicTheme() {
  return useAppTheme();
}

export function PublicThemeSelect({
  theme,
  onChange,
}: {
  theme: PublicTheme;
  onChange: (value: PublicTheme) => void;
}) {
  return (
    <label className="public-theme home-theme">
      <span>Giao diện</span>
      <select
        aria-label="Giao diện"
        value={theme}
        onChange={(event) => onChange(event.target.value as PublicTheme)}
      >
        <option value="auto">Tự động</option>
        <option value="light">Sáng</option>
        <option value="dark">Tối</option>
      </select>
    </label>
  );
}
