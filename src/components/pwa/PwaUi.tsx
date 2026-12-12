import { useEffect, useState } from 'react';
import { usePwaStore } from '../../store/pwaStore';
import { applyUpdate, installPlatform, promptInstall } from '../../services/pwa/pwa';
import { IconClose, IconUpload } from '../common/Icons';

const STEPS: Record<ReturnType<typeof installPlatform>, string[]> = {
  ios: ['Open this page in Safari.', 'Tap the Share button (the square with an arrow).', 'Choose “Add to Home Screen”, then “Add”.'],
  android: ['Open the browser menu (⋮).', 'Choose “Install app” or “Add to Home screen”.'],
  'safari-mac': ['In Safari, open the File menu (or the Share button).', 'Choose “Add to Dock…”.'],
  firefox: ['Firefox on desktop doesn’t install web apps yet.', 'Use Chrome, Edge or Safari to install, or keep using Bookscape in this tab — it still works offline after your first visit.'],
  chromium: ['Click the install icon at the right of the address bar, or open the browser menu.', 'Choose “Install Bookscape 3D…”.'],
  other: ['Look for “Install app” or “Add to Home Screen” in your browser’s menu.'],
};

/** Install button: the native prompt where supported, clear manual steps everywhere else. */
export function InstallButton() {
  const { installed, installEvent } = usePwaStore();
  const [help, setHelp] = useState(false);
  if (installed) return null;
  const platform = installPlatform();
  return (
    <>
      <button
        type="button"
        onClick={() => (installEvent ? void promptInstall() : setHelp(true))}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 px-4 text-sm hover:bg-white/5"
        data-testid="install-button"
      >
        <IconUpload className="rotate-180" width={18} height={18} />
        Install app
      </button>
      {help && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={() => setHelp(false)}>
          <div className="glass fade-up w-full max-w-sm rounded-3xl p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 id="install-title" className="font-display text-xl">
                Install Bookscape
              </h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setHelp(false)}>
                <IconClose />
              </button>
            </div>
            <p className="mt-2 text-sm opacity-80">Installed, Bookscape opens in its own window, works offline and keeps your books on this device.</p>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
              {STEPS[platform].map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </>
  );
}

/** “Update ready” toast — user data (books, progress) is never affected by updates. */
export function UpdateToast() {
  const updateReady = usePwaStore((s) => s.updateReady);
  const offlineReady = usePwaStore((s) => s.offlineReady);
  const [showOffline, setShowOffline] = useState(false);
  useEffect(() => {
    if (!offlineReady || localStorage.getItem('bookscape:offline-ready-shown')) return;
    localStorage.setItem('bookscape:offline-ready-shown', '1');
    setShowOffline(true);
    const t = window.setTimeout(() => setShowOffline(false), 6000);
    return () => window.clearTimeout(t);
  }, [offlineReady]);
  if (!updateReady && !showOffline) return null;
  return (
    <div role="status" className="glass fade-up fixed bottom-[calc(1rem+var(--safe-bottom))] left-1/2 z-[60] flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-full py-2 pr-2 pl-4 text-sm" data-testid="pwa-toast">
      {updateReady ? (
        <>
          <span>A new version of Bookscape is ready.</span>
          <button type="button" className="rounded-full bg-brass-400 px-3 py-1.5 font-medium text-ink-950" onClick={applyUpdate}>
            Reload
          </button>
        </>
      ) : (
        <>
          <span>Bookscape is ready to work offline.</span>
          <button type="button" className="icon-btn !min-h-8 !min-w-8" aria-label="Dismiss" onClick={() => setShowOffline(false)}>
            <IconClose width={14} height={14} />
          </button>
        </>
      )}
    </div>
  );
}

/** Small persistent pill while offline. */
export function OfflineIndicator() {
  const online = usePwaStore((s) => s.online);
  if (online) return null;
  return (
    <div role="status" className="pointer-events-none fixed top-[calc(4.25rem+var(--safe-top))] left-1/2 z-[60] -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-xs text-white shadow-lg" data-testid="offline-indicator">
      Offline — your saved books still work
    </div>
  );
}
