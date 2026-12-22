// Chạy tại frontend: node e2e/home-taste-visual.mjs
// Chỉ đọc trang công khai; /me trả 401 cố định, không dùng dữ liệu/tài khoản thật.
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const base = process.env.HOME_PREVIEW_URL || 'http://localhost:5173';
const out = process.env.HOME_EVIDENCE_DIR || fileURLToPath(new URL('../../reports/qa/evidence/home-connect/', import.meta.url));
const conditions = [
  { name: 'desktop', width: 1440, height: 900, colorScheme: 'light' },
  { name: 'mobile', width: 390, height: 844, colorScheme: 'light' },
  { name: 'compact-large', width: 320, height: 640, colorScheme: 'light', large: true },
  { name: 'desktop-dark', width: 1440, height: 900, colorScheme: 'dark' },
  { name: 'mobile-dark', width: 390, height: 844, colorScheme: 'dark' },
  { name: 'reduced-motion', width: 1280, height: 720, colorScheme: 'light', reducedMotion: 'reduce' },
];
const results = [];
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
try {
  for (const condition of conditions) {
    const context = await browser.newContext({
      viewport: { width: condition.width, height: condition.height },
      colorScheme: condition.colorScheme,
      reducedMotion: condition.reducedMotion || 'no-preference',
    });
    if (condition.large) {
      await context.addInitScript(() => localStorage.setItem('an:text-size', 'large'));
    }
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.route('**/api/v1/me', (route) => route.fulfill({
      status: 401, contentType: 'application/json',
      body: JSON.stringify({ code: 'UNAUTHENTICATED', message: 'Chưa đăng nhập.', requestId: 'home-preview' }),
    }));
    await page.goto(base);
    await page.getByRole('link', { name: 'Tạo tài khoản', exact: true }).waitFor();
    await page.waitForFunction(() => document.querySelector('.home')?.dataset.motionState);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    // Chụp sau entrance thực tế; không dùng copy wrapper tĩnh để suy animation đã xong.
    await page.evaluate(async () => {
      await Promise.all(document.getAnimations().filter((animation) =>
        animation.effect?.getComputedTiming().iterations !== Infinity,
      ).map((animation) => animation.finished.catch(() => undefined)));
    });
    await expect(page.locator('.home-hero__title')).toHaveCSS('opacity', '1');
    await expect(page.locator('.home-hero__visual')).toHaveCSS('opacity', '1');
    const initial = await page.evaluate(() => {
      const note = document.querySelector('.home-hero__note');
      const cta = document.querySelector('a.home-hero__primary-action');
      return {
        noteBottom: note.getBoundingClientRect().bottom,
        ctaBottom: cta.getBoundingClientRect().bottom,
        overflow: document.documentElement.scrollWidth - innerWidth,
        headings: document.querySelectorAll('h1').length,
        themeBackground: getComputedStyle(document.querySelector('.home')).backgroundColor,
        reducedAnimations: document.getAnimations().filter((a) => a.playState === 'running').length,
      };
    });
    assert.equal(initial.overflow, 0, `${condition.name}: tràn ngang`);
    assert.equal(initial.headings, 1);
    assert(initial.noteBottom <= condition.height, `${condition.name}: giới hạn ngoài màn đầu`);
    assert(initial.ctaBottom < initial.noteBottom);
    if (condition.reducedMotion) assert.equal(initial.reducedAnimations, 0);
    await page.screenshot({ path: join(out, `${condition.name}.png`) });
    await expect(page.locator('.home-hero__title')).toHaveCSS('clip-path', 'none');
    await expect(page.locator('.home-hero__visual img')).toHaveCount(2);

    // Cuộn từng đoạn để các trigger ở phần dưới section cũng chạy thực tế.
    await page.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.7) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
    });
    for (const section of await page.locator('.home-reveal').all()) {
      await section.scrollIntoViewIfNeeded();
      await page.waitForFunction((element) => getComputedStyle(element).opacity === '1', await section.elementHandle());
    }
    await expect.poll(() => page.locator('.home-flow__list li').evaluateAll((items) =>
      items.every((item) => getComputedStyle(item).opacity === '1' && getComputedStyle(item).visibility !== 'hidden'),
    )).toBe(true);
    const explorer = page.locator('.home-explorer');
    await explorer.scrollIntoViewIfNeeded();
    const tabs = page.getByRole('tab');
    await tabs.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.nth(1)).toBeFocused();
    await page.locator('#home-feature-panel img:not([hidden])').evaluate((image) => image.decode());
    await page.keyboard.press('End');
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await page.locator('#home-feature-panel img:not([hidden])').evaluate((image) => image.decode());
    await page.keyboard.press('Home');
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    await page.locator('.home-questions summary').first().click();
    assert.equal(await page.locator('.home-questions details[open]').count(), 1);
    await page.locator('.home-footer').scrollIntoViewIfNeeded();
    await expect(page.locator('.home-footer__brand')).toBeInViewport();

    const images = await page.locator('img:not([hidden])').evaluateAll(async (images) => {
      await Promise.all(images.map((image) => image.decode()));
      return images.map((image) => ({ src: new URL(image.src).pathname, width: image.naturalWidth }));
    });
    assert(images.every((image) => image.width > 0));
    const nextTheme = condition.colorScheme === 'dark' ? 'light' : 'dark';
    await page.locator('.home-theme select').selectOption(nextTheme);
    // Đợi React commit cả khi reduced motion không tạo animation để đồng bộ.
    await expect(page.locator('.home')).toHaveAttribute('data-theme', nextTheme);
    const switched = await page.locator('.home').evaluate((element) => getComputedStyle(element).backgroundColor);
    assert.notEqual(switched, initial.themeBackground);
    await page.locator('.home-theme select').selectOption('auto');
    await expect(page.locator('.home')).toHaveAttribute('data-theme', 'auto');
    await page.evaluate(() => window.scrollTo(0, 0));
    // GSAP scrub dùng rAF, không thuộc document.getAnimations().
    await page.waitForTimeout(1100);
    // Đã cuộn/kiểm nội dung thật ở trên. Khi chụp toàn trang, yêu cầu browser
    // dựng cả phần ngoài viewport mà content-visibility:auto thường bỏ qua.
    // Không đổi opacity, transform hoặc trạng thái tương tác để làm giả reveal.
    await page.screenshot({
      path: join(out, `${condition.name}-full.png`), fullPage: true,
      style: '.home-reveal, .home-footer { content-visibility: visible !important; }',
    });
    assert.equal(errors.length, 0, errors.join('\n'));
    results.push({ condition, initial, images, keyboardTabs: 'pass', questions: 'pass', themeSwitch: 'pass', pageErrors: errors });
    await context.close();
  }
} finally {
  await browser.close();
}
await writeFile(join(out, 'checks.json'), JSON.stringify({ checkedAt: new Date().toISOString(), base, results }, null, 2) + '\n');
console.log(`Đạt ${results.length} điều kiện; ảnh và checks.json ở ${out}`);
