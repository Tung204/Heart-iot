import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeToggle } from './ThemeToggle';
import { applyInitialTheme } from '../lib/theme';

describe('ThemeToggle — chuyển đổi giao diện Sáng / Tối / Tự động', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = '#F6F7F9';
  });

  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('mặc định chọn Tự động và cập nhật data-theme + theme-color khi bấm Sáng/Tối', async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);

    const autoBtn = screen.getByRole('button', { name: 'Tự động' });
    const lightBtn = screen.getByRole('button', { name: 'Sáng' });
    const darkBtn = screen.getByRole('button', { name: 'Tối' });

    expect(autoBtn).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.getAttribute('data-theme')).toBe('auto');

    await user.click(darkBtn);
    expect(darkBtn).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem('heart-iot:theme')).toBe('dark');
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      '#0D1016',
    );

    await user.click(lightBtn);
    expect(lightBtn).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      '#F6F7F9',
    );
  });

  it('applyInitialTheme khôi phục lựa chọn legacy heart-iot:public-theme', () => {
    window.localStorage.setItem('heart-iot:public-theme', 'dark');
    applyInitialTheme();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});
