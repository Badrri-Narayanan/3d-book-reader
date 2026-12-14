import { expect, test, type Page } from '@playwright/test';
import { importFiles, trackErrors, waitForOpenBook } from './helpers';

const pageNumber = async (page: Page) => Number(/Page (\d+)/.exec((await page.getByTestId('page-indicator').textContent()) ?? '')?.[1]);
const wake = (page: Page) => page.mouse.move(20 + Math.random() * 10, 300);

test.describe('comics', () => {
  test('CBZ manga opens right-to-left with natural page order', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('./');
    await importFiles(page, ['manga.cbz']);
    await page.getByRole('button', { name: /Open Fixture Manga #1 by Mika Test/ }).click();
    await waitForOpenBook(page);
    await expect(page.getByTestId('page-indicator')).toContainText('of 12');
    await expect(page.getByTestId('page-slider')).toHaveAttribute('dir', 'rtl');
    const before = await pageNumber(page);
    // In a right-to-left book the left arrow moves forward.
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => pageNumber(page)).toBeGreaterThan(before);
  });

  test('CBR opens and shows page thumbnails', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('./');
    await importFiles(page, ['comic.cbr']);
    await page.getByRole('button', { name: /Open Fixture Comic #1/ }).click();
    await waitForOpenBook(page);
    await expect(page.getByTestId('page-indicator')).toContainText('of 8');
    await wake(page);
    await page.getByTestId('thumbnails-button').click();
    const panel = page.getByTestId('thumbnails-panel');
    await expect(panel.locator('img').first()).toBeVisible();
    await panel.getByRole('button', { name: 'Page 6', exact: true }).click();
    await expect.poll(() => pageNumber(page)).toBeGreaterThanOrEqual(5);
    expect(errors.filter((e) => !/WebGL|GPU stall|swiftshader/i.test(e))).toEqual([]);
  });

  test('rejects a fake CBR', async ({ page }) => {
    await page.goto('./');
    await importFiles(page, ['not-a-comic.cbr']);
    await expect(page.getByTestId('import-tray').getByText(/doesn't look like a valid CBR/)).toBeVisible();
  });
});

test.describe('search and navigation', () => {
  test('finds text, highlights it and jumps to the match', async ({ page }) => {
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    await page.keyboard.press('Control+f');
    await page.getByTestId('search-input').fill('gutter');
    await expect(page.getByTestId('search-status')).toContainText('4 results');
    await page.getByTestId('search-result').first().click();
    await expect.poll(() => pageNumber(page)).toBe(6);
    await page.getByTestId('search-next').click();
    await expect(page.getByTestId('search-status')).toContainText('2 of 4');
  });

  test('Go to page jumps directly', async ({ page }) => {
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    await page.keyboard.press('g');
    await page.getByTestId('goto-input').fill('12');
    await page.getByTestId('goto-input').press('Enter');
    await expect.poll(() => pageNumber(page)).toBeGreaterThanOrEqual(11);
  });
});

test.describe('reading comfort', () => {
  test('reading modes and Night Light work, including in fullscreen', async ({ page }) => {
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    await wake(page);
    await page.getByTestId('display-button').click();
    await page.getByTestId('mode-night').click();
    await expect(page.getByTestId('reader')).toHaveAttribute('data-reading-mode', 'night');
    await page.getByTestId('night-light-toggle').check();
    await expect(page.getByTestId('night-light')).toBeAttached();
    await page.keyboard.press('Escape');
    await page.getByTestId('fullscreen-button').click();
    await expect(page.getByTestId('night-light')).toBeAttached();
    await expect(page.getByTestId('reader')).toHaveAttribute('data-reading-mode', 'night');
    await page.reload();
    await waitForOpenBook(page);
    await expect(page.getByTestId('reader')).toHaveAttribute('data-reading-mode', 'night');
  });

  test('camera viewpoints switch without errors', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    await wake(page);
    await page.getByTestId('display-button').click();
    for (const id of ['classic', 'top', 'desk', 'hand', 'closeup', 'side', 'scene', 'reading']) {
      await page.getByTestId(`view-${id}`).click();
      await expect(page.getByTestId(`view-${id}`)).toHaveAttribute('aria-checked', 'true');
      await page.waitForTimeout(300);
    }
    expect(errors.filter((e) => !/WebGL|GPU stall|swiftshader/i.test(e))).toEqual([]);
  });
});

test.describe('environments and sound', () => {
  test('previews, applies and remembers an environment; presets set the mood', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    await wake(page);
    await page.getByTestId('environment-button').click();
    await page.getByTestId('env-beach').click();
    await expect(page.getByText(/Previewing/)).toBeVisible();
    await page.getByTestId('environment-apply').click();
    await expect(page.getByTestId('environment-current')).toContainText('Beach');
    await page.getByTestId('preset-cozy').click();
    await expect(page.getByTestId('environment-current')).toContainText('Cozy Fireplace');
    await expect(page.getByTestId('reader')).toHaveAttribute('data-reading-mode', 'sepia');
    await page.getByTestId('audio-play').click();
    await expect(page.getByTestId('audio-pause')).toBeVisible();
    await expect(page.getByTestId('audio-layers')).toContainText('Crackling fire');
    await page.reload();
    await waitForOpenBook(page);
    await wake(page);
    await page.getByTestId('environment-button').click();
    await expect(page.getByTestId('environment-current')).toContainText('Cozy Fireplace');
    // Sound never restarts by itself after a reload (autoplay rules).
    await expect(page.getByTestId('audio-play')).toBeVisible();
    expect(errors.filter((e) => !/WebGL|GPU stall|swiftshader/i.test(e))).toEqual([]);
  });

  test('Auto follows the local clock, survives a reload and gives way to a manual pick', async ({ page }) => {
    const errors = trackErrors(page);
    await page.clock.install({ time: new Date(2026, 11, 14, 23, 0) });
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    await wake(page);
    await page.getByTestId('environment-button').click();
    await page.getByTestId('env-forest').dblclick();
    await page.getByTestId('time-auto').click();
    await expect(page.getByTestId('time-auto')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('environment-current')).toContainText('Forest · Night (auto)');

    // The scene changes at the next boundary without any input. fastForward jumps the clock
    // and fires each due timer once, like waking from sleep; runFor would replay 8 hours of
    // animation frames and time out on slower machines.
    await page.clock.fastForward('08:00:05');
    await expect(page.getByTestId('environment-current')).toContainText('Forest · Day (auto)');

    // Single-time scenes do not change; switching scene keeps Auto on.
    await page.getByTestId('env-desk').dblclick();
    await expect(page.getByTestId('environment-current')).toHaveText('Now: Walnut Desk');
    await page.getByTestId('env-lakeside').dblclick();
    await expect(page.getByTestId('environment-current')).toContainText('Lakeside · Day (auto)');

    await page.reload();
    await waitForOpenBook(page);
    await wake(page);
    await page.getByTestId('environment-button').click();
    await expect(page.getByTestId('environment-current')).toContainText('(auto)');

    await page.getByTestId('time-sunset').click();
    await expect(page.getByTestId('environment-current')).toContainText('Lakeside · Sunset');
    await expect(page.getByTestId('environment-current')).not.toContainText('(auto)');
    expect(errors.filter((e) => !/WebGL|GPU stall|swiftshader/i.test(e))).toEqual([]);
  });

  test('every environment renders without errors', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    await wake(page);
    await page.getByTestId('environment-button').click();
    const cards = page.locator('[data-testid^="env-"]').filter({ hasNot: page.locator('input') });
    const ids = await cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')).filter((x) => x && !['env-animations'].includes(x)));
    expect(ids.length).toBe(22);
    for (const id of ids) {
      await page.getByTestId(id!).dblclick();
      await page.waitForTimeout(250);
    }
    expect(errors.filter((e) => !/WebGL|GPU stall|swiftshader/i.test(e))).toEqual([]);
  });
});
