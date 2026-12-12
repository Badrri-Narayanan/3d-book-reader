import type { Plugin } from 'vite';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Generates `sw.js` at build time with a precache list of every emitted asset (hashed JS,
 * CSS, WebAssembly, workers) plus the public files (icons, manifest). All URLs are
 * relative to the service worker, so the app works under any GitHub Pages subpath and
 * the worker's scope is limited to the app's directory. The cache name carries a build
 * hash: a new deploy installs side by side, then removes the old cache on activation.
 * User data lives in IndexedDB/localStorage and is never touched by updates.
 */
export function pwa(): Plugin {
  let publicDir = '';
  return {
    name: 'bookscape-pwa',
    apply: 'build',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle(_options, bundle) {
      const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [relative(publicDir, join(dir, f))]));
      const publicFiles = walk(publicDir).filter((f) => !f.startsWith('.') && f !== 'sw.js');
      const assets = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      // index.html is emitted by Vite's HTML plugin after this hook, so it is listed explicitly.
      const files = ['./', ...new Set(['index.html', ...assets, ...publicFiles])].map((f) => (f === './' ? f : `./${f.replace(/\\/g, '/')}`));
      let hash = 0;
      for (const f of files) for (let i = 0; i < f.length; i++) hash = (hash * 31 + f.charCodeAt(i)) | 0;
      const version = `${Date.now().toString(36)}-${(hash >>> 0).toString(36)}`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: serviceWorker(version, files) });
    },
  };
}

function serviceWorker(version: string, files: string[]): string {
  return `/* Bookscape 3D service worker — generated at build time. */
const VERSION = ${JSON.stringify(version)};
const APP_CACHE = 'bookscape-app-' + VERSION;
const RUNTIME_CACHE = 'bookscape-runtime-' + VERSION;
const FONT_CACHE = 'bookscape-fonts-v1';
const PRECACHE = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bookscape-') && k !== APP_CACHE && k !== RUNTIME_CACHE && k !== FONT_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The page asks a waiting worker to take over when the reader accepts an update.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

const SCOPE = new URL(self.registration.scope);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Google Fonts: serve from cache, refresh in the background.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        const refresh = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || refresh;
      }),
    );
    return;
  }

  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;

  // App navigations: network first (fresh deploys), cached shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(APP_CACHE).then((c) => c.put('./', copy)); return res; })
        .catch(() => caches.match('./', { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))),
    );
    return;
  }

  // Static assets: precached and content-hashed, so cache first is always correct.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy)); }
          return res;
        }),
    ),
  );
});
`;
}
