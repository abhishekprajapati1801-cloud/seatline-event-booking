import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    browserName: 'chromium',
    channel: process.env.SEATLINE_E2E_CHROME === '1' ? 'chrome' : undefined,
    viewport: { width: 1360, height: 960 },
    trace: 'retain-on-failure',
  },
});
