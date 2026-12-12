import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { importFiles } from './helpers';

const dist = fileURLToPath(new URL('../../dist/', import.meta.url));
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };

/**
 * Serves the production build (already built by the Playwright web server) on a port this
 * test controls, so it can simulate a real outage by shutting the server down. Chromium's
 * emulated "offline" mode blocks module scripts even when a service worker would serve
 * them, so it can't be used to test offline module loading.
 */
async function serveDist(port: number): Promise<{ base: string; stop: () => Promise<void> }> {
  const server: Server = createServer(async (req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/bookscape-3d\//, '/');
    try {
      const file = join(dist, path.endsWith('/') ? `${path}index.html` : path);
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((r) => server.listen(port, r));
  return {
    base: `http://localhost:${port}/bookscape-3d/`,
    stop: () => new Promise<void>((r) => {
      server.close(() => r());
      server.closeAllConnections();
    }),
  };
}

test.describe('progressive web app', () => {
  test('has a valid manifest with installable icons under the subpath', async ({ page, request, baseURL }) => {
    await page.goto('./');
    const href = await page.locator('link[rel=manifest]').getAttribute('href');
    expect(href).toBe('./manifest.webmanifest');
    const manifest = await (await request.get(new URL(href!, baseURL).toString())).json();
    expect(manifest).toMatchObject({ name: 'Bookscape 3D', short_name: 'Bookscape', display: 'standalone', start_url: './', scope: './' });
    // Chrome resolves `id` against the site's origin, not the manifest's folder. A relative id such as "./"
    // would collide with every other app on the same GitHub Pages origin, so the id must be unique by name.
    expect(new URL(manifest.id, new URL(baseURL!).origin).pathname).toBe('/bookscape-3d');
    const sizes = manifest.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}:${i.purpose}`);
    expect(sizes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']));
    for (const icon of manifest.icons) expect((await request.get(new URL(icon.src, new URL(href!, baseURL)).toString())).ok()).toBe(true);
  });

  test('registers a scoped service worker and works with the server down, saved books included', async ({ page }) => {
    const srv = await serveDist(4199);
    try {
      await page.goto(srv.base);
      const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
      expect(scope).toBe(srv.base);
      await page.reload();
      await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
      await importFiles(page, ['small.pdf']);
      await expect(page.getByRole('button', { name: /Open Fixture Small PDF/ })).toBeVisible();
    } finally {
      await srv.stop();
    }
    // The site is now unreachable: everything must come from the cache and IndexedDB.
    await page.reload();
    await expect(page.getByRole('heading', { name: /Bookscape/ })).toBeVisible();
    await page.getByRole('button', { name: /Open Fixture Small PDF/ }).click();
    await expect(page.getByTestId('page-indicator')).toContainText('of 6');
    await page.goto(`${srv.base}#/read/sample`);
    await expect(page.getByTestId('page-indicator')).toContainText('of 16');
  });

  test('shows an offline indicator', async ({ page, context }) => {
    await page.goto('./');
    await context.setOffline(true);
    await expect(page.getByTestId('offline-indicator')).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByTestId('offline-indicator')).toHaveCount(0);
  });
});
