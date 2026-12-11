import { useEffect, useRef } from 'react';
import { selectCurrentPage, useReaderStore } from '../../store/readerStore';

/**
 * Fallback for browsers without WebGL: the same documents, navigation, progress and
 * bookmarks, presented as a flat page. Keeps the app usable everywhere.
 */
export function FlatReader({ renderPage, aspect }: { renderPage: (i: number, w: number, h: number) => Promise<HTMLCanvasElement>; aspect: number }) {
  const current = useReaderStore(selectCurrentPage);
  const status = useReaderStore((s) => s.status);
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (status !== 'ready') return;
    let cancelled = false;
    const h = Math.min(2000, Math.round(window.innerHeight * (window.devicePixelRatio || 1)));
    void renderPage(current, Math.round(h * aspect), h)
      .then((canvas) => {
        if (cancelled || !holder.current) return;
        canvas.className = 'h-full w-auto max-w-full object-contain shadow-2xl rounded-sm';
        canvas.style.height = '100%';
        canvas.style.width = 'auto';
        holder.current.replaceChildren(canvas);
      })
      .catch((e) => console.error('[Bookscape] Flat render failed', e));
    return () => {
      cancelled = true;
    };
  }, [current, status, renderPage, aspect]);

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-ink-900 px-4 py-24" data-testid="flat-reader">
      <div ref={holder} className="flex h-full items-center justify-center" />
      <p className="absolute top-20 left-1/2 -translate-x-1/2 rounded-full bg-black/40 px-3 py-1 text-xs opacity-70">WebGL is unavailable — showing pages in flat mode.</p>
    </div>
  );
}
