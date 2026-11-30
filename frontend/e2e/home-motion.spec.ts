import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/me', (route) => route.fulfill({
    status: 401, contentType: 'application/json',
    body: JSON.stringify({ code: 'UNAUTHENTICATED', message: 'Chưa đăng nhập.', requestId: 'campaign-home' }),
  }));
});

test('homepage Connect shows real product screens, working tabs and accessible reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto('/');
  const home = page.locator('.home');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('Hiểu sức khỏe. Gần người thân.');
  await expect(home).toHaveAttribute('data-motion-state', 'active');
  await expect(page.locator('.public-product__desktop img')).toBeVisible();
  const image = page.locator('.public-product__desktop');
  await page.locator('.public-product__desktop img').evaluate((node) => (node as HTMLImageElement).decode());
  const before = await image.evaluate((node) => getComputedStyle(node).transform);
  await page.evaluate(() => window.scrollTo(0, 450));
  await expect.poll(() => image.evaluate((node) => getComputedStyle(node).transform)).not.toBe(before);
  const tabs = page.getByRole('tab');
  await tabs.nth(1).click();
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#home-feature-panel img:not([hidden])')).toHaveAttribute('src', '/images/home/alerts.webp');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(home).toHaveAttribute('data-motion-state', 'reduced');
  expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  expect(errors).toEqual([]);
});

test('mobile Connect keeps CTA visible without scroll animation or horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.public-product__desktop img')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Tạo tài khoản', exact: true })).toBeVisible();
  await expect(page.locator('.home-hero__note')).toContainText('không thay thế cấp cứu');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});
