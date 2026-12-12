import { defineConfig, devices } from '@playwright/test';

// E2E runs against the *production* build served under a GitHub Pages-style subpath,
// so asset paths, the pdf.js worker and hash routing are verified exactly as deployed.
const PORT = 4173;
const BASE = '/bookscape-3d/';

export default defineConfig({
  testDir: 'tests/e2e',
  // The slowest test takes ~18 s locally and ~2.5× that on CI; a broken test fails at 60 s
  // rather than waiting out a longer limit (and again on retry).
  timeout: 60_000,
  expect: { timeout: 20_000 },
  // Lets CI shard individual tests (not whole files) evenly across machines. Tests still run
  // one at a time per machine: SwiftShader renders WebGL on the CPU, and parallel 3D pages
  // on one runner are slower and flakier, not faster.
  fullyParallel: true,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}${BASE}`,
    trace: 'retain-on-failure',
    // Headless Chromium renders WebGL through SwiftShader.
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx vite build --base=${BASE} && npx vite preview --port ${PORT} --strictPort --base=${BASE}`,
    url: `http://localhost:${PORT}${BASE}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
