import { lazy, Suspense, useCallback, useEffect, useMemo } from 'react';
import { useReaderSession } from '../../hooks/useReaderSession';
import { useViewport } from '../../hooks/useViewport';
import { useFullscreen } from '../../hooks/useFullscreen';
import { useAutoHide } from '../../hooks/useAutoHide';
import { spreadPages, useReaderStore } from '../../store/readerStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useThemeStore } from '../../store/themeStore';
import { decideLayout } from '../../utils/layout';
import { hasWebGL } from '../../utils/quality';
import { navigate } from '../../app/router';
import { TopBar } from '../reader-toolbar/TopBar';
import { BottomBar } from '../reader-toolbar/BottomBar';
import { ContentsPanel } from '../reader-toolbar/ContentsPanel';
import { SettingsPanel } from '../settings/SettingsPanel';
import { LoadingOverlay } from './LoadingOverlay';
import { FlatReader } from './FlatReader';
import { IconButton } from '../common/IconButton';
import { IconMinus, IconPlus, IconReset } from '../common/Icons';

// The WebGL scene (three.js, R3F, drei) is its own chunk; the bookshelf never downloads it.
const BookScene = lazy(() => import('../../three/scene/BookScene').then((m) => ({ default: m.BookScene })));

export function ReaderPage({ bookId }: { bookId: string }) {
  const { session, toggleBookmark, removeBookmark, renderPage } = useReaderSession(bookId);
  const vp = useViewport();
  const fs = useFullscreen();
  const layoutPref = useSettingsStore((s) => s.layout);
  const autoHide = useSettingsStore((s) => s.autoHideControls);
  const theme = useThemeStore((s) => s.theme);
  const isOpen = useReaderStore((s) => s.isOpen);
  const overlay = useReaderStore((s) => s.overlay);
  const chromeVisible = useReaderStore((s) => s.chromeVisible);
  const reflowable = useReaderStore((s) => s.reflowable);
  const setStore = useReaderStore((s) => s.set);
  const cameraCommand = useReaderStore((s) => s.cameraCommand);
  const webgl = useMemo(() => hasWebGL(), []);

  // Single page vs spread follows the real viewport (resize, rotation, fullscreen).
  const aspect = session?.aspect ?? 0.667;
  useEffect(() => {
    const layout = decideLayout(layoutPref, vp.width, vp.height, aspect);
    const s = useReaderStore.getState();
    if (layout === s.layout) return;
    if (layout === 'single') {
      // Keep showing the page that was "current" in the spread.
      const { left } = spreadPages(s.position, s.pageCount);
      setStore({ layout, focus: left !== null ? 'left' : 'right' });
    } else setStore({ layout });
  }, [layoutPref, vp.width, vp.height, aspect, setStore]);

  const setChrome = useCallback((v: boolean) => setStore({ chromeVisible: v }), [setStore]);
  useAutoHide((autoHide || fs.immersive) && isOpen && !overlay, setChrome);

  const back = useCallback(async () => {
    setStore({ overlay: null });
    await useReaderStore.getState().nav?.close().catch(() => undefined);
    navigate({ name: 'library' });
  }, [setStore]);

  // Keyboard navigation — an accessible alternative to dragging pages.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const s = useReaderStore.getState();
      if (s.overlay && e.key !== 'Escape') return;
      const nav = s.nav;
      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
          nav?.next();
          break;
        case 'ArrowLeft':
        case 'PageUp':
          nav?.prev();
          break;
        case ' ':
          if (e.shiftKey) nav?.prev();
          else nav?.next();
          break;
        case 'Home':
          nav?.goToPage(0);
          break;
        case 'End':
          nav?.goToPage(s.pageCount - 1);
          break;
        case 'b':
        case 'B':
          void toggleBookmark();
          break;
        case 't':
        case 'T':
          s.setOverlay('toc');
          break;
        case 'f':
        case 'F':
          void fs.toggle();
          break;
        case 'z':
          cameraCommand('zoomIn');
          break;
        case 'x':
          cameraCommand('zoomOut');
          break;
        case 'r':
        case 'R':
          cameraCommand('reset');
          break;
        case '?':
          s.setOverlay('settings');
          break;
        case 'Escape':
          if (s.overlay) s.setOverlay(null);
          else if (fs.focusMode) void fs.exit();
          return;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleBookmark, fs, cameraCommand]);

  // Toolbars are overlays; reserve a little vertical room so the book isn't hidden under them.
  const chrome = fs.immersive ? 0.04 : Math.min(0.22, 112 / Math.max(320, vp.height));
  const hidden = !chromeVisible;

  const compactExtras = (
    <div className="mb-2 flex items-center justify-center gap-2 border-b border-white/10 pb-3">
      <IconButton label="Zoom out" onClick={() => cameraCommand('zoomOut')}>
        <IconMinus />
      </IconButton>
      <IconButton label="Reset view" onClick={() => cameraCommand('reset')}>
        <IconReset />
      </IconButton>
      <IconButton label="Zoom in" onClick={() => cameraCommand('zoomIn')}>
        <IconPlus />
      </IconButton>
    </div>
  );

  return (
    <div className="reader-root" data-theme={theme} data-testid="reader">
      {session && webgl && (
        <Suspense fallback={null}>
          <BookScene session={session} chrome={chrome} />
        </Suspense>
      )}
      {session && !webgl && <FlatReader renderPage={renderPage} aspect={session.aspect} />}
      <TopBar hidden={hidden} onBack={back} fullscreen={fs} />
      <BottomBar hidden={hidden} onToggleBookmark={() => void toggleBookmark()} />
      <ContentsPanel onRemoveBookmark={(id) => void removeBookmark(id)} />
      <SettingsPanel reflowable={reflowable} compactExtras={overlay === 'menu' ? compactExtras : undefined} />
      <LoadingOverlay onBack={back} />
      {fs.error && (
        <p role="status" className="glass absolute bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-full px-4 py-2 text-xs">
          {fs.error}
        </p>
      )}
    </div>
  );
}
