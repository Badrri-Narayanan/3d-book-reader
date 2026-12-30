// Renders the app icon (an open book with a brass spine) to PNGs at every size a PWA needs,
// plus the 1024 px sources electron-builder turns into .icns, .ico and Linux icons.
// Usage: node scripts/make-icons.mjs  (uses Playwright's Chromium; outputs to public/icons and build)
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const book = (scale) => `
  <g transform="translate(256 262) scale(${scale}) translate(-256 -262)">
    <path d="M256 150 C206 116 142 108 86 122 V372 C142 358 206 366 256 400 Z" fill="url(#pageL)"/>
    <path d="M256 150 C306 116 370 108 426 122 V372 C370 358 306 366 256 400 Z" fill="url(#pageR)"/>
    <g stroke="#b9a78a" stroke-width="6" stroke-linecap="round" fill="none" opacity="0.7">
      <path d="M118 176 C160 168 200 172 228 186"/><path d="M118 212 C160 204 200 208 228 222"/><path d="M118 248 C160 240 200 244 228 258"/><path d="M118 284 C160 276 196 280 222 292"/>
      <path d="M394 176 C352 168 312 172 284 186"/><path d="M394 212 C352 204 312 208 284 222"/><path d="M394 248 C352 240 312 244 284 258"/>
    </g>
    <path d="M256 150 V400" stroke="#d8b26a" stroke-width="9" stroke-linecap="round"/>
    <path d="M86 372 C142 358 206 366 256 400 C306 366 370 358 426 372 V388 C370 374 306 382 256 416 C206 382 142 374 86 388 Z" fill="#8a5a34"/>
  </g>`;
const tile = (maskable) => `${maskable ? '<rect width="512" height="512" fill="url(#bg)"/>' : '<rect x="16" y="16" width="480" height="480" rx="108" fill="url(#bg)"/>'}
  <circle cx="256" cy="240" r="200" fill="url(#glow)"/>
  ${book(maskable ? 0.72 : 0.9)}`;
const svg = (maskable, tileScale) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <radialGradient id="bg" cx="50%" cy="30%" r="80%"><stop offset="0" stop-color="#3a2a1f"/><stop offset="0.6" stop-color="#1d1612"/><stop offset="1" stop-color="#120d0a"/></radialGradient>
    <linearGradient id="pageL" x1="0" x2="1"><stop offset="0" stop-color="#efe3cb"/><stop offset="1" stop-color="#fbf6ec"/></linearGradient>
    <linearGradient id="pageR" x1="1" x2="0"><stop offset="0" stop-color="#e9dcc0"/><stop offset="1" stop-color="#fbf6ec"/></linearGradient>
    <radialGradient id="glow" cx="50%" cy="45%" r="45%"><stop offset="0" stop-color="#ffcf8a" stop-opacity="0.35"/><stop offset="1" stop-color="#ffcf8a" stop-opacity="0"/></radialGradient>
  </defs>
  ${tileScale ? `<g transform="translate(256 256) scale(${tileScale}) translate(-256 -256)">${tile(maskable)}</g>` : tile(maskable)}
</svg>`;

const outputs = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['maskable-512.png', 512, true],
  ['maskable-192.png', 192, true],
  ['apple-touch-icon.png', 180, true],
  ['favicon-32.png', 32, false],
  ['../../build/icon.png', 1024, false],
  // macOS draws no mask of its own: Apple's grid puts an 824 px tile on the 1024 px canvas.
  ['../../build/icon-mac.png', 1024, false, 824 / 960],
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
mkdirSync(new URL('../build/', import.meta.url), { recursive: true });
for (const [name, size, maskable, tileScale] of outputs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(maskable, tileScale).replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
  writeFileSync(new URL(`../public/icons/${name}`, import.meta.url), await page.screenshot({ omitBackground: !maskable, clip: { x: 0, y: 0, width: size, height: size } }));
}
writeFileSync(new URL('../public/icons/icon.svg', import.meta.url), svg(false));
await browser.close();
console.log('Icons written to public/icons and build');
