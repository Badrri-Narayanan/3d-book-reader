import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, screen, session, shell, type MenuItemConstructorOptions } from 'electron';
import { randomUUID } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Desktop shell for Bookscape 3D. The renderer is the same production bundle that is
 * deployed to the web (`dist/`), served from a private `app://bookscape` origin rather than
 * file://, so module workers, WebAssembly streaming and IndexedDB behave as they do on https.
 *
 * The origin is where the library lives (IndexedDB and localStorage are keyed by it):
 * changing SCHEME or HOST would orphan every book a reader has imported.
 */
const SCHEME = 'app';
const HOST = 'bookscape';
const ORIGIN = `${SCHEME}://${HOST}`;
const OPEN_PREFIX = '/__open/';
const DIST = resolve(import.meta.dirname, '..', 'dist');
const DEV_URL = process.env.BOOKSCAPE_DEV_URL;
const APP_ORIGIN = DEV_URL ? new URL(DEV_URL).origin : ORIGIN;
const BOOK_EXTENSIONS = ['pdf', 'epub', 'cbz', 'cbr'];
const REPOSITORY_URL = 'https://github.com/Badrri-Narayanan/3d-book-reader';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

interface OpenedFile {
  name: string;
  size: number;
  url: string;
}

// The library is stored under this name in the operating system's per-user data folder.
// Unpackaged runs get their own folder, so development never touches a real library, and
// BOOKSCAPE_USER_DATA points automated tests at a throwaway one.
app.setName(app.isPackaged ? 'Bookscape 3D' : 'Bookscape 3D (development)');
app.setPath('userData', process.env.BOOKSCAPE_USER_DATA ? resolve(process.env.BOOKSCAPE_USER_DATA) : join(app.getPath('appData'), app.getName()));

protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true } }]);

let mainWindow: BrowserWindow | null = null;
let rendererReady = false;
const queuedPaths: string[] = [];
/** One-time tickets for files the reader chose to open; the renderer can read nothing else from disk. */
const openTickets = new Map<string, string>();

const isBookPath = (path: string): boolean => BOOK_EXTENSIONS.includes(extname(path).slice(1).toLowerCase());

function fileSize(path: string): number | null {
  try {
    const stats = statSync(path);
    return stats.isFile() ? stats.size : null;
  } catch {
    return null;
  }
}

/** Book files named on a command line: flags, the executable and the app directory are skipped. */
function bookPathsFromArgv(argv: string[], cwd: string): string[] {
  return argv.filter((arg) => !arg.startsWith('-') && isBookPath(arg)).map((arg) => resolve(cwd, arg));
}

function openPaths(paths: string[]): void {
  queuedPaths.push(...paths.filter(isBookPath));
  if (!queuedPaths.length) return;
  if (!mainWindow) {
    if (app.isReady()) createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
  flushQueuedPaths();
}

function flushQueuedPaths(): void {
  if (!mainWindow || !rendererReady || !queuedPaths.length) return;
  const files: OpenedFile[] = [];
  for (const path of queuedPaths.splice(0)) {
    const size = fileSize(path);
    if (size === null) continue;
    const ticket = randomUUID();
    openTickets.set(ticket, path);
    files.push({ name: basename(path), size, url: `${ORIGIN}${OPEN_PREFIX}${ticket}` });
  }
  if (files.length) mainWindow.webContents.send('bookscape:open-files', files);
}

async function serveApp(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.host !== HOST) return new Response(null, { status: 404 });

  if (url.pathname.startsWith(OPEN_PREFIX)) {
    const ticket = url.pathname.slice(OPEN_PREFIX.length);
    const path = openTickets.get(ticket);
    if (!path) return new Response(null, { status: 404 });
    openTickets.delete(ticket);
    const file = await net.fetch(pathToFileURL(path).toString());
    // In development the renderer is on the Vite server's origin, so the read is cross-origin.
    return new Response(file.body, { status: file.status, headers: { 'content-type': 'application/octet-stream', 'access-control-allow-origin': APP_ORIGIN } });
  }

  const relative = decodeURIComponent(url.pathname);
  const file = resolve(DIST, `.${relative.endsWith('/') ? `${relative}index.html` : relative}`);
  if (file !== DIST && !file.startsWith(DIST + sep)) return new Response(null, { status: 403 });
  try {
    return new Response(await readFile(file), { headers: { 'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream' } });
  } catch {
    return new Response(null, { status: 404 });
  }
}

interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  maximized?: boolean;
}

const windowStateFile = (): string => join(app.getPath('userData'), 'window-state.json');

