// Kiểm bố cục và validation của hai trang tài khoản, dữ liệu tổng hợp/mocked API.
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const base = process.env.HOME_PREVIEW_URL || 'http://localhost:5173';
const out = process.env.PUBLIC_EVIDENCE_DIR || fileURLToPath(new URL('../../reports/qa/evidence/public-connect/', import.meta.url));
const conditions = [
  { name: 'desktop', width: 1440, height: 900, colorScheme: 'light' },
  { name: 'mobile', width: 390, height: 844, colorScheme: 'light' },
  { name: 'compact-large', width: 360, height: 740, colorScheme: 'light', large: true },
  { name: 'desktop-dark', width: 1440, height: 900, colorScheme: 'dark' },
  { name: 'mobile-dark', width: 390, height: 844, colorScheme: 'dark' },
  { name: 'reduced-motion', width: 1280, height: 720, colorScheme: 'light', reducedMotion: 'reduce' },
];
await mkdir(out, { recursive: true });
const results = [];
const browser = await chromium.launch();
try {
  for (const route of ['login', 'register']) {
    for (const condition of conditions) {
      const context = await browser.newContext({
        viewport: { width: condition.width, height: condition.height },
        colorScheme: condition.colorScheme, reducedMotion: condition.reducedMotion || 'no-preference',
      });
      if (condition.large) await context.addInitScript(() => localStorage.setItem('an:text-size', 'large'));
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.route('**/api/v1/me', (request) => request.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ code: 'UNAUTHENTICATED', message: 'Chưa đăng nhập.', requestId: 'public-connect' }) }));
      await page.goto(`${base}/${route}?next=%2Fapp%2Fsettings`);
      await expect(page.locator('.auth-form')).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.evaluate(async () => {
        await Promise.all(document.getAnimations().filter((animation) =>
          animation.effect?.getComputedTiming().iterations !== Infinity,
        ).map((animation) => animation.finished.catch(() => undefined)));
      });
      await expect.poll(() => page.locator('.auth-panel').evaluate((element) =>
        new DOMMatrixReadOnly(getComputedStyle(element).transform).isIdentity,
      )).toBe(true);
      const initial = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - innerWidth,
        submitBottom: document.querySelector('.auth-form button[type="submit"]').getBoundingClientRect().bottom,
        headings: document.querySelectorAll('h1').length,
        animationCount: document.getAnimations().filter((a) => a.playState === 'running').length,
      }));
      assert.equal(initial.overflow, 0, `${route}/${condition.name}: tràn ngang`);
      assert.equal(initial.headings, 1);
      assert(initial.submitBottom <= condition.height, `${route}/${condition.name}: nút submit ngoài màn đầu`);
      if (condition.reducedMotion) assert.equal(initial.animationCount, 0);
      if (condition.width >= 900) {
        await expect(page.locator('.auth-aside .public-product')).toBeVisible();
        await expect(page.locator('.auth-aside .public-product')).toHaveCSS('opacity', '1');
        await page.locator('.auth-aside img').evaluateAll((images) => Promise.all(images.map((img) => img.decode())));
      }
      await page.screenshot({ path: join(out, `${route}-${condition.name}.png`), fullPage: true });

      await page.locator('.auth-form button[type="submit"]').click();
      const first = page.locator(route === 'login' ? '#login-email' : '#register-name');
      await expect(first).toBeFocused();
      await expect(first).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator('.field__error').first()).toBeVisible();
      if (condition.name === 'mobile') await page.screenshot({ path: join(out, `${route}-errors.png`), fullPage: true });

      // Bộ chọn đồng bộ theme giữa hai trang, vẫn giữ tham số next nội bộ.
      await page.locator('.public-theme select').selectOption('dark');
      const switchLink = page.locator('.auth-switch a');
      await expect(switchLink).toHaveAttribute('href', `/${route === 'login' ? 'register' : 'login'}?next=%2Fapp%2Fsettings`);
      await switchLink.click();
      await expect(page.locator('.auth-editorial')).toHaveAttribute('data-theme', 'dark');
      await expect(page.locator('.public-theme select')).toHaveValue('dark');
      assert.deepEqual(errors, []);
      results.push({ route, condition, initial, fieldValidation: 'pass', focus: 'pass', themePersistence: 'pass', nextPreserved: 'pass', pageErrors: errors });
      await context.close();
    }
  }
} finally { await browser.close(); }
await writeFile(join(out, 'auth-checks.json'), JSON.stringify({ checkedAt: new Date().toISOString(), base, results }, null, 2) + '\n');
console.log(`Đạt ${results.length} điều kiện tài khoản; ảnh ở ${out}`);
