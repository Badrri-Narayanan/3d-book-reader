import { expect, test, devices, type Page } from '@playwright/test';
import { waitForOpenBook } from './helpers';

// Real touch emulation (Pixel 7: touch events, mobile viewport, device scale factor).
test.use({ ...devices['Pixel 7'] });

const pageNumber = async (page: Page) => Number(/Page (\d+)/.exec((await page.getByTestId('page-indicator').textContent()) ?? '')?.[1]);

/** A real touch swipe through the Chrome DevTools protocol (fires touch + pointer events). */
async function swipe(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const cdp = await page.context().newCDPSession(page);
  const steps = 8;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

for (const orientation of ['portrait', 'landscape'] as const) {
  test(`3D book: taps and swipes turn pages on a phone (${orientation})`, async ({ page }) => {
    if (orientation === 'landscape') await page.setViewportSize({ width: 915, height: 412 });
    // Phones default to the single-page viewer; ask for the 3D book explicitly.
    await page.addInitScript(() => localStorage.setItem('bookscape:settings', JSON.stringify({ view: '3d' })));
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    const box = (await page.getByTestId('book-scene').boundingBox())!;
    const mid = { y: box.y + box.height / 2 };
    const start = await pageNumber(page);

    await page.touchscreen.tap(box.x + box.width * 0.85, mid.y);
    await expect.poll(() => pageNumber(page)).toBeGreaterThan(start);
    const afterTap = await pageNumber(page);

    await page.waitForTimeout(1100);
    await swipe(page, { x: box.x + box.width * 0.8, y: mid.y }, { x: box.x + box.width * 0.15, y: mid.y });
    await expect.poll(() => pageNumber(page)).toBeGreaterThan(afterTap);
    const afterSwipe = await pageNumber(page);

    await page.waitForTimeout(1100);
    await swipe(page, { x: box.x + box.width * 0.2, y: mid.y }, { x: box.x + box.width * 0.85, y: mid.y });
    await expect.poll(() => pageNumber(page)).toBeLessThan(afterSwipe);

    await page.waitForTimeout(1100);
    const beforeLeftTap = await pageNumber(page);
    await page.touchscreen.tap(box.x + box.width * 0.12, mid.y);
    await expect.poll(() => pageNumber(page)).toBeLessThan(beforeLeftTap);
  });
}

test('conventional viewer: defaults to single pages; tap zones and swipes turn pages', async ({ page }) => {
  await page.goto('./#/read/sample');
  await expect(page.getByTestId('paged-viewer')).toBeVisible();
  const box = (await page.getByTestId('paged-viewer').boundingBox())!;
  const y = box.y + box.height / 2;
  const a = await pageNumber(page);
  await page.touchscreen.tap(box.x + box.width * 0.9, y);
  await expect.poll(() => pageNumber(page)).toBe(a + 1);
  await page.touchscreen.tap(box.x + box.width * 0.1, y);
  await expect.poll(() => pageNumber(page)).toBe(a);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width * 0.8, y }] });
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + box.width * (0.8 - i * 0.1), y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => pageNumber(page)).toBe(a + 1);
  await expect(page.getByTestId('edge-right')).toBeVisible();
});
