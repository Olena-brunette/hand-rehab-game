import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  // Per-test budget. Several frame tests reload the unbundled dev server once per checked control (up to ~7 full page loads);
  // on WebKit under parallel load one load takes 1–2 s, which exhausted the 30 s default (seen as a timeout inside openReady).
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    // Recording a trace for every test took about half of the suite's time (T-916). A failure leaves the error, a screenshot and the
    // DOM (`domOnFailure` in e2e/fixtures.ts); for a full trace rerun that test with `--trace on`.
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'webkit-touch', use: { ...devices['iPhone 13'] } },
  ],
  webServer: [
    {
      command: 'npm run dev -- --port 5180 --strictPort',
      url: 'http://localhost:5180',
      reuseExistingServer: false,
    },
    {
      command: 'npm run preview -- --port 4180 --strictPort',
      url: 'http://localhost:4180',
      reuseExistingServer: false,
    },
  ],
});
