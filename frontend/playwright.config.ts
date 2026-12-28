import { defineConfig, devices } from '@playwright/test';

/**
 * E2E smoke cho web. Wave 1: chưa chạy (API chưa đủ endpoint), chỉ khai báo cấu hình.
 * webServer tự bật `pnpm dev` (Vite, cổng 5173); không dùng trong test unit Vitest.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // Máy nhiều nhân mở 16 trình duyệt cùng lúc làm Vite dev phục vụ chậm và test hết giờ oan.
  workers: process.env.CI ? undefined : 5,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
