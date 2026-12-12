import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BookRecord, Bookmark } from '../types/book';
import type { BookReaderAdapter } from '../readers/interfaces/BookReaderAdapter';
import { createReader } from '../readers/createReader';
import { PageTextureCache } from '../readers/common/PageTexture';
import { PageTurnController } from '../three/book/PageTurnController';
import { gsapAnimator } from '../three/animation/PageTurnAnimation';
import { animateOpen } from '../three/animation/BookOpenAnimation';
import { animateClose } from '../three/animation/BookCloseAnimation';
import type { BookMotion } from '../three/animation/BookOpenAnimation';
import type { BookSession } from '../three/book/BookSession';
import { IndexedDbService } from '../services/storage/IndexedDbService';
import { useBookStore } from '../store/bookStore';
import { currentPageFor, locateAt, spreadPages, useReaderStore, type NavActions } from '../store/readerStore';
import { effectiveQuality, prefersReducedMotion, useSettingsStore } from '../store/settingsStore';
import { useThemeStore } from '../store/themeStore';
import { THEMES } from '../three/themes';
import { QUALITY_PRESETS, probeDevice } from '../utils/quality';
import { SAMPLE_BOOK } from '../services/book/sampleBook';
import { createId } from '../utils/id';
import { isAbortError } from '../utils/async';
import { pageToFrame } from '../readers/common/frames';

interface Internals {
  adapter: BookReaderAdapter;
  record: BookRecord;
  disposed: boolean;
}

/**
 * Owns everything for one open book: the document adapter, the texture cache, the
 * page-turn controller and persistence. Theme, layout and orientation changes don't touch
 * it, so they never lose the reading position or interrupt a page turn.
 */
