import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PageFrame, type PageSource } from './PageFrame';
import { frameWidth } from './layout';
import { frameAspectFor } from '../../readers/common/frames';
import { selectCurrentPage, useReaderStore } from '../../store/readerStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { BookFormat } from '../../types/book';

interface Props {
  src: PageSource;
  format: BookFormat;
  aspects: number[];
  insetTop: number;
  insetBottom: number;
}

const GAP = 14;

/**
 * Continuous vertical viewer, like a desktop PDF reader. Every page has a correctly sized
 * placeholder from the start (so the scrollbar is honest), but only pages near the
 * viewport render pixels and text — hundreds of pages scroll smoothly. The page at the
 * centre of the viewport is the "current page" for the indicator, progress and bookmarks.
 */
export function ScrollViewer({ src, format, aspects, insetTop, insetBottom }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [scrollTop, setScrollTop] = useState(0);
  const pageCount = useReaderStore((s) => s.pageCount);
  const current = useReaderStore(selectCurrentPage);
  const nav = useReaderStore((s) => s.nav);
  const zoomMode = useSettingsStore((s) => s.zoomMode);
  const zoom = useSettingsStore((s) => s.zoom);
  const isA4 = format === 'pdf';

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Layout: frame sizes and cumulative offsets for every page.
  const layout = useMemo(() => {
    const availW = Math.max(160, size.w - 32);
    const availH = Math.max(160, size.h - insetTop - insetBottom - 24);
    const frames = new Array(pageCount);
    const tops = new Array(pageCount);
    let y = insetTop + 12;
    let maxW = 0;
    for (let i = 0; i < pageCount; i++) {
      const fa = frameAspectFor(format, aspects[i] ?? src.bookAspect, src.bookAspect);
      // Fit width: every sheet spans the viewer (capped for very wide desktop windows).
      const w = zoomMode === 'width' ? Math.min(availW, 1400) : frameWidth({ zoomMode, zoom, availW, availH, frameAspect: fa, isA4, columns: 1, gap: 0 });
      const h = w / fa;
      frames[i] = { w, h, fa };
      tops[i] = y;
      y += h + GAP;
      maxW = Math.max(maxW, w);
    }
    return { frames, tops, total: y + insetBottom, maxW };
  }, [pageCount, aspects, format, src.bookAspect, size.w, size.h, zoomMode, zoom, insetTop, insetBottom, isA4]);

  /** Page whose area covers the viewport centre (binary search on offsets). */
  const pageAt = useCallback(
    (top: number) => {
      const mid = top + size.h / 2;
      let lo = 0;
      let hi = pageCount - 1;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (layout.tops[m] <= mid) lo = m;
        else hi = m - 1;
      }
      return lo;
    },
    [layout, pageCount, size.h],
  );

  // Scrolling updates the current page (without animating anything).
  const selfPage = useRef(-1);
  const raf = useRef(0);
  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const el = box.current;
      if (!el) return;
      setScrollTop(el.scrollTop);
      const p = pageAt(el.scrollTop);
      if (p !== selfPage.current) {
        selfPage.current = p;
        nav?.syncTo(p);
      }
    });
  };

  // External navigation (search, Go to, thumbnails, keys, read-aloud) scrolls to the page.
  useEffect(() => {
    const el = box.current;
    if (!el || !pageCount || current === selfPage.current) return;
    selfPage.current = current;
    const target = layout.tops[current] - insetTop - 8;
    const far = Math.abs(el.scrollTop - target) > size.h * 3;
    el.scrollTo({ top: target, behavior: far ? 'auto' : 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, layout.tops]);

  // Zoom/resize: keep the same page (and the same spot on it) under the viewport.
  const anchor = useRef<{ page: number; frac: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !anchor.current) return;
    const { page, frac } = anchor.current;
    el.scrollTop = layout.tops[page] + frac * layout.frames[page].h - insetTop;
    anchor.current = null;
  }, [layout, insetTop]);
  useEffect(() => {
    const el = box.current;
    if (!el || !pageCount) return;
    const p = pageAt(el.scrollTop);
    anchor.current = { page: p, frac: Math.max(0, (el.scrollTop + insetTop - layout.tops[p]) / Math.max(1, layout.frames[p].h)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomMode, zoom, size.w]);

  // Ctrl/⌘ + wheel (and trackpad pinch) zooms the document, like a browser.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const s = useSettingsStore.getState();
      const cur = s.zoomMode === 'custom' ? s.zoom : (layout.frames[current]?.w ?? 600) / (isA4 ? 794 : 600);
      s.update({ zoomMode: 'custom', zoom: Math.min(4, Math.max(0.25, cur * Math.exp(-e.deltaY * 0.01))) });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [layout, current, isA4]);

  const viewTop = scrollTop - size.h;
  const viewBottom = scrollTop + size.h * 2;

  return (
    <div ref={box} className="viewer-surface absolute inset-0 overflow-auto overscroll-contain" onScroll={onScroll} tabIndex={0} aria-label="Pages" data-testid="scroll-viewer" style={{ touchAction: 'pan-x pan-y pinch-zoom' }}>
      <div className="relative" style={{ height: layout.total, minWidth: layout.maxW + 32 }}>
        {layout.frames.map((f, i) => {
          const top = layout.tops[i];
          const near = top + f.h > viewTop && top < viewBottom;
          return (
            <div key={i} className="absolute left-1/2 -translate-x-1/2" style={{ top, width: f.w, height: f.h }}>
              {near ? <PageFrame src={src} index={i} width={f.w} height={f.h} frameAspect={f.fa} pageAspect={aspects[i] ?? src.bookAspect} active /> : <div className="h-full w-full rounded-[3px] bg-white/80" aria-hidden="true" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
