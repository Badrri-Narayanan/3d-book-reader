import type { PageText } from '../../readers/interfaces/BookReaderAdapter';
import { throwIfAborted, yieldToMain } from '../../utils/async';

export type Rect = [number, number, number, number];

export interface SearchMatch {
  id: string;
  page: number;
  start: number;
  end: number;
  before: string;
  match: string;
  after: string;
  rects: Rect[];
}

export interface SearchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
  signal?: AbortSignal;
  /** Called as pages are scanned (fraction 0..1) with matches found so far. */
  onProgress?: (fraction: number, matches: SearchMatch[]) => void;
  /** Stop collecting after this many matches (keeps huge result sets responsive). */
  limit?: number;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Build a matcher that treats any run of whitespace in the query as flexible whitespace. */
export function buildPattern(query: string, opts: Pick<SearchOptions, 'caseSensitive' | 'wholeWord'> = {}): RegExp | null {
  const q = query.trim();
  if (!q) return null;
  const body = q.split(/\s+/).map(escapeRe).join('\\s+');
  const wrapped = opts.wholeWord ? `(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])` : body;
  return new RegExp(wrapped, `gu${opts.caseSensitive ? '' : 'i'}`);
}

/**
 * Boxes covering text[start, end) — the parts of each overlapping span, assuming
 * characters within a span are evenly spaced (exact for monospace, close otherwise).
 */
export function rectsForRange(page: PageText, start: number, end: number): Rect[] {
  const out: Rect[] = [];
  for (const s of page.spans) {
    if (s.end <= start || s.start >= end) continue;
    const len = Math.max(1, s.end - s.start);
    const a = (Math.max(start, s.start) - s.start) / len;
    const b = (Math.min(end, s.end) - s.start) / len;
    const [x, y, w, h] = s.rect;
    out.push([x + w * a, y, w * (b - a), h]);
  }
  return out;
}

export function findInPage(page: PageText, pageIndex: number, pattern: RegExp): SearchMatch[] {
  const out: SearchMatch[] = [];
  pattern.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(page.text))) {
    if (!m[0].length) {
      pattern.lastIndex++;
      continue;
    }
    const start = m.index;
    const end = start + m[0].length;
    out.push({
      id: `${pageIndex}:${start}`,
      page: pageIndex,
      start,
      end,
      before: page.text.slice(Math.max(0, start - 40), start).replace(/^\S*\s/, '…'),
      match: m[0],
      after: page.text.slice(end, end + 50).replace(/\s\S*$/, '…'),
      rects: rectsForRange(page, start, end),
    });
  }
  return out;
}

/**
 * Full-text search across a document, page by page. Pages are fetched lazily from the
 * adapter (pdf.js text content / typeset EPUB pages), the work yields to the UI between
 * pages, and it can be cancelled at any time.
 */
export async function searchDocument(
  query: string,
  pageCount: number,
  getText: (index: number) => Promise<PageText | null>,
  opts: SearchOptions = {},
): Promise<SearchMatch[]> {
  const pattern = buildPattern(query, opts);
  if (!pattern) return [];
  const limit = opts.limit ?? 2000;
  const matches: SearchMatch[] = [];
  let lastReport = performance.now();
  for (let i = 0; i < pageCount; i++) {
    throwIfAborted(opts.signal);
    const text = await getText(i);
    if (text) matches.push(...findInPage(text, i, pattern));
    if (matches.length >= limit) break;
    if (performance.now() - lastReport > 120) {
      opts.onProgress?.((i + 1) / pageCount, matches.slice());
      lastReport = performance.now();
      await yieldToMain();
    }
  }
  opts.onProgress?.(1, matches.slice(0, limit));
  return matches.slice(0, limit);
}
