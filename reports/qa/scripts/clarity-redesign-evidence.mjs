/**
 * Script chụp bằng chứng thiết kế lại An Nhiên Clarity (Apple Health × Linear Clarity):
 * - Với --refresh-showcase: chụp và xuất 7 ảnh WebP mới của giao diện /app/*
 *   vào frontend/public/images/home/ (overview, today, alerts, mobile-app + bản 650px).
 * - Mặc định: chụp bộ ảnh xem trước Light/Dark/Mobile/Chữ lớn cho toàn bộ trang công khai
 *   và /app/* tại reports/qa/evidence/clarity-redesign/ kèm checks.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const requireFromWeb = createRequire(resolve('frontend/package.json'));
const { chromium } = requireFromWeb('@playwright/test');

const WEB = process.env.WEB_URL ?? 'http://localhost:4197';
const API = `${WEB}/api/v1`;
const OUT = resolve('reports/qa/evidence/clarity-redesign');
const HOME_IMG_DIR = resolve('frontend/public/images/home');
const REFRESH_SHOWCASE = process.argv.includes('--refresh-showcase');

const OWNER = { email: 'ba-an@demo.heart-iot.local', password: 'demo-heart-iot-2026' };
const ADMIN = { email: 'admin@demo.heart-iot.local', password: 'demo-admin-2026' };

async function encodePngToWebp(page, pngBuffer, targetWidth, targetHeight) {
  const b64 = pngBuffer.toString('base64');
  const dataUrl = await page.evaluate(
    async ({ src, w, h }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${src}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL('image/webp', 0.9);
    },
    { src: b64, w: targetWidth, h: targetHeight },
  );
  const comma = dataUrl.indexOf(',');
  return Buffer.from(dataUrl.slice(comma + 1), 'base64');
}

async function prepAndMeasure(page) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(550);
  return page.evaluate(() => {
    const doc = document.documentElement;
    return {
      h1Count: document.querySelectorAll('h1').length,
      overflowX: Math.max(0, doc.scrollWidth - doc.clientWidth),
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      theme: doc.getAttribute('data-theme'),
    };
  });
}

async function refreshShowcaseImages(browser) {
  mkdirSync(HOME_IMG_DIR, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 1100, height: 800 },
    deviceScaleFactor: 2,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    colorScheme: 'light',
  });
  const loginResp = await context.request.post(`${API}/auth/login`, {
    data: OWNER,
    headers: { Origin: WEB },
  });
  if (!loginResp.ok()) throw new Error(`Login thất bại: ${loginResp.status()}`);

  const page = await context.newPage();
  const encoderPage = await context.newPage();
  await encoderPage.setContent('<!doctype html><title>encoder</title>');
  await page.bringToFront();

  const desktopShots = [
    { name: 'overview', url: `${WEB}/app/overview`, heading: 'Sức khỏe' },
    { name: 'today', url: `${WEB}/app`, heading: 'Hôm nay' },
    { name: 'alerts', url: `${WEB}/app/alerts`, heading: 'Cảnh báo' },
  ];

  async function waitForSettledUi(targetPage) {
    await targetPage.waitForTimeout(650);
    await targetPage.evaluate(async () => {
      const finite = document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
      await Promise.all(finite.map((a) => a.finished.catch(() => {})));
    });
  }

  for (const shot of desktopShots) {
    await page.bringToFront();
    await page.goto(shot.url, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { level: 1, name: shot.heading }).waitFor();
    await page.evaluate(() => {
      localStorage.setItem('heart-iot:theme', 'light');
      document.documentElement.setAttribute('data-theme', 'light');
      window.scrollTo(0, 0);
    });
    await waitForSettledUi(page);
    const png = await page.screenshot({ fullPage: false });
    const fullWebp = await encodePngToWebp(encoderPage, png, 1100, 800);
    const smallWebp = await encodePngToWebp(encoderPage, png, 650, 473);
    writeFileSync(resolve(HOME_IMG_DIR, `${shot.name}.webp`), fullWebp);
    writeFileSync(resolve(HOME_IMG_DIR, `${shot.name}-650.webp`), smallWebp);
  }

  // Mobile showcase image (390x844)
  await page.bringToFront();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { level: 1, name: 'Hôm nay' }).waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await waitForSettledUi(page);
  const mobPng = await page.screenshot({ fullPage: false });
  const mobWebp = await encodePngToWebp(encoderPage, mobPng, 390, 844);
  writeFileSync(resolve(HOME_IMG_DIR, 'mobile-app.webp'), mobWebp);

  await context.close();
  console.log('[showcase] Updated 7 WebP showcase images in frontend/public/images/home/');
}

async function captureEvidence(browser) {
  mkdirSync(OUT, { recursive: true });
  const report = {
    at: new Date().toISOString(),
    web: WEB,
    browser: 'chromium',
    screens: [],
  };

  async function runContext(opts, fn) {
    const context = await browser.newContext({
      viewport: { width: opts.width, height: opts.height },
      deviceScaleFactor: 1,
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
      colorScheme: opts.theme === 'dark' ? 'dark' : 'light',
    });
    if (opts.login) {
      const resp = await context.request.post(`${API}/auth/login`, {
        data: opts.login,
        headers: { Origin: WEB },
      });
      if (!resp.ok()) throw new Error(`Login thất bại: ${resp.status()}`);
    }
    const page = await context.newPage();
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    await page.addInitScript(
      ({ theme, large }) => {
        try {
          localStorage.setItem('heart-iot:theme', theme);
          localStorage.setItem('heart-iot:public-theme', theme);
          if (large) localStorage.setItem('an:text-size', 'large');
          else localStorage.removeItem('an:text-size');
        } catch {}
      },
      { theme: opts.theme, large: Boolean(opts.large) },
    );

    async function snap(fileName, url, waitHeading, fullPage = true) {
      consoleErrors.length = 0;
      await page.goto(url, { waitUntil: 'networkidle' });
      if (waitHeading) {
        await page.getByRole('heading', { level: 1, name: waitHeading }).waitFor();
      }
      if (fullPage && url === `${WEB}/`) {
        await page.evaluate(async () => {
          const step = Math.max(320, Math.floor(window.innerHeight * 0.65));
          const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          for (let y = 0; y <= maxY; y += step) {
            window.scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 90));
          }
          window.scrollTo(0, maxY);
          await new Promise((r) => setTimeout(r, 450));
          window.scrollTo(0, 0);
        });
        await page.waitForTimeout(350);
      }
      const metrics = await prepAndMeasure(page);
      await page.screenshot({ path: resolve(OUT, fileName), fullPage });
      report.screens.push({
        file: fileName,
        url: url.replace(WEB, ''),
        viewport: `${opts.width}x${opts.height}`,
        mode: opts.theme,
        largeText: Boolean(opts.large),
        ...metrics,
        consoleErrors: [...consoleErrors],
      });
    }

    try {
      await fn({ context, page, snap });
    } finally {
      await context.close();
    }
  }

  // 1) Public pages — Light 1440, Dark 1440, Mobile 390
  await runContext({ width: 1440, height: 900, theme: 'light' }, async ({ snap }) => {
    await snap('public-home-light-1440.png', `${WEB}/`, /Hiểu sức khỏe/);
    await snap('public-login-light-1440.png', `${WEB}/login`, 'Đăng nhập');
  });
  await runContext({ width: 1440, height: 900, theme: 'dark' }, async ({ snap }) => {
    await snap('public-home-dark-1440.png', `${WEB}/`, /Hiểu sức khỏe/);
    await snap('public-login-dark-1440.png', `${WEB}/login`, 'Đăng nhập');
  });
  await runContext({ width: 390, height: 844, theme: 'light' }, async ({ snap }) => {
    await snap('public-home-light-390.png', `${WEB}/`, /Hiểu sức khỏe/);
  });

  // 2) Core /app/* Owner — Light 1280, Dark 1280, Mobile 390 + Large Text 390
  for (const theme of ['light', 'dark']) {
    await runContext({ width: 1280, height: 800, theme, login: OWNER }, async ({ context, snap }) => {
      const subjectsJson = await (await context.request.get(`${API}/subjects`)).json();
      const subjectId = subjectsJson.items?.[0]?.id;
      const alertsJson = await (
        await context.request.get(`${API}/subjects/${subjectId}/alerts?state=open`)
      ).json();
      const alertId = alertsJson.items?.[0]?.id;

      await snap(`app-today-${theme}-1280.png`, `${WEB}/app`, 'Hôm nay');
      await snap(`app-health-${theme}-1280.png`, `${WEB}/app/overview`, 'Sức khỏe');
      await snap(`app-alerts-${theme}-1280.png`, `${WEB}/app/alerts`, 'Cảnh báo');
      if (alertId) {
        await snap(`app-alert-detail-${theme}-1280.png`, `${WEB}/app/alerts/${alertId}`);
      }
      await snap(`app-care-${theme}-1280.png`, `${WEB}/app/care`, 'Nhắc chăm sóc');
      await snap(`app-settings-${theme}-1280.png`, `${WEB}/app/settings`, 'Tài khoản');
      if (theme === 'light') {
        await snap(`app-subjects-${theme}-1280.png`, `${WEB}/app/subjects`, 'Người thân');
      }
    });
  }

  // Mobile 390 (Light + Dark) & Large Text 390
  await runContext({ width: 390, height: 844, theme: 'light', login: OWNER }, async ({ snap }) => {
    await snap('app-today-light-390.png', `${WEB}/app`, 'Hôm nay');
    await snap('app-health-light-390.png', `${WEB}/app/overview`, 'Sức khỏe');
  });
  await runContext({ width: 390, height: 844, theme: 'dark', login: OWNER }, async ({ snap }) => {
    await snap('app-today-dark-390.png', `${WEB}/app`, 'Hôm nay');
  });
  await runContext(
    { width: 390, height: 844, theme: 'light', large: true, login: OWNER },
    async ({ snap }) => {
      await snap('app-today-large-390.png', `${WEB}/app`, 'Hôm nay');
    },
  );

  // Admin Light & Dark 1280
  for (const theme of ['light', 'dark']) {
    await runContext({ width: 1280, height: 800, theme, login: ADMIN }, async ({ snap }) => {
      await snap(`app-admin-${theme}-1280.png`, `${WEB}/app/admin`, 'Quản trị');
    });
  }

  writeFileSync(resolve(OUT, 'checks.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

async function main() {
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chromium' });
  } catch {
    browser = await chromium.launch();
  }
  try {
    if (REFRESH_SHOWCASE) {
      await refreshShowcaseImages(browser);
    } else {
      await captureEvidence(browser);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
