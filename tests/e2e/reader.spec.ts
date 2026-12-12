import { expect, test } from '@playwright/test';
import { importFiles, trackErrors, waitForOpenBook } from './helpers';

test.describe('library and reading', () => {
  test('sample book opens, turns pages, and restores progress after refresh', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('./');
    await expect(page.getByRole('heading', { name: /Bookscape/ })).toBeVisible();
    await page.getByTestId('book-sample').click();
    await expect(page).toHaveURL(/#\/read\/sample$/);
    await waitForOpenBook(page);
    const indicator = page.getByTestId('page-indicator');
    await expect(indicator).toContainText('of');
    const before = await indicator.textContent();
    await page.getByTestId('next-button').click();
    await expect(indicator).not.toHaveText(before ?? '');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(1500);
    const reached = await indicator.textContent();
    await page.reload();
    await waitForOpenBook(page);
    await expect(indicator).toHaveText(reached ?? '');
    expect(errors.filter((e) => !/WebGL|GPU stall|swiftshader/i.test(e))).toEqual([]);
  });

  test('imports a PDF, renders it, keeps bookmarks across refresh', async ({ page }) => {
    await page.goto('./');
    await importFiles(page, ['small.pdf']);
    const card = page.getByRole('button', { name: /Open Fixture Small PDF/ });
    await expect(card).toBeVisible();
    await card.click();
    await waitForOpenBook(page);
    await expect(page.getByTestId('page-indicator')).toContainText('of 6');
    await page.getByTestId('bookmark-button').click();
    await expect(page.getByTestId('bookmark-button')).toHaveAttribute('aria-pressed', 'true');
    // Chapters come from the PDF outline.
    await page.getByTestId('toc-button').click();
    await expect(page.getByTestId('contents-panel').getByText('Figures')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.reload();
    await waitForOpenBook(page);
    await expect(page.getByTestId('bookmark-button')).toHaveAttribute('aria-pressed', 'true');
  });

  test('imports an EPUB with metadata, cover and chapters', async ({ page }) => {
    await page.goto('./');
    await importFiles(page, ['sample.epub']);
    const card = page.getByRole('button', { name: /Open Fixture Reflowable Book by Ada Example/ });
    await expect(card).toBeVisible();
    await expect(card.locator('img')).toHaveCount(1); // cover extracted
    await card.click();
    await waitForOpenBook(page);
    await page.getByTestId('toc-button').click();
    const panel = page.getByTestId('contents-panel');
    await expect(panel.getByText('Chapter 2: Pictures')).toBeVisible();
    await panel.getByText('Chapter 3: Endings').click();
    await page.waitForTimeout(1500);
    const text = await page.getByTestId('page-indicator').textContent();
    expect(Number(/Page (\d+)/.exec(text ?? '')?.[1])).toBeGreaterThan(4);
  });

  test('rejects invalid and corrupted files with a useful message', async ({ page }) => {
    await page.goto('./');
    await importFiles(page, ['not-a-pdf.pdf', 'corrupt.epub']);
    const tray = page.getByTestId('import-tray');
    await expect(tray.getByText(/doesn't look like a valid PDF/)).toBeVisible();
    await expect(tray.getByText(/not a valid EPUB/)).toBeVisible();
  });

  test('theme switching keeps the reading position', async ({ page }) => {
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    await page.getByTestId('next-button').click();
    await page.waitForTimeout(1200);
    const indicator = page.getByTestId('page-indicator');
    const before = await indicator.textContent();
    await page.mouse.move(10, 10);
    await page.getByTestId('display-button').click();
    await page.getByTestId('theme-stylized').click();
    await page.waitForTimeout(800);
    await expect(indicator).toHaveText(before ?? '');
    await page.getByTestId('theme-realistic').click();
    await expect(indicator).toHaveText(before ?? '');
  });

  test('dragging the right page turns it', async ({ page }) => {
    await page.goto('./#/read/sample');
    await waitForOpenBook(page);
    const indicator = page.getByTestId('page-indicator');
    const before = await indicator.textContent();
    const box = (await page.getByTestId('book-scene').boundingBox())!;
    const y = box.y + box.height * 0.55;
    await page.mouse.move(box.x + box.width * 0.72, y);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + box.width * (0.72 - i * 0.05), y - i * 3);
    await page.mouse.up();
    await expect(indicator).not.toHaveText(before ?? '');
  });

  test('pdf.js worker and assets load from the subpath', async ({ page }) => {
    const failed: string[] = [];
    page.on('requestfailed', (r) => failed.push(r.url()));
    page.on('response', (r) => r.status() >= 400 && failed.push(`${r.status()} ${r.url()}`));
    await page.goto('./');
    await importFiles(page, ['landscape.pdf']);
    await page.getByRole('button', { name: /Open Fixture Slides/ }).click();
    await waitForOpenBook(page);
    expect(failed.filter((u) => !u.includes('fonts.g'))).toEqual([]);
    expect(page.url()).toContain('/bookscape-3d/#/read/');
  });
});
