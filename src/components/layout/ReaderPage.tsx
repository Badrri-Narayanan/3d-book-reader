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
import { SearchPanel } from '../reader-panels/SearchPanel';
import { GoToPanel } from '../reader-panels/GoToPanel';
import { ThumbnailsPanel } from '../reader-panels/ThumbnailsPanel';
import { DisplayPanel } from '../reader-panels/DisplayPanel';
import { SpeechMiniPlayer, SpeechPanel } from '../reader-panels/SpeechPanel';
import { MenuPanel } from '../reader-panels/MenuPanel';
import { EnvironmentPanel } from '../reader-panels/EnvironmentPanel';
import { NightLightOverlay } from '../reader-panels/NightLightOverlay';
import { useDocumentSearch } from '../../hooks/useDocumentSearch';
import { useReadAloud } from '../../hooks/useReadAloud';
import { useSearchStore } from '../../store/searchStore';
import { useSpeechStore } from '../../store/speechStore';
import { useReadingModeStore } from '../../store/readingModeStore';
import { VIEWPOINT_ORDER } from '../../three/scene/viewpoints';
import { useAudioStore } from '../../store/audioStore';

// The WebGL scene (three.js, R3F, drei) is its own chunk; the bookshelf never downloads it.
const BookScene = lazy(() => import('../../three/scene/BookScene').then((m) => ({ default: m.BookScene })));

export function ReaderPage({ bookId }: { bookId: string }) {
  const { session, toggleBookmark, removeBookmark, renderPage, getPageText, hasText } = useReaderSession(bookId);
  const pageCount = useReaderStore((s) => s.pageCount);
  const status = useReaderStore((s) => s.status);
  const readingMode = useReadingModeStore((s) => s.mode);
  useDocumentSearch(getPageText, hasText, pageCount);
  const reader = useReadAloud(getPageText);
  const textAvailable = status === 'ready' && hasText();
  // Ambient sound belongs to the reading session: it keeps playing across page turns and
  // fullscreen, and pauses when you go back to the bookshelf.
  useEffect(() => () => void useAudioStore.getState().pause(), []);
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
      const s = useReaderStore.getState();
      // Ctrl/Cmd+F opens the book search instead of the browser's (which can't see the 3D pages).
      if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F') && s.status === 'ready') {
        e.preventDefault();
        s.setOverlay('search');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'g' || e.key === 'G') && useSearchStore.getState().results.length) {
        e.preventDefault();
        if (e.shiftKey) useSearchStore.getState().prev();
        else useSearchStore.getState().next();
        return;
      }
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Non-modal panels (search, read aloud) keep page-turning keys working.
      if (s.overlay && s.overlay !== 'search' && s.overlay !== 'speech' && e.key !== 'Escape') return;
      const nav = s.nav;
      switch (e.key) {
        // Arrow keys follow the visual direction: in right-to-left books, ← moves forward.
        case 'ArrowRight':
          if (s.rtl) nav?.prev();
          else nav?.next();
          break;
        case 'ArrowLeft':
          if (s.rtl) nav?.next();
          else nav?.prev();
          break;
        case 'PageDown':
          nav?.next();
          break;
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
        case '/':
          s.setOverlay('search');
          break;
        case 'g':
        case 'G':
          s.setOverlay('goto');
          break;
        case 'p':
        case 'P':
          s.setOverlay('thumbnails');
          break;
        case 'd':
        case 'D':
          s.setOverlay('display');
          break;
        case 'e':
        case 'E':
          s.setOverlay('environment');
          break;
        case 'n':
        case 'N': {
          // Cycle reading modes: Day → Sepia → Night → Warm Night.
          const order = ['day', 'sepia', 'night', 'warm'] as const;
          const rm = useReadingModeStore.getState();
          rm.set({ mode: order[(order.indexOf(rm.mode) + 1) % order.length] });
          break;
        }
        case 'v':
        case 'V': {
          const st = useSettingsStore.getState();
          st.update({ viewpoint: VIEWPOINT_ORDER[(VIEWPOINT_ORDER.indexOf(st.viewpoint) + 1) % VIEWPOINT_ORDER.length] });
          break;
        }
        case 'l':
        case 'L': {
          const sp = useSpeechStore.getState().status;
          if (sp === 'playing') reader.pause();
          else if (sp === 'paused') reader.resume();
          else void reader.start();
          break;
        }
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
  }, [toggleBookmark, fs, cameraCommand, reader]);

  // Toolbars are overlays; reserve a little vertical room so the book isn't hidden under them.
  const chrome = fs.immersive ? 0.04 : Math.min(0.22, 112 / Math.max(320, vp.height));
  const hidden = !chromeVisible;

  return (
    <div className="reader-root" data-theme={theme} data-reading-mode={readingMode} data-testid="reader">
      {session && webgl && (
        <Suspense fallback={null}>
          <BookScene session={session} chrome={chrome} />
        </Suspense>
      )}
      {session && !webgl && <FlatReader renderPage={renderPage} aspect={session.aspect} />}
      <TopBar hidden={hidden} onBack={back} fullscreen={fs} />
      <BottomBar hidden={hidden} onToggleBookmark={() => void toggleBookmark()} />
      <ContentsPanel onRemoveBookmark={(id) => void removeBookmark(id)} />
      <SettingsPanel reflowable={reflowable} />
      <SearchPanel onReadFrom={reader && textAvailable ? (page, char) => void reader.start(page, char) : undefined} />
      <GoToPanel />
      {session && <ThumbnailsPanel render={renderPage} aspect={session.aspect} cacheKey={`${bookId}-${session.pageCount}`} />}
      <DisplayPanel />
      <SpeechPanel ctrl={reader} available={textAvailable} />
      <SpeechMiniPlayer ctrl={reader} hidden={hidden} />
      <EnvironmentPanel />
      <MenuPanel />
      <LoadingOverlay onBack={back} />
      <NightLightOverlay />
      {fs.error && (
        <p role="status" className="glass absolute bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-full px-4 py-2 text-xs">
          {fs.error}
        </p>
      )}
    </div>
  );
}
