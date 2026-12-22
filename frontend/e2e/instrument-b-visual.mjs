// Kiểm trực quan hướng B "Thiết bị" — chạy thủ công, không thuộc Playwright test suite.
// Yêu cầu: API cổng 3000 (DB đã seed) + Vite dev cổng 5173 (proxy /api → 3000),
// API chạy với WEB_ORIGIN=http://localhost:5173.
// Chạy từ frontend/: node e2e/instrument-b-visual.mjs
// Ghi ảnh + checks.json vào reports/qa/evidence/instrument-b/ (đổi bằng B_EVIDENCE_DIR).
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.B_PREVIEW_URL || 'http://localhost:5173';
const API = `${BASE}/api/v1`;
const OUT =
  process.env.B_EVIDENCE_DIR ||
  fileURLToPath(new URL('../../reports/qa/evidence/instrument-b/', import.meta.url));
// Tài khoản seed cục bộ (README), chỉ tồn tại trong DB demo tổng hợp.
const OWNER = { email: 'ba-an@demo.heart-iot.local', password: 'demo-heart-iot-2026' };
const LEGACY_FONT = /be-vietnam|newsreader/i;

mkdirSync(OUT, { recursive: true });
const screens = [];

async function login(context) {
  const response = await context.request.post(`${API}/auth/login`, {
    data: OWNER,
    headers: { Origin: BASE },
  });
  if (!response.ok()) {
    throw new Error(`Đăng nhập thất bại ${response.status()}: ${await response.text()}`);
  }
}

/** Mở trang, chờ H1 + font + chuyển động đếm số, chụp và đo. */
async function capture(context, { name, path, width, fullPage = false, settleMs = 1500 }) {
  const page = await context.newPage();
  await page.setViewportSize({ width, height: width >= 1024 ? 900 : 844 });
  const consoleErrors = [];
  const legacyFontRequests = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(String(error)));
  page.on('request', (request) => {
    if (LEGACY_FONT.test(request.url())) legacyFontRequests.push(request.url());
  });

  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
  await page.locator('h1').first().waitFor({ state: 'visible', timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(settleMs);

  const file = `${name}-${width}.png`;
  await page.screenshot({ path: join(OUT, file), fullPage });
  const metrics = await page.evaluate(() => ({
    url: location.pathname + location.search,
    h1Count: document.querySelectorAll('h1').length,
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    fontUi: document.fonts.check('16px "Space Grotesk Variable"'),
    fontMono: document.fonts.check('16px "JetBrains Mono Variable"'),
    bodyFont: getComputedStyle(document.body).fontFamily.split(',')[0].trim(),
  }));
  screens.push({ screen: name, viewport: width, file, ...metrics, legacyFontRequests, consoleErrors });
  return page;
}

const browser = await chromium.launch();
try {
  // Khách: ba trang công khai, sáng/tối theo lựa chọn lưu ở heart-iot:public-theme.
  for (const theme of ['light', 'dark']) {
    const guest = await browser.newContext({ deviceScaleFactor: 1 });
    await guest.addInitScript((value) => {
      window.localStorage.setItem('heart-iot:public-theme', value);
    }, theme);
    await (await capture(guest, { name: `home-${theme}`, path: '/', width: 1440, settleMs: 2500 })).close();
    if (theme === 'light') {
      await (await capture(guest, { name: 'home-light', path: '/', width: 390, settleMs: 2500 })).close();
      await (await capture(guest, { name: 'login-light', path: '/login', width: 1440 })).close();
    }
    await guest.close();
  }

  // Chủ hồ sơ: các màn chính sau đăng nhập.
  const owner = await browser.newContext({ deviceScaleFactor: 1 });
  await login(owner);
  for (const width of [1280, 390]) {
    const fullPage = width === 1280;
    await (await capture(owner, { name: 'today', path: '/app', width, fullPage })).close();
    await (await capture(owner, { name: 'overview', path: '/app/overview', width, fullPage })).close();
    const alerts = await capture(owner, { name: 'alerts', path: '/app/alerts', width, fullPage });
    if (width === 1280) {
      const href = await alerts
        .locator('a[href^="/app/alerts/"]')
        .first()
        .getAttribute('href')
        .catch(() => null);
      if (href) {
        await (await capture(owner, { name: 'alert-detail', path: href, width, fullPage })).close();
      }
      await (await capture(owner, { name: 'history', path: '/app/history', width, fullPage })).close();
    }
    await alerts.close();
  }
  await owner.close();
} finally {
  await browser.close();
}

const summary = {
  at: new Date().toISOString(),
  web: BASE,
  browser: 'chromium',
  screens,
  totals: {
    screens: screens.length,
    h1NotOne: screens.filter((item) => item.h1Count !== 1).length,
    overflowX: screens.filter((item) => item.overflowX > 0).length,
    fontNotLoaded: screens.filter((item) => !item.fontUi || !item.fontMono).length,
    legacyFontRequests: screens.reduce((sum, item) => sum + item.legacyFontRequests.length, 0),
    consoleErrors: screens.reduce((sum, item) => sum + item.consoleErrors.length, 0),
  },
};
writeFileSync(join(OUT, 'checks.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary.totals));
for (const item of screens) {
  console.log(
    `${item.screen}-${item.viewport}: h1=${item.h1Count} overflowX=${item.overflowX} ` +
      `font=${item.fontUi && item.fontMono} errors=${item.consoleErrors.length}`,
  );
}
