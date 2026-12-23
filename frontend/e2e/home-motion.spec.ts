import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/me', (route) => route.fulfill({
    status: 401, contentType: 'application/json',
    body: JSON.stringify({ code: 'UNAUTHENTICATED', message: 'Chưa đăng nhập.', requestId: 'preview-home' }),
  }));
});

test('ảnh ứng dụng tĩnh khi cuộn, tab có thể chọn bằng bàn phím và tôn trọng giảm chuyển động', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto('/');
  const heroImage = page.locator('.home-hero .public-product img');
  await expect(heroImage).toBeVisible();
  await expect.poll(() => heroImage.evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.evaluate(() => window.scrollTo(0, 450));
  await expect(heroImage).toHaveCSS('transform', 'none');
  const tabs = page.getByRole('tab');
  await tabs.nth(0).focus();
  await page.keyboard.press('ArrowDown');
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel').getByRole('img')).toHaveAttribute('src', '/images/home/alerts.webp');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('End');
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.home-explorer__description')).toHaveCSS('animation-name', 'none');
  await expect(heroImage).toHaveCSS('transform', 'none');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  expect(errors).toEqual([]);
});

test('màn nhỏ giữ hành động và giới hạn dễ thấy trước ảnh sản phẩm', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Đăng ký', exact: true })).toBeInViewport();
  const note = page.locator('.home-hero__note');
  await expect(note).toContainText('không thay thế cấp cứu');
  await expect(note).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.home-hero .public-product img')).toHaveCSS('transform', 'none');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});
