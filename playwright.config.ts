import { defineConfig } from '@playwright/test';

/**
 * Visual baseline harness for the UI redesign (see docs/ui-redesign/PLAN.md §7).
 *
 * Read-only: it logs in and visits pages, it never clicks actions that write data.
 * Run against a LOCAL database only. `npm run baseline` starts the dev server with
 * UPLOADTHING_TOKEN blanked so admin page visits can never upload a scheduled backup.
 */
export default defineConfig({
  testDir: './tests',
  testIgnore: ['**/integrity/**'],
  outputDir: './tests/visual/.results',
  timeout: 600_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.BASELINE_URL || 'http://localhost:3100',
    browserName: 'chromium',
    colorScheme: 'light',
    locale: 'en-US',
    timezoneId: 'Asia/Colombo',
  },
  webServer: process.env.BASELINE_URL
    ? undefined
    : {
        command: 'npx next dev -p 3100',
        url: 'http://localhost:3100/login',
        reuseExistingServer: true,
        timeout: 180_000,
        env: { UPLOADTHING_TOKEN: '', NEXT_TELEMETRY_DISABLED: '1' },
      },
});
