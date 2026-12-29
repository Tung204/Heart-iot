import { expect, test } from '@playwright/test';

// Đăng ký xong trên máy nhỏ bật chữ lớn: mã chỉ hiện một lần nên phải nằm trong màn.
test('máy nhỏ: mã khôi phục hiện trọn sau khi đăng ký', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem('an:text-size', 'large'));
  const user = {
    id: '0f1d2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b',
    email: 'con@example.com',
    displayName: 'Ngọc',
    role: 'user',
    status: 'active',
    createdAt: '2026-11-14T09:00:00.000Z',
  };
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    if (path === '/auth/register') {
      return route.fulfill({ json: { user, sessionExpiresAt: '2027-01-01T00:00:00.000Z' } });
    }
    if (path === '/me/recovery-code') {
      return route.fulfill({
        json: { code: '0123 4567 8901 2345 6789', createdAt: '2026-12-28T03:00:00.000Z' },
      });
    }
    return route.fulfill({
      status: 401,
      json: { code: 'UNAUTHENTICATED', message: 'Chưa đăng nhập.', requestId: 'e2e' },
    });
  });
  await page.goto('/register');
  await page.locator('#register-name').fill('Ngọc');
  await page.locator('#register-email').fill('con@example.com');
  await page.locator('#register-password').fill('mat-khau-du-dai');
  await page.locator('#register-confirm').fill('mat-khau-du-dai');
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();

  const code = page.getByText('0123 4567 8901 2345 6789');
  await expect(code).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Tôi đã cất mã' })).toBeVisible();
});
