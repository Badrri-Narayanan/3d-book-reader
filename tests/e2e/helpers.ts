import { expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

/** Collect console errors so tests fail on silent rendering problems. */
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

export async function readerState(page: Page) {
  return page.evaluate(() => {
    const el = document.querySelector('[data-testid=page-indicator]');
    return el?.textContent ?? '';
  });
}

/** Wait until the book is open (cover animation finished) and controls are enabled. */
export async function waitForOpenBook(page: Page) {
  await expect(page.getByTestId('book-scene')).toBeVisible();
  await expect(page.getByTestId('loading-overlay')).toHaveCount(0);
  await expect(page.getByTestId('bookmark-button')).toBeEnabled({ timeout: 30_000 });
}

export async function importFiles(page: Page, names: string[]) {
  await page.getByTestId('file-input').first().setInputFiles(names.map(fixture));
}
