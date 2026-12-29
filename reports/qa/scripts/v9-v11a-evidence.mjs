/**
 * Script chụp bằng chứng preview 1280x800 & 390x844 và kiểm chứng thật trên
 * Chromium cho các tính năng V9.2, V10a, V10b (Service Worker + Web Push) và V11a.
 *
 * Cách chạy (khi API ở http://localhost:3000 đã seed + bật WEB_PUSH_ENABLED và
 * Vite preview/dev ở http://localhost:5173 đang chạy):
 *   node reports/qa/scripts/v9-v11a-evidence.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const requireFromWeb = createRequire(resolve('frontend/package.json'));
const { chromium } = requireFromWeb('@playwright/test');

const WEB = process.env.WEB_URL ?? 'http://localhost:5173';
const API = `${WEB}/api/v1`;
const OUT = resolve('reports/qa/evidence/v9-v11a-ui');
const OWNER = { email: 'ba-an@demo.heart-iot.local', password: 'demo-heart-iot-2026' };

const VIEWPORTS = [
  { name: '1280', width: 1280, height: 800 },
  { name: '390', width: 390, height: 844 },
];

mkdirSync(OUT, { recursive: true });

async function collectLayoutMetrics(page) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(100);
  return page.evaluate(() => {
    const doc = document.documentElement;
    const h1Count = document.querySelectorAll('h1').length;
    const overflowX = Math.max(0, doc.scrollWidth - doc.clientWidth);
    return { h1Count, overflowX, scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth };
  });
}

async function main() {
  const report = {
    at: new Date().toISOString(),
    web: WEB,
    browser: 'chromium',
    screens: [],
    serviceWorkerCheck: null,
  };

  let browser;
  try {
    browser = await chromium.launch({ channel: 'chromium' });
  } catch {
    browser = await chromium.launch();
  }
  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
        locale: 'vi-VN',
        timezoneId: 'Asia/Ho_Chi_Minh',
        permissions: ['notifications'],
      });
      await context.grantPermissions(['notifications'], { origin: WEB });

      const loginResp = await context.request.post(`${API}/auth/login`, {
        data: OWNER,
        headers: { Origin: WEB },
      });
      if (!loginResp.ok()) {
        throw new Error(`Đăng nhập chủ hồ sơ thất bại (${loginResp.status()}): ${await loginResp.text()}`);
      }

      const subjectsResp = await context.request.get(`${API}/subjects`);
      const subjectsJson = await subjectsResp.json();
      const subjectId = subjectsJson.items?.[0]?.id;
      if (!subjectId) throw new Error('Không tìm thấy hồ sơ demo nào sau khi seed.');

      const alertsResp = await context.request.get(`${API}/subjects/${subjectId}/alerts?state=open`);
      const alertsJson = await alertsResp.json();
      const alertId = alertsJson.items?.[0]?.id;

      const page = await context.newPage();
      const consoleErrors = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(String(err)));

      // 1) V9.2 — /app/care (xem trước cấu hình nháp chưa lưu)
      await page.goto(`${WEB}/app/care`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1, name: 'Nhắc chăm sóc' }).waitFor();
      const digestCard = page.locator('article', { hasText: 'Bản tin cuối ngày' });
      await digestCard.getByRole('checkbox', { name: 'Bật bản tin cuối ngày' }).click();
      await digestCard.getByRole('button', { name: 'Xem trước 7 ngày' }).click();
      await digestCard.getByRole('region', { name: 'Lịch kiểm tra 7 ngày tới' }).waitFor();
      const careMetrics = await collectLayoutMetrics(page);
      await page.screenshot({ path: resolve(OUT, `care-rules-preview-${vp.name}.png`), fullPage: true });
      report.screens.push({ screen: 'care-rules-preview', viewport: vp.name, ...careMetrics, consoleErrors: [...consoleErrors] });

      // 2) V10a — /app/alerts?view=policy (xem trước leo thang trước khi bật)
      consoleErrors.length = 0;
      await page.goto(`${WEB}/app/alerts?view=policy`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 2, name: /Nhắc lại cảnh báo/ }).waitFor();
      const policyCheckbox = page.getByRole('checkbox', { name: /Bật nhắc lại/ });
      if (!(await policyCheckbox.isChecked())) {
        await policyCheckbox.click();
      }
      await page.getByRole('button', { name: 'Xem trước chính sách' }).click();
      await page.getByRole('region', { name: 'Xem trước chính sách nhắc lại' }).waitFor();
      const policyMetrics = await collectLayoutMetrics(page);
      await page.screenshot({ path: resolve(OUT, `alert-policy-preview-${vp.name}.png`), fullPage: true });
      report.screens.push({ screen: 'alert-policy-preview', viewport: vp.name, ...policyMetrics, consoleErrors: [...consoleErrors] });

      // 3) V10a — /app/alerts/:id (chi tiết deliveries)
      if (alertId) {
        consoleErrors.length = 0;
        await page.goto(`${WEB}/app/alerts/${alertId}`, { waitUntil: 'networkidle' });
        await page.getByRole('heading', { level: 2, name: 'Người nhận cảnh báo' }).waitFor();
        const detailsToggle = page.locator('summary.alert-detail__deliveries-toggle').first();
        if (await detailsToggle.count()) {
          await detailsToggle.click();
        }
        const detailMetrics = await collectLayoutMetrics(page);
        await page.screenshot({ path: resolve(OUT, `alert-detail-deliveries-${vp.name}.png`), fullPage: true });
        report.screens.push({ screen: 'alert-detail-deliveries', viewport: vp.name, ...detailMetrics, consoleErrors: [...consoleErrors] });
      }

      // 4) V10b — /app/settings#notifications (cài đặt Web Push + kiểm SW thật trên Chromium)
      consoleErrors.length = 0;
      await page.goto(`${WEB}/app/settings#notifications`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Thông báo trình duyệt' }).waitFor();
      const settingsMetrics = await collectLayoutMetrics(page);
      await page.screenshot({ path: resolve(OUT, `settings-web-push-${vp.name}.png`), fullPage: true });
      report.screens.push({ screen: 'settings-web-push', viewport: vp.name, ...settingsMetrics, consoleErrors: [...consoleErrors] });

      if (vp.name === '1280') {
        // Kiểm Service Worker /sw.js đăng ký thật trên Chromium + thử PushManager / showNotification
        const swCheck = await page.evaluate(async () => {
          const supported =
            'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
          if (!supported) return { supported: false };
          const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
          await navigator.serviceWorker.ready;
          const activeScript = reg.active?.scriptURL ?? reg.installing?.scriptURL ?? null;
          let pushSubscribeResult = 'not_attempted';
          try {
            const prefResp = await fetch('/api/v1/me/notification-preferences');
            const prefs = await prefResp.json();
            if (prefs.webPushAvailable && prefs.webPushPublicKey) {
              const padding = '='.repeat((4 - (prefs.webPushPublicKey.length % 4)) % 4);
              const b64 = (prefs.webPushPublicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
              const raw = atob(b64);
              const key = new Uint8Array(raw.length);
              for (let i = 0; i < raw.length; i += 1) key[i] = raw.charCodeAt(i);
              const sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: key,
              });
              pushSubscribeResult = `subscribed:${new URL(sub.endpoint).host}`;
              await sub.unsubscribe();
            } else {
              pushSubscribeResult = 'server_flag_disabled';
            }
          } catch (err) {
            pushSubscribeResult = `error:${err instanceof Error ? err.name : String(err)}:${err instanceof Error ? err.message : ''}`;
          }
          // Thử gọi showNotification trực tiếp từ registration để kiểm quyền & API
          let showNotificationOk = false;
          try {
            await reg.showNotification('Kiểm thử Web Push cục bộ', {
              body: 'Thông báo thử nghiệm từ Service Worker /sw.js',
              tag: 'qa-local-check',
              data: { url: '/app/alerts' },
            });
            showNotificationOk = true;
          } catch {
            showNotificationOk = false;
          }
          return {
            supported,
            permission: Notification.permission,
            activeScript,
            pushSubscribeResult,
            showNotificationOk,
          };
        });
        report.serviceWorkerCheck = swCheck;
      }

      // 5) V11a — /app (tạo nháp lịch nhắc qua parser + mở ranh giới can/cannot)
      consoleErrors.length = 0;
      await page.goto(`${WEB}/app`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1, name: 'Hôm nay' }).waitFor();
      if (vp.name === '1280') {
        // Tạo 1 nháp thật qua nút gợi ý từ ô hỏi (chưa confirm để ảnh cho thấy bước xem trước!)
        await page.getByLabel(/^Câu hỏi/).fill('Nhắc tôi uống thuốc sáng lúc 8h hằng ngày');
        await page.getByRole('button', { name: 'Tạo nháp lịch nhắc từ câu này' }).click();
        await page.getByRole('region', { name: 'Nháp chờ xác nhận' }).waitFor();
      } else {
        // Viewport 390 tự khôi phục đúng nháp đang chờ từ GET /assistant/drafts!
        await page.getByRole('region', { name: 'Nháp chờ xác nhận' }).waitFor();
      }
      await page.getByText('Trợ lý có thể và không thể làm gì').click();
      await page.getByText('Không được phép tự thực hiện').waitFor();
      const assistantMetrics = await collectLayoutMetrics(page);
      await page.screenshot({ path: resolve(OUT, `assistant-draft-preview-${vp.name}.png`), fullPage: true });
      report.screens.push({ screen: 'assistant-draft-preview', viewport: vp.name, ...assistantMetrics, consoleErrors: [...consoleErrors] });

      // Dọn nháp demo sau khi chụp xong cả 2 viewport
      if (vp.name === '390') {
        const cancelBtns = page.getByRole('button', { name: 'Hủy nháp' });
        const count = await cancelBtns.count();
        for (let i = 0; i < count; i += 1) {
          await cancelBtns.first().click();
          await page.waitForTimeout(200);
        }
      }

      await context.close();
    }
  } finally {
    await browser.close();
  }

  writeFileSync(resolve(OUT, 'checks.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
