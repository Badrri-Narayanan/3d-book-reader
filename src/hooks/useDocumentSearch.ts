import { useEffect } from 'react';
import type { PageText } from '../readers/interfaces/BookReaderAdapter';
import { searchDocument } from '../services/search/DocumentSearch';
import { useSearchStore } from '../store/searchStore';
import { highlights } from '../three/book/highlights';
import type { Highlight } from '../three/materials/PaperMaterial';
import { isAbortError } from '../utils/async';

/**
 * Runs searches as the query changes (debounced, cancellable) and mirrors the results
 * into page highlights: every match in yellow, the current one in orange.
 */
export function useDocumentSearch(getPageText: (i: number) => Promise<PageText | null>, hasText: () => boolean, pageCount: number) {
  const query = useSearchStore((s) => s.query);
  const caseSensitive = useSearchStore((s) => s.caseSensitive);
  const wholeWord = useSearchStore((s) => s.wholeWord);

  useEffect(() => {
    const q = query.trim();
    if (!q || !pageCount) {
      useSearchStore.setState({ results: [], current: -1, status: 'idle', progress: 0 });
      return;
    }
    if (!hasText()) {
      useSearchStore.setState({ results: [], current: -1, status: 'unavailable' });
      return;
    }
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      useSearchStore.setState({ status: 'searching', progress: 0, results: [], current: -1 });
      searchDocument(q, pageCount, getPageText, {
        caseSensitive,
        wholeWord,
        signal: abort.signal,
        onProgress: (progress, results) => !abort.signal.aborted && useSearchStore.setState({ progress, results }),
      })
        .then((results) => !abort.signal.aborted && useSearchStore.setState({ results, status: 'done', progress: 1 }))
        .catch((e) => {
          if (!isAbortError(e)) {
            console.error('[Bookscape] Search failed', e);
            useSearchStore.setState({ status: 'done' });
          }
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [query, caseSensitive, wholeWord, pageCount, getPageText, hasText]);

  // Results → highlight rectangles.
  useEffect(
    () =>
      useSearchStore.subscribe((s, prev) => {
        if (s.results === prev.results && s.current === prev.current) return;
        const pages = new Map<number, Highlight[]>();
        s.results.forEach((m, i) => {
          const list = pages.get(m.page) ?? [];
          for (const rect of m.rects) list.push({ rect, kind: i === s.current ? 'current' : 'match' });
          pages.set(m.page, list);
        });
        // Put the current match first so it survives the per-page highlight limit.
        pages.forEach((list) => list.sort((a, b) => (a.kind === 'current' ? -1 : 0) - (b.kind === 'current' ? -1 : 0)));
        if (pages.size) highlights.set('search', pages);
        else highlights.clear('search');
      }),
    [],
  );

  useEffect(
    () => () => {
      highlights.clear('search');
      useSearchStore.getState().reset();
    },
    [],
  );
}
