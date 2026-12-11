import { expect, test } from '@playwright/test';
import { waitForOpenBook } from './helpers';

const VIEWPORTS = [
  { name: 'small phone portrait', width: 360, height: 640 },
  { name: 'phone portrait', width: 390, height: 844 },
  { name: 'large phone portrait', width: 430, height: 932 },
  { name: 'phone landscape', width: 844, height: 390 },
  { name: 'tablet portrait', width: 768, height: 1024 },
  { name: 'tablet landscape', width: 1024, height: 768 },
  { name: 'laptop', width: 1366, height: 768 },
  { name: 'desktop', width: 1920, height: 1080 },
  { name: 'large desktop', width: 2560, height: 1440 },
];

for (const vp of VIEWPORTS) {
  test(`reader fits ${vp.name} (${vp.width}×${vp.height})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // Essential controls stay reachable and inside the viewport.
    for (const id of ['back-button', 'fullscreen-button', 'next-button', 'prev-button', 'page-slider']) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box, id).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 0.5);
      expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 0.5);
    }
    const canvas = page.locator('[data-testid=book-scene] canvas');
    const c = await canvas.boundingBox();
    expect(Math.round(c!.width)).toBe(vp.width);
    await page.screenshot({ path: `test-results/viewport-${vp.width}x${vp.height}.png` });
  });
}

test('orientation change mid-turn keeps the reading position', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('./#/read/sample');
  await waitForOpenBook(page);
  await page.getByTestId('next-button').click();
  await page.waitForTimeout(150); // mid-turn
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.waitForTimeout(1500);
  const text = await page.getByTestId('page-indicator').textContent();
  // Spread "2–3" in landscape becomes single page 2 in portrait — not page 1.
  expect(Number(/Page (\d+)/.exec(text ?? '')?.[1])).toBeGreaterThanOrEqual(2);
});

test('fullscreen toggles and exits', async ({ page }) => {
  await page.goto('./#/read/sample');
  await waitForOpenBook(page);
  await page.getByTestId('fullscreen-button').click();
  await expect(page.getByTestId('fullscreen-button')).toHaveAttribute('aria-label', 'Exit fullscreen');
  await page.getByTestId('fullscreen-button').click();
  await expect(page.getByTestId('fullscreen-button')).toHaveAttribute('aria-label', 'Fullscreen');
});
