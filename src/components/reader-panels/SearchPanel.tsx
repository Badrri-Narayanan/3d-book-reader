import { useEffect, useRef } from 'react';
import { Panel } from '../common/Panel';
import { useReaderStore } from '../../store/readerStore';
import { useSearchStore } from '../../store/searchStore';
import { IconNext, IconPrev, IconSearch, IconSpeaker } from '../common/Icons';
import { IconButton } from '../common/IconButton';

const RENDER_LIMIT = 300;

export function SearchPanel({ onReadFrom }: { onReadFrom?: (page: number, charIndex: number) => void }) {
  const open = useReaderStore((s) => s.overlay === 'search');
  const setOverlay = useReaderStore((s) => s.setOverlay);
  const toc = useReaderStore((s) => s.toc);
  const { query, results, current, status, progress, caseSensitive, wholeWord, setQuery, setOptions, select, next, prev } = useSearchStore();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (open) window.setTimeout(() => input.current?.select(), 40);
  }, [open]);

  // Keep the current result visible in the list.
  useEffect(() => {
    list.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const chapterFor = (page: number) => [...toc].reverse().find((t) => t.pageIndex <= page)?.label;
  const statusText =
    status === 'unavailable'
      ? 'This book is made of images only, so there is no text to search.'
      : status === 'searching'
        ? `Searching… ${Math.round(progress * 100)}% · ${results.length} found`
        : status === 'done'
          ? results.length
            ? `${current >= 0 ? `${current + 1} of ` : ''}${results.length}${results.length >= 2000 ? '+' : ''} result${results.length === 1 ? '' : 's'}`
            : 'No matches. Scanned PDFs have no text layer to search.'
          : 'Type to search the whole book.';

  return (
    <Panel open={open} title="Search" onClose={() => setOverlay(null)} testId="search-panel" modeless>
      <div className="flex items-center gap-2 rounded-2xl bg-black/15 px-3">
        <IconSearch width={16} height={16} className="opacity-60" />
        <input
          ref={input}
          type="search"
          value={query}
          aria-label="Search text"
          placeholder="Words or phrases"
          className="min-h-11 flex-1 bg-transparent text-sm outline-none placeholder:opacity-50"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (e.shiftKey) prev();
              else next();
            }
          }}
          data-testid="search-input"
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <label className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-black/10 px-3">
          <input type="checkbox" checked={caseSensitive} onChange={(e) => setOptions({ caseSensitive: e.target.checked })} />
          Match case
        </label>
        <label className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-black/10 px-3">
          <input type="checkbox" checked={wholeWord} onChange={(e) => setOptions({ wholeWord: e.target.checked })} />
          Whole words
        </label>
        <div className="ml-auto flex items-center">
          <IconButton label="Previous match" onClick={prev} disabled={!results.length}>
            <IconPrev />
          </IconButton>
          <IconButton label="Next match" onClick={next} disabled={!results.length} data-testid="search-next">
            <IconNext />
          </IconButton>
        </div>
      </div>
      <p className="mt-1 text-xs opacity-70" aria-live="polite" data-testid="search-status">
        {statusText}
      </p>
      {status === 'searching' && (
        <div className="mt-1 h-0.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-brass-400 transition-[width]" style={{ width: `${progress * 100}%` }} />
        </div>
      )}
      <ol ref={list} className="mt-3 space-y-1" aria-label="Search results">
        {results.slice(0, RENDER_LIMIT).map((m, i) => (
          <li key={m.id} data-index={i} className="group flex items-stretch gap-1">
            <button
              type="button"
              onClick={() => select(i)}
              className={`flex-1 rounded-xl px-3 py-2 text-left text-sm transition hover:bg-white/10 ${i === current ? 'bg-white/15' : ''}`}
              data-testid="search-result"
            >
              <span className="block text-[0.7rem] uppercase tracking-wider opacity-60">
                Page {m.page + 1}
                {chapterFor(m.page) ? ` · ${chapterFor(m.page)}` : ''}
              </span>
              <span className="line-clamp-2">
                {m.before}
                <mark className="rounded bg-brass-300/80 px-0.5 text-ink-950">{m.match}</mark>
                {m.after}
              </span>
            </button>
            {onReadFrom && (
              <button type="button" className="icon-btn opacity-60 hover:opacity-100" aria-label={`Read aloud from this match on page ${m.page + 1}`} onClick={() => onReadFrom(m.page, m.start)}>
                <IconSpeaker width={16} height={16} />
              </button>
            )}
          </li>
        ))}
      </ol>
      {results.length > RENDER_LIMIT && <p className="mt-2 text-center text-xs opacity-60">Showing the first {RENDER_LIMIT}. Use next/previous to step through all of them.</p>}
    </Panel>
  );
}
