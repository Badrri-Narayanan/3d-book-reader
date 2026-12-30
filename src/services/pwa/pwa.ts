import { usePwaStore, type BeforeInstallPromptEvent } from '../../store/pwaStore';
import { useBookStore } from '../../store/bookStore';
import { isDesktop } from '../desktop/desktop';

let waiting: ServiceWorker | null = null;

/**
 * Service worker lifecycle, install prompt, connectivity and OS file launches.
 * The worker (sw.js, generated at build) is registered relative to the page, so its
 * scope is exactly the app's directory (e.g. /3d-book-reader/ on GitHub Pages).
 */
export function initPwa(): void {
  const store = usePwaStore.getState();

  window.addEventListener('online', () => store.set({ online: true }));
  window.addEventListener('offline', () => store.set({ online: false }));

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // show our own Install button instead of the mini-infobar
    store.set({ installEvent: e as BeforeInstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => store.set({ installed: true, installEvent: null }));
  matchMedia?.('(display-mode: standalone)').addEventListener?.('change', (e) => store.set({ installed: e.matches }));

  // Installed desktop apps can be the OS handler for PDF/EPUB/CBZ/CBR files.
  const launchQueue = (window as unknown as { launchQueue?: { setConsumer: (cb: (p: { files: FileSystemFileHandle[] }) => void) => void } }).launchQueue;
  launchQueue?.setConsumer(async ({ files }) => {
    if (!files?.length) return;
    const list = await Promise.all(files.map((h) => h.getFile()));
    void useBookStore.getState().importFiles(list);
  });

  // The desktop app ships its files inside the package, so there is nothing to cache or update.
  if (!import.meta.env.PROD || isDesktop() || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((reg) => {
        const track = (sw: ServiceWorker | null) => {
          if (!sw) return;
          sw.addEventListener('statechange', () => {
            if (sw.state !== 'installed') return;
            if (navigator.serviceWorker.controller) {
              // A new version is ready; existing books and progress are untouched.
              waiting = sw;
              store.set({ updateReady: true });
            } else store.set({ offlineReady: true });
          });
        };
        if (reg.waiting && navigator.serviceWorker.controller) {
          waiting = reg.waiting;
          store.set({ updateReady: true });
        }
        track(reg.installing);
        reg.addEventListener('updatefound', () => track(reg.installing));
        if (reg.active && !reg.installing) store.set({ offlineReady: true });
        // Check for new deploys when the app comes back to the foreground, and hourly.
        document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void reg.update().catch(() => undefined));
        window.setInterval(() => void reg.update().catch(() => undefined), 60 * 60 * 1000);
      })
      .catch((e) => console.warn('[Bookscape] Service worker registration failed — the app works, just not offline.', e));
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading || !waiting) return;
      reloading = true;
      window.location.reload();
    });
  });
}

export function applyUpdate(): void {
  waiting?.postMessage('SKIP_WAITING');
}

export async function promptInstall(): Promise<boolean> {
  const { installEvent, set } = usePwaStore.getState();
  if (!installEvent) return false;
  await installEvent.prompt();
  const { outcome } = await installEvent.userChoice;
  set({ installEvent: null, installed: outcome === 'accepted' });
  return outcome === 'accepted';
}

/** Rough platform detection, only to choose which manual install steps to show. */
export function installPlatform(): 'ios' | 'android' | 'safari-mac' | 'firefox' | 'chromium' | 'other' {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) return 'safari-mac';
  if (/Chrome|Chromium|Edg\//.test(ua)) return 'chromium';
  return 'other';
}
