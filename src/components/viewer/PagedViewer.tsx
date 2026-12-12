import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PageFrame, type PageSource } from './PageFrame';
import { frameWidth } from './layout';
import { frameAspectFor } from '../../readers/common/frames';
import { currentPageFor, spreadPages, useReaderStore } from '../../store/readerStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { BookFormat } from '../../types/book';

interface Props {
  src: PageSource;
  format: BookFormat;
  aspects: number[];
  columns: 1 | 2;
  /** Vertical room kept clear for the toolbars (px). */
  insetTop: number;
  insetBottom: number;
}

const SWIPE_PX = 50;

/**
 * Conventional page-at-a-time viewer (one page, or a two-page spread). Swipe or use the
 * side tap zones to move; the page slides with your finger and settles with a short
 * transition so every turn has visible feedback. When zoomed in past the screen, it
 * scrolls/pans instead of swiping.
 */
export function PagedViewer({ src, format, aspects, columns, insetTop, insetBottom }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const position = useReaderStore((s) => s.position);
  const focus = useReaderStore((s) => s.focus);
  const pageCount = useReaderStore((s) => s.pageCount);
  const rtl = useReaderStore((s) => s.rtl);
  const nav = useReaderStore((s) => s.nav);
  const setStore = useReaderStore((s) => s.set);
  const zoomMode = useSettingsStore((s) => s.zoomMode);
  const zoom = useSettingsStore((s) => s.zoom);
  const [drag, setDrag] = useState(0);
  const [anim, setAnim] = useState<'' | 'in-left' | 'in-right'>('');
  const gesture = useRef<{ id: number; x: number; y: number; t: number; moved: boolean; horizontal: boolean | null } | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pages: (number | null)[] =
    columns === 2
      ? (() => {
          const { left, right } = spreadPages(position, pageCount);
          return rtl ? [right, left] : [left, right];
        })()
      : [currentPageFor(position, focus, 'single', pageCount)];
  const shown = pages.filter((p): p is number => p !== null);
  const isA4 = format === 'pdf';
  const bookAspect = src.bookAspect;
  const fa = (i: number) => frameAspectFor(format, aspects[i] ?? bookAspect, bookAspect);
  const availW = size.w - 24;
  const availH = size.h - insetTop - insetBottom - 16;
  const gap = 10;
  const fitCols: 1 | 2 = columns === 2 && shown.length === 2 ? 2 : 1;
  // Sheets in a spread share a height (fit page / actual / custom) or a width (fit width),
  // so mixed portrait and landscape pages line up without overflowing the screen.
  const sizeFor = (aspect: number) => {
    const fit = { zoomMode, zoom, availW, availH, isA4, columns: fitCols, gap };
    if (zoomMode === 'width') {
      const w = frameWidth({ ...fit, frameAspect: aspect });
      return { w, h: w / aspect };
    }
    const sharedH = Math.min(...shown.map((p) => frameWidth({ ...fit, frameAspect: fa(p) }) / fa(p)));
    return { w: sharedH * aspect, h: sharedH };
  };
  const totalW = shown.reduce((sum, p) => sum + sizeFor(fa(p)).w, 0) + gap * (shown.length - 1);
  const maxH = Math.max(...shown.map((p) => sizeFor(fa(p)).h), 0);
  const zoomedPastScreen = totalW > size.w + 1 || maxH > availH + 1;
  const w = shown.length ? sizeFor(fa(shown[0])).w : 0;

  // Slide-in feedback whenever the page changes.
  const lastKey = useRef(shown.join(','));
  useEffect(() => {
    const key = shown.join(',');
    if (key === lastKey.current) return;
    const forward = (shown[0] ?? 0) > (Number(lastKey.current.split(',')[0]) || 0);
    lastKey.current = key;
    setDrag(0);
    setAnim(forward !== rtl ? 'in-right' : 'in-left');
    const t = window.setTimeout(() => setAnim(''), 260);
    return () => window.clearTimeout(t);
  }, [shown, rtl]);

  const go = (forward: boolean) => (forward ? nav?.next() : nav?.prev());

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false, horizontal: null };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId || zoomedPastScreen) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (g.horizontal === null && Math.hypot(dx, dy) > 8) g.horizontal = Math.abs(dx) > Math.abs(dy) * 1.2;
    if (!g.horizontal) return;
    if (window.getSelection()?.toString()) return; // selecting text, not swiping
    g.moved = true;
    setDrag(dx);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    if (g.moved) {
      setDrag(0);
      const fast = Math.abs(dx) / Math.max(1, performance.now() - g.t) > 0.5;
      if (Math.abs(dx) > SWIPE_PX || (fast && Math.abs(dx) > 20)) go(dx < 0 !== rtl);
      return;
    }
    // Tap zones: outer thirds turn pages, the middle shows/hides the toolbars.
    const target = e.target as HTMLElement;
    if (target.closest('a, button') || window.getSelection()?.toString()) return;
    if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) return;
    const r = box.current!.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width;
    if (fx > 0.68) go(!rtl);
    else if (fx < 0.32) go(rtl);
    else setStore({ chromeVisible: !useReaderStore.getState().chromeVisible });
  };

  return (
    <div
      ref={box}
      className={`viewer-surface absolute inset-0 ${zoomedPastScreen ? 'overflow-auto' : 'overflow-hidden'}`}
      style={{ touchAction: zoomedPastScreen ? 'pan-x pan-y pinch-zoom' : 'pan-y pinch-zoom', paddingTop: insetTop, paddingBottom: insetBottom }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        gesture.current = null;
        setDrag(0);
      }}
      data-testid="paged-viewer"
    >
      <div
        className={`flex min-h-full items-center justify-center gap-[10px] p-3 ${anim ? `page-anim-${anim}` : ''}`}
        style={{ transform: drag ? `translateX(${drag}px)` : undefined, transition: drag ? 'none' : 'transform 0.25s var(--ease-out-soft)', minWidth: zoomedPastScreen ? 'max-content' : undefined }}
      >
        {pages.map((p, slot) =>
          p === null ? (
            columns === 2 && shown.length === 1 ? null : <div key={`blank-${slot}`} style={{ width: w, height: maxH }} aria-hidden="true" />
          ) : (
            <PageFrame key={p} src={src} index={p} width={sizeFor(fa(p)).w} height={sizeFor(fa(p)).h} frameAspect={fa(p)} pageAspect={aspects[p] ?? bookAspect} active />
          ),
        )}
      </div>
    </div>
  );
}
