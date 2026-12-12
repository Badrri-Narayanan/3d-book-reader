import { useEffect, useState } from 'react';
import { yieldToMain } from '../../utils/async';

/**
 * Per-page shapes for documents whose pages can differ (PDF). Starts with the book's
 * shape for every page and fills in real values in small batches, so a 1,000-page PDF
 * never blocks the UI and the layout simply settles as orientations become known.
 */
export function usePageAspects(pageCount: number, bookAspect: number, getAspect?: (i: number) => Promise<number>): number[] {
  const [aspects, setAspects] = useState<number[]>(() => new Array(pageCount).fill(bookAspect));
  useEffect(() => {
    setAspects(new Array(pageCount).fill(bookAspect));
    if (!getAspect || !pageCount) return;
    let cancelled = false;
    void (async () => {
      const next = new Array(pageCount).fill(bookAspect);
      for (let i = 0; i < pageCount; i++) {
        next[i] = await getAspect(i).catch(() => bookAspect);
        if (cancelled) return;
        if (i % 25 === 24 || i === pageCount - 1) {
          setAspects(next.slice());
          await yieldToMain();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pageCount, bookAspect, getAspect]);
  return aspects;
}
