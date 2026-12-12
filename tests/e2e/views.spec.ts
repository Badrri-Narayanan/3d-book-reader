import { expect, test, type Page } from '@playwright/test';
import { importFiles, trackErrors, waitForOpenBook } from './helpers';

const pageNumber = async (page: Page) => Number(/Page (\d+)/.exec((await page.getByTestId('page-indicator').textContent()) ?? '')?.[1]);
const wake = (page: Page) => page.mouse.move(30 + Math.random() * 10, 200);

async function openPdf(page: Page, file: string, name: RegExp) {
  await page.goto('./');
  await importFiles(page, [file]);
  await page.getByRole('button', { name }).click();
  await waitForOpenBook(page);
}

/** Opens Go to from the page indicator (the `g` shortcut is covered by the view-switching test). */
async function goTo(page: Page, n: number) {
  await wake(page);
  await page.getByTestId('goto-button').click();
  await page.getByTestId('goto-input').fill(String(n));
  await page.getByTestId('goto-input').press('Enter');
}

async function setView(page: Page, id: '3d' | 'single' | 'double' | 'scroll') {
  await wake(page);
  await page.getByTestId('view-button').click();
  await page.getByTestId(`viewmode-${id}`).click();
  const viewer = { '3d': 'book-scene', single: 'paged-viewer', double: 'paged-viewer', scroll: 'scroll-viewer' }[id];
  await expect(page.getByTestId(viewer)).toBeVisible();
}

test.describe('view modes', () => {
  test('switching between all four views keeps the reading position, and is remembered', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    await page.keyboard.press('g');
    await page.getByTestId('goto-input').fill('7');
    await page.getByTestId('goto-input').press('Enter');
    await expect.poll(() => pageNumber(page)).toBeGreaterThanOrEqual(6);
    for (const v of ['single', 'scroll', 'double', '3d', 'single'] as const) {
      await setView(page, v);
      await page.waitForTimeout(700);
      const n = await pageNumber(page);
      expect(n, `page after switching to ${v}`).toBeGreaterThanOrEqual(6);
      expect(n).toBeLessThanOrEqual(8);
    }
    await page.reload();
    await expect(page.getByTestId('paged-viewer')).toBeVisible();
    expect(errors.filter((e) => !/WebGL|GPU stall|swiftshader/i.test(e))).toEqual([]);
  });

  test('single and two-page views navigate with keys, buttons and clicks', async ({ page }) => {
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    await setView(page, 'single');
    const a = await pageNumber(page);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => pageNumber(page)).toBe(a + 1);
    await wake(page);
    await page.getByTestId('edge-right').click();
    await expect.poll(() => pageNumber(page)).toBe(a + 2);
    await page.getByTestId('edge-left').click();
    await expect.poll(() => pageNumber(page)).toBe(a + 1);
    await setView(page, 'double');
    await expect(page.locator('[data-testid=page-frame]')).toHaveCount(2);
    const b = await pageNumber(page);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => pageNumber(page)).toBe(b + 2);
  });
});

test.describe('continuous scroll and A4 sheets', () => {
  test('mixed page sizes sit on A4 sheets matching their orientation', async ({ page }) => {
    await openPdf(page, 'small.pdf', /Open Fixture Small PDF/);
    await setView(page, 'scroll');
    await expect(page.getByTestId('scroll-viewer')).toBeVisible();
    const ratio = async (i: number) => page.locator(`[data-testid=page-frame][data-page="${i}"]`).evaluate((el) => el.clientWidth / el.clientHeight);
    await expect(page.locator('[data-testid=page-frame][data-page="1"]')).toBeVisible();
    expect(await ratio(0)).toBeCloseTo(210 / 297, 2); // A4
    expect(await ratio(1)).toBeCloseTo(210 / 297, 2); // US Letter → A4 sheet, letterboxed
    await goTo(page, 4);
    await expect(page.locator('[data-testid=page-frame][data-page="3"]')).toBeVisible();
    expect(await ratio(3)).toBeCloseTo(297 / 210, 2); // landscape page → landscape A4
    await expect(page.locator('[data-testid=page-frame][data-page="5"]')).toBeAttached();
  });

  test('text can be selected and links work', async ({ page }) => {
    await openPdf(page, 'small.pdf', /Open Fixture Small PDF/);
    await setView(page, 'scroll');
    const first = page.locator('[data-testid=page-frame][data-page="0"]');
    await expect(first.locator('.text-layer span').first()).toBeAttached();
    const selected = await first.evaluate((el) => {
      const layer = el.querySelector('.text-layer')!;
      const range = document.createRange();
      range.selectNodeContents(layer.querySelector('span')!);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      return sel.toString();
    });
    expect(selected).toContain('Chapter One');
    await expect(first.locator('a.page-link')).toHaveAttribute('href', 'https://example.com/bookscape');
    await first.getByRole('button', { name: 'Go to page 3' }).click();
    await expect.poll(() => pageNumber(page)).toBe(3);
  });

  test('hundreds of pages scroll with lazy rendering', async ({ page }) => {
    await openPdf(page, 'large.pdf', /Open Fixture Large PDF/);
    await setView(page, 'scroll');
    await expect(page.getByTestId('scroll-viewer')).toBeVisible();
    // Only pages near the viewport are real frames; the rest are cheap placeholders.
    expect(await page.locator('[data-testid=page-frame]').count()).toBeLessThan(15);
    await goTo(page, 250);
    await expect.poll(() => pageNumber(page)).toBe(250);
    await expect(page.locator('[data-testid=page-frame][data-page="249"] canvas')).toHaveClass(/opacity-100/);
    await page.getByTestId('scroll-viewer').evaluate((el) => el.scrollBy(0, 4000));
    await expect.poll(() => pageNumber(page)).toBeGreaterThan(252);
  });

  test('zoom presets and steps change the page size', async ({ page }) => {
    await openPdf(page, 'small.pdf', /Open Fixture Small PDF/);
    await setView(page, 'scroll');
    const width = () => page.locator('[data-testid=page-frame][data-page="0"]').evaluate((el) => el.clientWidth);
    await wake(page);
    await page.getByTestId('zoom-mode').selectOption('actual');
    await expect.poll(width).toBe(794);
    await wake(page);
    await page.getByRole('button', { name: /Zoom in/ }).click();
    await expect(page.getByTestId('zoom-level')).toHaveText('110%');
    await wake(page);
    await page.getByTestId('zoom-mode').selectOption('width');
    await expect.poll(width).toBeGreaterThan(900);
  });
});