function loadWindowState(): WindowState {
  const fallback: WindowState = { width: 1280, height: 860 };
  try {
    const saved = JSON.parse(readFileSync(windowStateFile(), 'utf8')) as WindowState;
    if (!(saved.width >= 360 && saved.height >= 480)) return fallback;
    // A window saved on a monitor that is no longer attached would open off screen.
    const visible =
      saved.x !== undefined &&
      saved.y !== undefined &&
      screen.getAllDisplays().some(({ workArea: a }) => saved.x! >= a.x - 40 && saved.y! >= a.y - 40 && saved.x! < a.x + a.width - 80 && saved.y! < a.y + a.height - 80);
    return visible ? saved : { width: saved.width, height: saved.height, maximized: saved.maximized };
  } catch {
    return fallback;
  }
}

function saveWindowState(window: BrowserWindow): void {
  try {
    writeFileSync(windowStateFile(), JSON.stringify({ ...window.getNormalBounds(), maximized: window.isMaximized() } satisfies WindowState));
  } catch {
    // Not being able to remember the window size is never worth interrupting quit.
  }
}

const isExternalUrl = (url: string): boolean => /^(https?|mailto):/i.test(url);

function createWindow(): void {
  const state = loadWindowState();
  const window = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 360,
    minHeight: 480,
    show: false,
    title: 'Bookscape 3D',
    backgroundColor: '#14110f',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  mainWindow = window;
  rendererReady = false;
  if (state.maximized) window.maximize();

  window.once('ready-to-show', () => window.show());
  window.on('close', () => saveWindowState(window));
  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null;
    rendererReady = false;
  });

  // Links inside books open in the reader's browser; the app window only ever shows the app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalUrl(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin === APP_ORIGIN) return;
    event.preventDefault();
    if (isExternalUrl(url)) void shell.openExternal(url);
  });
  // After a reload the new page announces itself again; until then, opened files wait in the queue.
  window.webContents.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) rendererReady = false;
  });

  void window.loadURL(DEV_URL ?? `${ORIGIN}/`);
}

async function chooseBooks(): Promise<void> {
  const options = { title: 'Open books', properties: ['openFile' as const, 'multiSelections' as const], filters: [{ name: 'Books', extensions: BOOK_EXTENSIONS }] };
  const result = mainWindow ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options);
  if (!result.canceled) openPaths(result.filePaths);
}

/**
 * The reader's own shortcuts (Ctrl/⌘ +, −, 0 for page zoom, Ctrl/⌘+F, Ctrl/⌘+G, F for
 * fullscreen) must reach the page, so the menu deliberately leaves the zoom roles out.
 */
function buildMenu(): Menu {
  const isMac = process.platform === 'darwin';
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' } as MenuItemConstructorOptions] : []),
    {
      label: 'File',
      submenu: [{ label: 'Open…', accelerator: 'CmdOrCtrl+O', click: () => void chooseBooks() }, { type: 'separator' }, isMac ? { role: 'close' } : { role: 'quit' }],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'togglefullscreen' }],
    },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [{ label: 'Bookscape 3D on GitHub', click: () => void shell.openExternal(REPOSITORY_URL) }],
    },
  ];
  return Menu.buildFromTemplate(template);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  queuedPaths.push(...bookPathsFromArgv(process.argv.slice(1), process.cwd()));

  // macOS delivers double-clicked files as events, possibly before the app is ready.
  app.on('open-file', (event, path) => {
    event.preventDefault();
    openPaths([path]);
  });

  // Windows and Linux start a second process for a double-clicked file; it hands over and exits.
  app.on('second-instance', (_event, argv, cwd) => {
    const paths = bookPathsFromArgv(argv.slice(1), cwd);
    if (paths.length) openPaths(paths);
    else if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    } else if (app.isReady()) createWindow();
  });

  ipcMain.on('bookscape:ready', (event) => {
    if (event.sender !== mainWindow?.webContents) return;
    rendererReady = true;
    flushQueuedPaths();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('activate', () => {
    if (!mainWindow) createWindow();
  });

  void app.whenReady().then(() => {
    protocol.handle(SCHEME, serveApp);
    // The app needs no device or location access; anything outside this list is refused.
    // Persistent storage keeps the library from being evicted when the disk runs low.
    const allowed = new Set(['fullscreen', 'pointerLock', 'clipboard-sanitized-write', 'persistent-storage']);
    session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) => callback(allowed.has(permission)));
    Menu.setApplicationMenu(buildMenu());
    createWindow();
  });
}
