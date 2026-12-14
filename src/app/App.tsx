import { lazy, Suspense, useEffect } from 'react';
import { useRoute } from './router';
import { Bookshelf } from '../components/bookshelf/Bookshelf';
import { useBookStore } from '../store/bookStore';
import { useSettingsStore } from '../store/settingsStore';
import { detectQuality, probeDevice } from '../utils/quality';
import { OfflineIndicator, UpdateToast } from '../components/pwa/PwaUi';
import { useClockTime } from '../hooks/useClockTime';

// The reader (three.js, pdf.js, epub.js) loads on demand; the bookshelf stays light.
const ReaderPage = lazy(() => import('../components/layout/ReaderPage').then((m) => ({ default: m.ReaderPage })));

export function App() {
  const route = useRoute();
  const load = useBookStore((s) => s.load);
  const setDetectedQuality = useSettingsStore((s) => s.setDetectedQuality);
  useClockTime();

  useEffect(() => {
    void load();
    setDetectedQuality(detectQuality(probeDevice()));
  }, [load, setDetectedQuality]);

  // Reload the library when returning from the reader (progress/lastOpened changed).
  useEffect(() => {
    if (route.name === 'library') void load();
  }, [route.name, load]);

  return (
    <>
      {route.name === 'read' ? (
        <Suspense fallback={<div className="grid h-[100dvh] place-items-center text-sm opacity-60">Opening reader…</div>}>
          <ReaderPage key={route.bookId} bookId={route.bookId} />
        </Suspense>
      ) : (
        <Bookshelf />
      )}
      <OfflineIndicator />
      <UpdateToast />
    </>
  );
}
