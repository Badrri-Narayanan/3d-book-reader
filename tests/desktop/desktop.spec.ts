import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixture, trackErrors, waitForOpenBook } from '../e2e/helpers';

const root = fileURLToPath(new URL('../../', import.meta.url));
// CI machines have no GPU; SwiftShader renders WebGL on the CPU, as in the browser tests.
const gpuArgs = process.env.CI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [];

// Software rendering logs its own warnings; they say nothing about the app.
const IGNORED_ERRORS = /WebGL|GPU stall|swiftshader/i;

let profile: string;
let app: ElectronApplication | undefined;

// Set to a packaged executable (for example release/linux-unpacked/bookscape-3d) to test the
// app as it ships, read from its archive; otherwise the shell runs from the working tree.
const packaged = process.env.BOOKSCAPE_DESKTOP_EXECUTABLE;

/** Starts the shell with a throwaway profile, so tests never touch a real library. */
async function launch(...files: string[]): Promise<Page> {
  app = await electron.launch({
    cwd: root,
    executablePath: packaged,
    args: [...(packaged ? [] : ['.']), ...gpuArgs, ...files],
    env: { ...process.env, BOOKSCAPE_USER_DATA: profile } as Record<string, string>,
  });
  return app.firstWindow();
}

/** Shelf cards for imported books; the built-in sample is always there. */
const importedBooks = (page: Page) => page.locator('[data-testid^="book-"]:not([data-testid="book-sample"])');

test.beforeEach(() => {
  profile = mkdtempSync(join(tmpdir(), 'bookscape-desktop-'));
});

test.afterEach(async () => {
  await app?.close();
  app = undefined;
  rmSync(profile, { recursive: true, force: true });
});

test.describe('desktop app', () => {
  test('starts on the bookshelf from its own origin, without the web install and offline machinery', async () => {
    const page = await launch();
    await expect(page.getByRole('heading', { name: /Bookscape/ })).toBeVisible();
    expect(page.url()).toBe('app://bookscape/');
    await expect(page.getByTestId('install-button')).toHaveCount(0);
    // The app:// scheme does not allow service workers at all, so the lookup itself may be refused.
    expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length, () => 0))).toBe(0);
    expect(await page.evaluate(() => typeof (window as unknown as { require?: unknown }).require)).toBe('undefined');
  });

  test('opens the sample book in 3D with its workers and assets', async () => {
    const page = await launch();
    const errors = trackErrors(page);
    await page.evaluate(() => (window.location.hash = '#/read/sample'));
    await waitForOpenBook(page);
    const indicator = page.getByTestId('page-indicator');
    const before = await indicator.textContent();
    await page.getByTestId('next-button').click();
    await expect(indicator).not.toHaveText(before ?? '');
    expect(errors.filter((e) => !IGNORED_ERRORS.test(e))).toEqual([]);
  });

  test('opens a book passed by the operating system and keeps it in the library', async () => {
    let page = await launch(fixture('small.pdf'));
    const errors = trackErrors(page);
    await waitForOpenBook(page);
    expect(page.url()).toMatch(/^app:\/\/bookscape\/#\/read\//);
    expect(errors.filter((e) => !IGNORED_ERRORS.test(e))).toEqual([]);
    await app!.close();

    // The same file again: the library survived the restart and the book is not imported twice.
    page = await launch(fixture('small.pdf'));
    await waitForOpenBook(page);
    await page.evaluate(() => (window.location.hash = '#/'));
    await expect(importedBooks(page)).toHaveCount(1);
  });

  test('imports an EPUB and two comics opened together and shows them on the shelf', async () => {
    const page = await launch(fixture('sample.epub'), fixture('manga.cbz'), fixture('comic.cbr'));
    // The CBR goes through the WebAssembly RAR decoder, loaded from the app's own origin.
    await expect(importedBooks(page)).toHaveCount(3);
    expect(page.url()).toBe('app://bookscape/#/');
  });

  test('sends web links to the browser instead of opening them in the app', async () => {
    const page = await launch();
    await app!.evaluate(({ shell }) => {
      const opened: string[] = [];
      (globalThis as unknown as { opened: string[] }).opened = opened;
      shell.openExternal = async (url: string) => void opened.push(url);
    });
    await page.evaluate(() => window.open('https://example.com/book', '_blank', 'noopener,noreferrer'));
    await expect.poll(() => app!.evaluate(() => (globalThis as unknown as { opened: string[] }).opened)).toEqual(['https://example.com/book']);
    expect(app!.windows()).toHaveLength(1);
  });
});
