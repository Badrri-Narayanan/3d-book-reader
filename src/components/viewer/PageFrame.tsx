import { memo, useEffect, useRef, useState } from 'react';
import type { PageLink, PageText } from '../../readers/interfaces/BookReaderAdapter';
import { bookToFrame, pageToFrame } from '../../readers/common/frames';
import { highlights } from '../../three/book/highlights';
import type { Highlight } from '../../three/materials/PaperMaterial';
import { useReaderStore } from '../../store/readerStore';
import { useReadingModeStore } from '../../store/readingModeStore';
import type { ReadingModeId } from '../../three/themes/readingModes';

export interface PageSource {
  /** Stable key for caches (book + pagination). */
  key: string;
  bookAspect: number;
  render: (index: number, width: number, height: number) => Promise<HTMLCanvasElement>;
  getText: (index: number) => Promise<PageText | null>;
  getLinks?: (index: number) => Promise<PageLink[]>;
}

// ---------------------------------------------------------------- render cache

const cache = new Map<string, HTMLCanvasElement>();
const inflight = new Map<string, Promise<HTMLCanvasElement>>();
let running = 0;
const queue: (() => void)[] = [];
const MAX_CACHE = 18;

/** Rendered pages are shared between views and kept in a small LRU; at most 2 render at once. */
function renderCached(src: PageSource, index: number, w: number, h: number): Promise<HTMLCanvasElement> {
  const key = `${src.key}|${index}|${w}x${h}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return Promise.resolve(hit);
  }
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = new Promise<HTMLCanvasElement>((resolve, reject) => {
    const run = () => {
      running++;
      src
        .render(index, w, h)
        .then((c) => {
          cache.set(key, c);
          while (cache.size > MAX_CACHE) {
            const [k, old] = cache.entries().next().value as [string, HTMLCanvasElement];
            old.width = old.height = 0;
            cache.delete(k);
          }
          resolve(c);
        }, reject)
        .finally(() => {
          running--;
          inflight.delete(key);
          queue.shift()?.();
        });
    };
    if (running < 2) run();
    else queue.push(run);
  });
  inflight.set(key, p);
  return p;
}

export const FILTERS: Record<ReadingModeId, string> = {
  day: 'none',
  sepia: 'sepia(0.55) saturate(1.15) brightness(0.97)',
  night: 'invert(0.9) hue-rotate(180deg)',
  warm: 'invert(0.88) hue-rotate(180deg) sepia(0.65) saturate(1.4) brightness(0.95)',
};

const HL_COLOR: Record<Highlight['kind'], string> = { match: 'rgb(255 220 90 / 0.45)', current: 'rgb(255 150 40 / 0.55)', speech: 'rgb(120 170 255 / 0.4)' };

/** Measures text so the invisible text layer lines up with the rendered glyphs. */
let measureCtx: CanvasRenderingContext2D | null = null;
const measure = (text: string, px: number) => {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return text.length * px * 0.5;
  measureCtx.font = `${px}px sans-serif`;
  return measureCtx.measureText(text).width;
};

interface Props {
  src: PageSource;
  index: number;
  /** CSS pixel size of the frame. */
  width: number;
  height: number;
  frameAspect: number;
  pageAspect: number;
  /** Render pixels/text now (false = cheap placeholder for off-screen pages). */
  active: boolean;
}

/**
 * One page on a sheet: a white frame of the presentation size, the page image fitted
 * inside it, an invisible but selectable text layer (so text can be copied), clickable
 * links and live highlight boxes from search and read-aloud.
 */
export const PageFrame = memo(function PageFrame({ src, index, width, height, frameAspect, pageAspect, active }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [text, setText] = useState<PageText | null>(null);
  const [links, setLinks] = useState<PageLink[]>([]);
  const [hl, setHl] = useState<Highlight[]>(() => highlights.forPage(index));
  const mode = useReadingModeStore((s) => s.mode);
  const nav = useReaderStore((s) => s.nav);

  useEffect(() => {
    if (!active || width < 4) return;
    let cancelled = false;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    // Quantise so small resizes reuse cached renders.
    const w = Math.max(64, Math.round((width * dpr) / 32) * 32);
    const h = Math.round(w / frameAspect);
    renderCached(src, index, w, h)
      .then((c) => {
        const out = canvasRef.current;
        if (cancelled || !out) return;
        out.width = c.width;
        out.height = c.height;
        out.getContext('2d')?.drawImage(c, 0, 0);
        setReady(true);
      })
      .catch((e) => console.error(`[Bookscape] Page ${index + 1} failed to render`, e));
    return () => {
      cancelled = true;
    };
  }, [active, src, index, width, frameAspect]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void src.getText(index).then((t) => !cancelled && setText(t)).catch(() => undefined);
    void src.getLinks?.(index).then((l) => !cancelled && setLinks(l)).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [active, src, index]);

  useEffect(() => {
    setHl(highlights.forPage(index));
    return highlights.subscribe(() => setHl(highlights.forPage(index)));
  }, [index]);

  const toFrame = (r: [number, number, number, number]) => bookToFrame(r, src.bookAspect, pageAspect, frameAspect);

  return (
    <div
      className="page-frame relative overflow-hidden rounded-[3px] bg-white shadow-[0_8px_30px_-10px_rgb(0_0_0/0.55)]"
      style={{ width, height, filter: FILTERS[mode] }}
      data-page={index}
      data-testid="page-frame"
    >
      <canvas ref={canvasRef} className={`absolute inset-0 h-full w-full transition-opacity duration-200 ${ready ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true" />
      {!ready && <div className="absolute inset-0 grid place-items-center text-sm text-black/25">{index + 1}</div>}
      {active &&
        hl.map((h, i) => {
          const [x, y, w, hh] = toFrame(h.rect);
          return <div key={i} className="pointer-events-none absolute rounded-[2px] mix-blend-multiply" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${hh * 100}%`, background: HL_COLOR[h.kind] }} />;
        })}
      {active && text && (
        <div className="text-layer absolute inset-0" aria-label={`Text of page ${index + 1}`}>
          {text.spans.map((s, i) => {
            const [x, y, w, h] = toFrame(s.rect);
            const str = text.text.slice(s.start, s.end);
            const px = Math.max(1, h * height * 0.82);
            const natural = measure(str, px);
            const sx = natural > 0 ? (w * width) / natural : 1;
            return (
              <span key={i} style={{ left: `${x * 100}%`, top: `${y * 100}%`, fontSize: `${px}px`, transform: `scaleX(${sx})` }}>
                {str}
                {' '}
              </span>
            );
          })}
        </div>
      )}
      {active &&
        links.map((l, i) => {
          const [x, y, w, h] = pageToFrame(l.rect, pageAspect, frameAspect);
          const style = { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` };
          return l.url ? (
            <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className="page-link absolute" style={style} aria-label={`Link: ${l.url}`} />
          ) : (
            <button key={i} type="button" className="page-link absolute" style={style} aria-label={`Go to page ${(l.pageIndex ?? 0) + 1}`} onClick={() => l.pageIndex !== undefined && nav?.goToPage(l.pageIndex)} />
          );
        })}
    </div>
  );
});