export function useReaderSession(bookId: string) {
  const [session, setSession] = useState<BookSession | null>(null);
  const internals = useRef<Internals | null>(null);
  const store = useReaderStore;
  const typography = useSettingsStore((s) => s.typography);

  // ---- Persistence (debounced) ----
  const saveTimer = useRef(0);
  const scheduleSave = useCallback(() => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      const it = internals.current;
      if (!it || it.disposed) return;
      const s = store.getState();
      if (!s.pageCount) return;
      const page = currentPageFor(s.position, s.focus, s.layout, s.pageCount);
      void IndexedDbService.putProgress({ bookId, location: it.adapter.locationForPage(page), pageIndex: page, pageCount: s.pageCount, updatedAt: Date.now() }).catch((e) =>
        console.error('[Bookscape] Could not save reading progress', e),
      );
      const progress = s.pageCount > 1 ? page / (s.pageCount - 1) : 1;
      if (bookId !== SAMPLE_BOOK.id) void useBookStore.getState().updateBook(bookId, { progress, lastOpenedAt: Date.now() });
      else SAMPLE_BOOK.progress = progress;
    }, 350);
  }, [bookId, store]);

  // ---- Load ----
  useEffect(() => {
    const abort = new AbortController();
    let local: { adapter?: BookReaderAdapter; controller?: PageTurnController; textures?: PageTextureCache } = {};
    store.getState().reset();
    store.setState({ bookId, status: 'loading', loadProgress: 0, loadLabel: 'Opening book' });

    (async () => {
      const record = bookId === SAMPLE_BOOK.id ? SAMPLE_BOOK : await IndexedDbService.getBook(bookId);
      if (!record) throw new Error('This book is no longer in your library.');
      store.setState({ title: record.title });
      let data: ArrayBuffer = new ArrayBuffer(0);
      if (record.format !== 'sample') {
        const blob = await IndexedDbService.getFile(bookId);
        if (!blob) throw new Error('The book file is missing from browser storage. It may have been cleared — please import it again.');
        data = await blob.arrayBuffer();
      }
      const adapter = await createReader(record.format);
      local.adapter = adapter;
      const meta = await adapter.open(data, {
        signal: abort.signal,
        typography: useSettingsStore.getState().typography,
        onProgress: (f, label) => store.setState({ loadProgress: f, loadLabel: label ?? 'Loading' }),
      });
      if (abort.signal.aborted) return;
      const pageCount = meta.pageCount;
      const [saved, bookmarks] = await Promise.all([IndexedDbService.getProgress(bookId).catch(() => undefined), IndexedDbService.listBookmarks(bookId).catch(() => [] as Bookmark[])]);
      const startPage = saved ? adapter.pageForLocation(saved.location) : 0;
      const { position, focus } = locateAt(Math.max(0, Math.min(pageCount - 1, startPage)));

      const s = useSettingsStore.getState();
      const quality = QUALITY_PRESETS[effectiveQuality(s)];
      const maxTex = probeDevice().maxTextureSize;
      const theme = THEMES[useThemeStore.getState().theme];
      const controller = new PageTurnController({ leafCount: Math.ceil(pageCount / 2), position, animator: gsapAnimator, turnDuration: prefersReducedMotion(s.motion) ? 0.2 : theme.motion.turnDuration });
      controller.setEnabled(false);
      const textures = new PageTextureCache(adapter, {
        resolution: Math.min(maxTex, quality.pageTexture),
        maxEntries: quality.textureCache,
        anisotropy: 8,
        onUpdate: () => undefined,
        onError: (i) => store.setState({ error: `Page ${i + 1} could not be rendered.` }),
      });
      local = { adapter, controller, textures };
      // Debug handle for development only (stripped from production builds).
      if (import.meta.env.DEV) (window as unknown as { __bookscape?: unknown }).__bookscape = { controller, textures };
      internals.current = { adapter, record, disposed: false };

      controller.onCommit((e) => {
        store.setState({ position: e.to, ...(e.source !== 'jump' ? { focus: e.dir === 1 ? 'left' : 'right' } : {}) });
        scheduleSave();
      });

      const motion: BookMotion = { openness: 0, lift: 0 };
      const resolvedBookmarks = bookmarks.map((b) => ({ ...b, pageIndex: adapter.pageForLocation(b.location) }));
      store.setState({
        status: 'ready',
        reflowable: adapter.reflowable,
        rtl: Boolean(record.rtl),
        format: record.format,
        language: record.language ?? adapter.getLanguage?.(),
        pageCount,
        position,
        focus,
        toc: adapter.getToc(),
        bookmarks: resolvedBookmarks,
        loadProgress: 1,
      });
      setSession({
        controller,
        textures,
        motion,
        pageCount,
        aspect: adapter.getPageAspect(),
        meta: { title: record.title, author: record.author, coverDataUrl: record.coverDataUrl, coverColor: record.coverColor },
        links: adapter.getPageLinks
          ? async (index: number) => {
              const bookAspect = adapter.getPageAspect();
              const [links, pageAspect] = await Promise.all([adapter.getPageLinks!(index), adapter.getPageAspectAt?.(index) ?? bookAspect]);
              return links.map((l) => ({ ...l, rect: pageToFrame(l.rect, pageAspect, bookAspect) }));
            }
          : undefined,
      });
      if (record.format !== 'sample') void useBookStore.getState().updateBook(bookId, { lastOpenedAt: Date.now() });
    })().catch((e) => {
      if (abort.signal.aborted || isAbortError(e)) return;
      console.error('[Bookscape] Failed to open book', e);
      store.setState({ status: 'error', error: e instanceof Error ? e.message : String(e) });
    });

    return () => {
      abort.abort();
      window.clearTimeout(saveTimer.current);
      if (internals.current) internals.current.disposed = true;
      local.controller?.dispose();
      local.textures?.dispose();
      local.adapter?.destroy();
      internals.current = null;
      setSession(null);
      store.getState().reset();
    };
  }, [bookId, scheduleSave, store]);

  // ---- Navigation actions ----
  useEffect(() => {
    if (!session) return;
    const { controller, motion } = session;
    let opening = false;
    const controllerEmit = () => controller.notify();

    const open = () => {
      if (opening || store.getState().isOpen) return;
      opening = true;
      const theme = THEMES[useThemeStore.getState().theme];
      const reduced = prefersReducedMotion(useSettingsStore.getState().motion);
      const duration = reduced ? 0.01 : theme.motion.openDuration;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        opening = false;
        motion.openness = 1;
        motion.lift = 0;
        controller.setEnabled(true);
        store.setState({ isOpen: true });
        controllerEmit();
      };
      void animateOpen(motion, { duration, stylized: theme.motion.rise && !reduced, onUpdate: () => controllerEmit() }).then(finish);
      // Safety net: animation frames pause in background tabs; never leave the book
      // half-open with page turning locked.
      window.setTimeout(finish, duration * 1000 + 1200);
    };
    const isFlat = () => store.getState().view !== '3d';
    /** Jump without the 3D riffle (flat viewers, scroll sync). */
    const jump = (index: number) => {
      const s = store.getState();
      const clamped = Math.max(0, Math.min(s.pageCount - 1, index));
      const { position, focus } = locateAt(clamped);
      if (position !== controller.position || controller.isBusy) controller.reset(controller.leafCount, position);
      store.setState({ focus, position });
      scheduleSave();
    };
    const flatStep = (dir: 1 | -1) => {
      const s = store.getState();
      if (s.layout === 'double') {
        const pos = Math.max(0, Math.min(controller.leafCount, controller.position + dir));
        jump(pos === 0 ? 0 : 2 * pos - 1);
      } else jump(currentPageFor(s.position, s.focus, s.layout, s.pageCount) + dir);
    };

    const nav: NavActions = {
      open,
      close: async () => {
        controller.setEnabled(false);
        store.setState({ isOpen: false });
        const reduced = prefersReducedMotion(useSettingsStore.getState().motion);
        await animateClose(motion, { duration: reduced ? 0.01 : 0.9, onUpdate: controllerEmit });
      },
      next: () => {
        const s = store.getState();
        if (isFlat()) return flatStep(1);
        if (!s.isOpen) return open();
        if (s.layout === 'single' && s.focus === 'left' && spreadPages(controller.position, s.pageCount).right !== null && !controller.isBusy) {
          store.setState({ focus: 'right' });
          scheduleSave();
          return;
        }
        controller.turn(1);
      },
      prev: () => {
        const s = store.getState();
        if (isFlat()) return flatStep(-1);
        if (!s.isOpen) return;
        if (s.layout === 'single' && s.focus === 'right' && spreadPages(controller.position, s.pageCount).left !== null && !controller.isBusy) {
          store.setState({ focus: 'left' });
          scheduleSave();
          return;
        }
        controller.turn(-1);
      },
      syncTo: (index) => {
        const s = store.getState();
        if (currentPageFor(s.position, s.focus, s.layout, s.pageCount) !== index) jump(index);
      },
      goToPage: (index) => {
        if (isFlat()) return jump(index);
        const s = store.getState();
        const clamped = Math.max(0, Math.min(s.pageCount - 1, index));
        const { position, focus } = locateAt(clamped);
        if (position !== controller.position) controller.goTo(position);
        store.setState({ focus, position: controller.position });
        scheduleSave();
      },
    };
    store.setState({ nav });
    // Flat viewers have no cover to open; the 3D book opens its cover on (re)entry.
    const applyView = () => {
      if (isFlat()) {
        if (controller.isBusy) controller.reset(controller.leafCount, controller.position);
        controller.setEnabled(true);
        if (!store.getState().isOpen) store.setState({ isOpen: true });
      } else if (motion.openness < 0.99) {
        controller.setEnabled(false);
        store.setState({ isOpen: false });
        window.setTimeout(open, 450);
      }
    };
    applyView();
    const unsubView = store.subscribe((s, prev) => s.view !== prev.view && applyView());
    return () => {
      unsubView();
      store.setState({ nav: null });
    };
  }, [session, scheduleSave, store]);

  // Layout switches re-save (the "current page" definition depends on layout).
  useEffect(() => useReaderStore.subscribe((s, prev) => s.layout !== prev.layout && scheduleSave()), [scheduleSave]);

  // ---- Re-paginate reflowable books when typography changes ----
  const firstTypography = useRef(true);
  useEffect(() => {
    if (firstTypography.current) {
      firstTypography.current = false;
      return;
    }
    const it = internals.current;
    if (!session || !it || !it.adapter.reflowable || !it.adapter.setTypography) return;
    const s = store.getState();
    const anchor = it.adapter.locationForPage(currentPageFor(s.position, s.focus, s.layout, s.pageCount));
    const abort = new AbortController();
    store.setState({ repaginating: true });
    const timer = window.setTimeout(() => {
      void it.adapter
        .setTypography!(typography, { signal: abort.signal })
        .then((pageCount) => {
          if (abort.signal.aborted || it.disposed) return;
          const page = it.adapter.pageForLocation(anchor);
          const { position, focus } = locateAt(page);
          session.controller.reset(Math.ceil(pageCount / 2), position);
          session.textures.invalidateAll();
          const bookmarks = store.getState().bookmarks.map((b) => ({ ...b, pageIndex: it.adapter.pageForLocation(b.location) }));
          store.setState({ pageCount, position, focus, toc: it.adapter.getToc(), bookmarks, repaginating: false });
          setSession((prev) => (prev ? { ...prev, pageCount } : prev));
          scheduleSave();
        })
        .catch((e) => {
          if (!isAbortError(e)) {
            console.error('[Bookscape] Re-pagination failed', e);
            store.setState({ repaginating: false, error: 'Could not apply the new typography.' });
          }
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typography]);

  // ---- Bookmarks ----
  const toggleBookmark = useCallback(async () => {
    const it = internals.current;
    if (!it) return;
    const s = store.getState();
    const page = currentPageFor(s.position, s.focus, s.layout, s.pageCount);
    const visible = s.layout === 'double' ? Object.values(spreadPages(s.position, s.pageCount)).filter((p): p is number => p !== null) : [page];
    const existing = s.bookmarks.find((b) => visible.includes(b.pageIndex));
    if (existing) {
      await IndexedDbService.deleteBookmark(existing.id);
      store.setState({ bookmarks: s.bookmarks.filter((b) => b.id !== existing.id) });
      return;
    }
    const chapter = [...s.toc].reverse().find((t) => t.pageIndex <= page);
    const bm: Bookmark = { id: createId(), bookId, location: it.adapter.locationForPage(page), pageIndex: page, label: chapter ? `${chapter.label}` : `Page ${page + 1}`, createdAt: Date.now() };
    await IndexedDbService.putBookmark(bm);
    store.setState({ bookmarks: [...s.bookmarks, bm].sort((a, b) => a.pageIndex - b.pageIndex) });
  }, [bookId, store]);

  const removeBookmark = useCallback(
    async (id: string) => {
      await IndexedDbService.deleteBookmark(id);
      store.setState({ bookmarks: store.getState().bookmarks.filter((b) => b.id !== id) });
    },
    [store],
  );

  /** Direct page rendering, used by the flat (no-WebGL) fallback reader. */
  const renderPage = useCallback((index: number, width: number, height: number) => {
    const it = internals.current;
    return it ? it.adapter.renderPage(index, { width, height }) : Promise.reject(new Error('Book not open'));
  }, []);

  /** Page text with positions (search, read-aloud); null for image-only books. */
  const getPageText = useCallback(async (index: number) => {
    const it = internals.current;
    if (!it?.adapter.getPageText) return null;
    return it.adapter.getPageText(index);
  }, []);
  const hasText = useCallback(() => Boolean(internals.current?.adapter.getPageText), []);
  const getPageLinks = useCallback(async (index: number) => internals.current?.adapter.getPageLinks?.(index) ?? [], []);
  const getPageAspectAt = useMemo(
    () =>
      session && internals.current?.adapter.getPageAspectAt
        ? (index: number) => internals.current?.adapter.getPageAspectAt?.(index) ?? Promise.resolve(session.aspect)
        : undefined,
    [session],
  );

  return { session, toggleBookmark, removeBookmark, renderPage, getPageText, hasText, getPageLinks, getPageAspectAt };
}
