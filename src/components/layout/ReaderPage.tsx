import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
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
import { PagedViewer } from '../viewer/PagedViewer';
import { ScrollViewer } from '../viewer/ScrollViewer';
import { EdgeNav, ViewModeButton, ZoomBar } from '../viewer/ViewControls';
import type { PageSource } from '../viewer/PageFrame';
import type { BookFormat } from '../../types/book';
import { usePageAspects } from '../viewer/usePageAspects';
import { frameAspectFor } from '../../readers/common/frames';
import { resolveView, type ViewMode } from '../../store/settingsStore';
import { selectCurrentPage } from '../../store/readerStore';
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
  const { session, toggleBookmark, removeBookmark, renderPage, getPageText, hasText, getPageLinks, getPageAspectAt } = useReaderSession(bookId);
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
  const webgl = useMemo(() => hasWebGL(), []);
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

  // View mode: the 3D book or a conventional viewer (remembered; 'auto' picks per device).
  // Without WebGL the conventional single-page viewer is the fallback.
  const viewPref = useSettingsStore((s) => s.view);
  const resolved = resolveView(viewPref, vp.width, vp.height, vp.coarsePointer);
  const view: ViewMode = !webgl && resolved === '3d' ? 'single' : resolved;
  // A layout effect, so a key pressed right after switching views already sees the new view.
  useLayoutEffect(() => {
    if (useReaderStore.getState().view !== view) setStore({ view });
  }, [view, setStore]);

  // Single page vs spread follows the view and the real viewport (resize, rotation, fullscreen).
  const aspect = session?.aspect ?? 0.667;
  useEffect(() => {
    const layout = view === 'single' || view === 'scroll' ? 'single' : view === 'double' ? 'double' : decideLayout(layoutPref, vp.width, vp.height, aspect);
    const s = useReaderStore.getState();
    if (layout === s.layout) return;
    if (layout === 'single') {
      // Keep showing the page that was "current" in the spread.
      const { left } = spreadPages(s.position, s.pageCount);
      setStore({ layout, focus: left !== null ? 'left' : 'right' });
    } else setStore({ layout });
  }, [layoutPref, vp.width, vp.height, aspect, setStore, view]);

  const setChrome = useCallback((v: boolean) => setStore({ chromeVisible: v }), [setStore]);
  useAutoHide((autoHide || fs.immersive) && isOpen && !overlay, setChrome);

  const back = useCallback(async () => {
    setStore({ overlay: null });
    await useReaderStore.getState().nav?.close().catch(() => undefined);
    navigate({ name: 'library' });
  }, [setStore]);

  // Keyboard navigation — an accessible alternative to dragging pages.
  // The listener is registered once and calls the latest handler through a ref: a key press
  // that wakes the hidden controls re-renders this page mid-dispatch, and a listener that was
  // removed and re-added during that dispatch would never receive the press.
  const onKeyRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onKeyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    onKeyRef.current = (e: KeyboardEvent) => {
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
      // Ctrl/⌘ +, −, 0 zoom the conventional viewers instead of the whole browser page.
      if ((e.ctrlKey || e.metaKey) && s.view !== '3d' && ['=', '+', '-', '0'].includes(e.key)) {
        e.preventDefault();
        const st = useSettingsStore.getState();
        if (e.key === '0') st.update({ zoomMode: 'page' });
        else st.update({ zoomMode: 'custom', zoom: Math.min(4, Math.max(0.25, (st.zoomMode === 'custom' ? st.zoom : 1) * (e.key === '-' ? 1 / 1.2 : 1.2))) });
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
        case '1':
        case '2':
        case '3':
        case '4':
          useSettingsStore.getState().update({ view: (['3d', 'single', 'double', 'scroll'] as const)[Number(e.key) - 1] });
          break;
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
  });

  // Toolbars are overlays; reserve a little vertical room so the book isn't hidden under them.
  const chrome = fs.immersive ? 0.04 : Math.min(0.22, 112 / Math.max(320, vp.height));

  // Page source for the conventional viewers (shares the open document; nothing reloads).
  const format = (useReaderStore((s) => s.format) || 'pdf') as BookFormat;
  const zoomModeNow = useSettingsStore((s) => s.zoomMode);
  const typographyKey = JSON.stringify(useSettingsStore((s) => s.typography));
  const source = useMemo<PageSource | null>(
    () => (session ? { key: `${bookId}|${session.pageCount}|${typographyKey}`, bookAspect: session.aspect, render: renderPage, getText: getPageText, getLinks: getPageLinks } : null),
    [session, bookId, typographyKey, renderPage, getPageText, getPageLinks],
  );
  const aspects = usePageAspects(pageCount, session?.aspect ?? 0.7, format === 'pdf' ? getPageAspectAt : undefined);
  const currentPage = useReaderStore(selectCurrentPage);
  // Toolbars overlay the page; keep the page clear of them when they're visible.
  const insetTop = fs.immersive ? 8 : 64;
  const insetBottom = fs.immersive ? 8 : 76;
  // The zoom bar shows the effective scale relative to actual size in fit modes.
  const fitScale = useMemo(() => {
    if (!session) return 1;
    const fa = frameAspectFor(format, aspects[currentPage] ?? session.aspect, session.aspect);
    const isA4 = format === 'pdf';
    const actual = isA4 ? (fa > 1 ? 1123 : 794) : 600;
    const availW = vp.width - 32;
    const availH = vp.height - insetTop - insetBottom - 24;
    const cols = view === 'double' ? 2 : 1;
    const zm = zoomModeNow;
    const w = zm === 'width' ? (availW - 10 * (cols - 1)) / cols : zm === 'actual' ? actual : Math.min((availW - 10 * (cols - 1)) / cols, availH * fa);
    return w / actual;
  }, [session, format, aspects, currentPage, vp.width, vp.height, insetTop, insetBottom, view, zoomModeNow]);
  const hidden = !chromeVisible;

  return (
    <div className="reader-root" data-theme={theme} data-reading-mode={readingMode} data-testid="reader">
      {session && view === '3d' && (
        <Suspense fallback={null}>
          <BookScene session={session} chrome={chrome} />
        </Suspense>
      )}
      {session && source && (view === 'single' || view === 'double') && <PagedViewer src={source} format={format} aspects={aspects} columns={view === 'double' ? 2 : 1} insetTop={insetTop} insetBottom={insetBottom} />}
      {session && source && view === 'scroll' && <ScrollViewer src={source} format={format} aspects={aspects} insetTop={insetTop} insetBottom={insetBottom} />}
      {view !== 'scroll' && <EdgeNav hidden={hidden} coarse={vp.coarsePointer} />}
      {view !== '3d' && <ZoomBar hidden={hidden} currentScale={fitScale} />}
      <TopBar hidden={hidden} onBack={back} fullscreen={fs} viewButton={<ViewModeButton />} />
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
