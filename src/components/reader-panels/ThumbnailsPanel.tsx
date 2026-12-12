import { useEffect, useRef, useState } from 'react';
import { Panel } from '../common/Panel';
import { selectCurrentPage, useReaderStore } from '../../store/readerStore';

type Render = (index: number, width: number, height: number) => Promise<HTMLCanvasElement>;

/** Small page images, rendered lazily as they scroll into view, one at a time. */
function useThumbCache(render: Render, aspect: number, key: string) {
  const cache = useRef(new Map<number, string>());
  const queue = useRef<number[]>([]);
  const busy = useRef(false);
  const [, bump] = useState(0);

  useEffect(() => {
    const c = cache.current;
    return () => {
      c.forEach((url) => URL.revokeObjectURL(url));
      c.clear();
      queue.current = [];
    };
  }, [key]);

  const pump = async () => {
    if (busy.current) return;
    const index = queue.current.shift();
    if (index === undefined) return;
    busy.current = true;
    try {
      if (!cache.current.has(index)) {
        const h = 220;
        const canvas = await render(index, Math.round(h * aspect), h);
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8));
        if (blob) cache.current.set(index, URL.createObjectURL(blob));
        bump((n) => n + 1);
      }
    } catch (e) {
      console.warn('[Bookscape] Thumbnail failed', e);
    } finally {
      busy.current = false;
      void pump();
    }
  };

  return {
    get: (i: number) => cache.current.get(i),
    want: (i: number) => {
      if (cache.current.has(i) || queue.current.includes(i)) return;
      queue.current.push(i);
      void pump();
    },
    drop: (i: number) => {
      queue.current = queue.current.filter((q) => q !== i);
    },
  };
}

function Thumb({ index, current, aspect, cache, onSelect }: { index: number; current: boolean; aspect: number; cache: ReturnType<typeof useThumbCache>; onSelect: (i: number) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const src = cache.get(index);
  useEffect(() => {
    const el = ref.current;
    if (!el || src) return;
    const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? cache.want(index) : cache.drop(index)), { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [index, src, cache]);
  return (
    <button
      ref={ref}
      type="button"
      onClick={() => onSelect(index)}
      aria-label={`Page ${index + 1}`}
      aria-current={current ? 'page' : undefined}
      data-index={index}
      className={`group flex flex-col items-center gap-1 rounded-xl p-1.5 transition hover:bg-white/10 ${current ? 'bg-white/15 ring-2 ring-brass-400' : ''}`}
    >
      <div className="w-full overflow-hidden rounded-md bg-white/90 shadow" style={{ aspectRatio: String(aspect) }}>
        {src ? <img src={src} alt="" className="h-full w-full object-cover" draggable={false} /> : <div className="h-full w-full animate-pulse bg-white/20" />}
      </div>
      <span className="text-[0.7rem] tabular-nums opacity-70">{index + 1}</span>
    </button>
  );
}

export function ThumbnailsPanel({ render, aspect, cacheKey }: { render: Render; aspect: number; cacheKey: string }) {
  const open = useReaderStore((s) => s.overlay === 'thumbnails');
  const setOverlay = useReaderStore((s) => s.setOverlay);
  const pageCount = useReaderStore((s) => s.pageCount);
  const current = useReaderStore(selectCurrentPage);
  const rtl = useReaderStore((s) => s.rtl);
  const nav = useReaderStore((s) => s.nav);
  const cache = useThumbCache(render, aspect, cacheKey);
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) window.setTimeout(() => grid.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: 'center' }), 60);
  }, [open, current]);

  return (
    <Panel open={open} title="Pages" onClose={() => setOverlay(null)} testId="thumbnails-panel" wide>
      <div ref={grid} dir={rtl ? 'rtl' : 'ltr'} className="grid grid-cols-3 gap-1 sm:grid-cols-4">
        {Array.from({ length: pageCount }, (_, i) => (
          <Thumb
            key={`${cacheKey}-${i}`}
            index={i}
            current={i === current}
            aspect={aspect}
            cache={cache}
            onSelect={(p) => {
              nav?.goToPage(p);
              setOverlay(null);
            }}
          />
        ))}
      </div>
    </Panel>
  );
}
