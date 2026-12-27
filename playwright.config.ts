import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4173);
const browser = process.env.E2E_BROWSER ?? 'webkit';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    ...devices['iPhone 16'],
    browserName: browser as 'webkit' | 'chromium' | 'firefox',
    baseURL: `http://127.0.0.1:${port}/korean_learning_website/`,
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/korean_learning_website/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
