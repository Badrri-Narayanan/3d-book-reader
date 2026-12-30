import { defineConfig } from '@playwright/test';

// Desktop tests drive the real Electron shell against the production build
// (`npm run test:desktop` builds dist/ and dist-electron/ first). There is no web server:
// the shell serves the bundle itself from its app:// origin.
export default defineConfig({
  testDir: 'tests/desktop',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-desktop' }]] : 'list',
});
