import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const base = process.env.HEART_IOT_PREVIEW_URL || 'http://localhost:5173';
const output = resolve(process.env.HEART_IOT_VISUAL_DIR || 'test-results/song-nhip');
const owner = [process.env.HEART_IOT_OWNER_EMAIL, process.env.HEART_IOT_OWNER_PASSWORD];
const admin = [process.env.HEART_IOT_ADMIN_EMAIL, process.env.HEART_IOT_ADMIN_PASSWORD];
assert(owner.every(Boolean) && admin.every(Boolean), 'Cần hai tài khoản từ DB seed riêng cho preview.');
await mkdir(output, { recursive: true });

const browser = await chromium.launch();
const checks = [];
const errors = [];
const desktop = { width: 1440, height: 960 };
const mobile = { width: 390, height: 844 };
const isFull = new Set(['home', 'login', 'today', 'health', 'alert-detail', 'care', 'admin']);

async function openContext(theme = 'light', viewport = desktop, large = false) {
  const context = await browser.newContext({ viewport, colorScheme: theme, reducedMotion: 'reduce' });
  await context.addInitScript(({ theme, large }) => {
    localStorage.setItem('heart-iot:public-theme', theme);
    if (large) localStorage.setItem('an:text-size', 'large');
  }, { theme, large });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(String(error)));
  return page;
}

async function login(page, [email, password]) {
  const response = await page.request.post(`${base}/api/v1/auth/login`, {
    headers: { Origin: base },
    data: { email, password },
  });
  assert(response.ok(), `Seed login: HTTP ${response.status()}`);
}

async function capture(page, path, name, ready, suffix = 'light') {
  const response = await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' });
  assert(response?.ok(), `${path}: HTTP ${response?.status()}`);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  if (ready) await page.locator(ready).first().waitFor();
  if (name === 'care') await page.locator('#care-list-heading').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const result = await page.evaluate(() => ({
    h1: document.querySelectorAll('h1').length,
    overflow: document.documentElement.scrollWidth - innerWidth,
    theme: getComputedStyle(document.documentElement).colorScheme,
    heading: document.querySelector('h1')?.textContent?.trim(),
  }));
  checks.push({ path, variant: suffix, ...result });
  await page.screenshot({
    path: resolve(output, `${name}-${suffix}.jpg`),
    quality: 87, animations: 'disabled', fullPage: isFull.has(name),
  });
}

try {
  const guest = await openContext();
  await capture(guest, '/', 'home', '.home-hero__actions a');
  await capture(guest, '/login', 'login', '#login-email');
  await capture(guest, '/register', 'register', '.auth-form');
  await capture(guest, '/invite/duong-dan-khong-hop-le', 'invite', '.auth-panel');
  await capture(guest, '/duong-dan-khong-co', '404', '.not-found');

  const app = await openContext();
  await login(app, owner);
  await capture(app, '/app', 'today', '.today-ask__form');
  await capture(app, '/app/alerts', 'alerts', '.alerts-row');
  const alertHref = await app.locator('a[href^="/app/alerts/"]').first().getAttribute('href');
  assert(alertHref, 'Seed phải có cảnh báo.');
  await capture(app, alertHref, 'alert-detail', '.contact-primary a[href^="tel:"]');
  await capture(app, '/app/alerts?view=notifications', 'notifications', '.alerts-tabs');
  await capture(app, '/app/alerts?view=policy', 'alert-policy', '.alerts-tabs');
  await capture(app, '/app/overview', 'health', '.health-day');
  await capture(app, '/app/history', 'history', '.history-range');
  await capture(app, '/app/history/report', 'report', '.report-sheet');
  await capture(app, '/app/subjects', 'people', '.people-row');
  const shareHref = await app.locator('a[href$="/share"]').first().getAttribute('href');
  assert(shareHref, 'Hồ sơ seed phải có đường dẫn chia sẻ.');
  await capture(app, shareHref, 'share', '.people-page');
  await capture(app, '/app/care', 'care', '.care-item');
  await capture(app, '/app/devices', 'devices', '.people-page');
  await capture(app, '/app/tasks', 'tasks', '.people-page');
  await capture(app, '/app/settings', 'settings', '.settings-sections');
  await capture(app, '/app/studio', 'studio', '.studio-page');
  const studioId = process.env.HEART_IOT_STUDIO_ID;
  if (studioId) {
    assert.match(studioId, /^[a-f0-9-]{36}$/i);
    await capture(app, `/app/studio/${studioId}`, 'studio-detail', '.studio-workbench');
    await capture(app, `/app/studio/${studioId}/data`, 'studio-data', '.studio-preview');
  }
  await capture(app, '/app/duong-dan-khong-co', 'app-404', '.empty-state');

  const ops = await openContext();
  await login(ops, admin);
  await capture(ops, '/app/admin', 'admin', '.admin-overview');

  const smallGuest = await openContext('light', mobile);
  await capture(smallGuest, '/', 'home', '.home-hero__actions a', 'mobile');
  await capture(smallGuest, '/login', 'login', '#login-email', 'mobile');
  const small = await openContext('light', mobile);
  await login(small, owner);
  await capture(small, '/app', 'today', '.today-ask__form', 'mobile');
  await capture(small, '/app/subjects', 'people', '.people-row', 'mobile');
  await capture(small, '/app/settings', 'settings', '.settings-sections', 'mobile');
  await capture(small, alertHref, 'alert-detail', '.contact-primary a[href^="tel:"]', 'mobile');
  const call = await small.locator('.contact-primary a[href^="tel:"]').boundingBox();
  assert(call && call.y + call.height <= mobile.height - 64, 'Nút Gọi phải ở trong viewport đầu.');

  const large = await openContext('light', { width: 320, height: 720 }, true);
  await login(large, owner);
  await capture(large, '/app', 'today', '.today-ask__form', 'large');
  assert.equal(await large.locator('html').getAttribute('data-text-size'), 'large');
  await capture(large, '/app/overview', 'health', '.health-day', 'large');

  const darkHome = await openContext('dark');
  await capture(darkHome, '/', 'home', '.home-hero__actions a', 'dark');
  const dark = await openContext('dark');
  await login(dark, owner);
  await capture(dark, '/app', 'today', '.today-ask__form', 'dark');
  await capture(dark, '/app/overview', 'health', '.health-day', 'dark');
} finally {
  await writeFile(resolve(output, 'checks.json'), JSON.stringify({ checks, errors }, null, 2) + '\n');
  await browser.close();
}
assert.deepEqual(errors, [], 'Không có lỗi JavaScript.');
for (const row of checks) {
  assert.equal(row.h1, 1, `${row.path} ${row.variant}: số H1`);
  assert.equal(row.overflow, 0, `${row.path} ${row.variant}: tràn ngang`);
  assert.equal(row.theme, row.variant === 'dark' ? 'dark' : 'light', `${row.path} ${row.variant}: theme`);
}
console.log(`Đạt ${checks.length} ảnh và kiểm tra ở ${output}`);
