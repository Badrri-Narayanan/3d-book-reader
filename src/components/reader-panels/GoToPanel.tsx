import { useEffect, useMemo, useRef, useState } from 'react';
import { Panel } from '../common/Panel';
import { selectCurrentPage, useReaderStore } from '../../store/readerStore';

/**
 * Direct navigation. Fixed-layout books jump by page number; reflowable books also show
 * where you are within the current chapter, since their page count depends on typography.
 */
export function GoToPanel() {
  const open = useReaderStore((s) => s.overlay === 'goto');
  const setOverlay = useReaderStore((s) => s.setOverlay);
  const pageCount = useReaderStore((s) => s.pageCount);
  const current = useReaderStore(selectCurrentPage);
  const toc = useReaderStore((s) => s.toc);
  const reflowable = useReaderStore((s) => s.reflowable);
  const nav = useReaderStore((s) => s.nav);
  const [value, setValue] = useState('');
  const [percent, setPercent] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setValue(String(current + 1));
    setPercent(pageCount > 1 ? Math.round((current / (pageCount - 1)) * 100) : 0);
    window.setTimeout(() => input.current?.select(), 40);
  }, [open, current, pageCount]);

  const chapters = useMemo(() => {
    const top = toc.filter((t) => t.depth === 0);
    return top.map((t, i) => ({ ...t, end: (top[i + 1]?.pageIndex ?? pageCount) - 1 }));
  }, [toc, pageCount]);
  const currentChapter = chapters.find((c) => current >= c.pageIndex && current <= c.end);

  const n = Number(value);
  const valid = Number.isInteger(n) && n >= 1 && n <= pageCount;
  const go = (page: number) => {
    nav?.goToPage(page);
    setOverlay(null);
  };

  return (
    <Panel open={open} title="Go to" onClose={() => setOverlay(null)} testId="goto-panel">
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) go(n - 1);
        }}
      >
        <label className="flex-1 text-xs opacity-80">
          Page number
          <div className="mt-1 flex items-center gap-2 rounded-2xl bg-black/15 px-3">
            <input
              ref={input}
              inputMode="numeric"
              pattern="[0-9]*"
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))}
              aria-invalid={!valid && value !== ''}
              className="min-h-11 w-full bg-transparent text-lg tabular-nums outline-none"
              data-testid="goto-input"
            />
            <span className="shrink-0 text-sm opacity-60">of {pageCount}</span>
          </div>
        </label>
        <button type="submit" disabled={!valid} className="min-h-11 rounded-full bg-brass-400 px-5 text-sm font-medium text-ink-950 disabled:opacity-40" data-testid="goto-submit">
          Go
        </button>
      </form>
      {!valid && value !== '' && <p className="mt-1 text-xs text-red-300">Enter a page between 1 and {pageCount}.</p>}

      <label className="mt-5 block text-xs opacity-80">
        Location in book · {percent}%
        <input
          type="range"
          min={0}
          max={100}
          value={percent}
          className="page-slider mt-1"
          style={{ ['--fill' as string]: `${percent}%` }}
          onChange={(e) => setPercent(Number(e.target.value))}
          onPointerUp={() => go(Math.round((percent / 100) * (pageCount - 1)))}
          onKeyUp={(e) => e.key === 'Enter' && go(Math.round((percent / 100) * (pageCount - 1)))}
          aria-valuetext={`${percent}% — page ${Math.round((percent / 100) * (pageCount - 1)) + 1}`}
        />
      </label>

      {reflowable && currentChapter && (
        <p className="mt-4 rounded-2xl bg-black/10 px-3 py-2 text-xs opacity-80">
          You are in <strong>{currentChapter.label}</strong>, page {current - currentChapter.pageIndex + 1} of {currentChapter.end - currentChapter.pageIndex + 1}. Page numbers in reflowable books change with text size; chapters and bookmarks always stay put.
        </p>
      )}

      {chapters.length > 0 && (
        <>
          <p className="mt-5 mb-1 text-xs uppercase tracking-wider opacity-60">Chapters</p>
          <ol className="space-y-0.5">
            {chapters.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => go(c.pageIndex)} className={`flex w-full items-baseline gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-white/10 ${c === currentChapter ? 'bg-white/10 font-medium' : ''}`}>
                  <span className="flex-1">{c.label}</span>
                  <span className="text-xs tabular-nums opacity-50">
                    {c.pageIndex + 1}–{c.end + 1}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </Panel>
  );
}
