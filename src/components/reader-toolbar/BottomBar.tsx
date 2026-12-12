import { useEffect, useState } from 'react';
import { IconBookmark, IconGrid, IconList, IconNext, IconPrev } from '../common/Icons';
import { IconButton } from '../common/IconButton';
import { selectCurrentPage, spreadPages, useReaderStore } from '../../store/readerStore';

interface Props {
  hidden: boolean;
  onToggleBookmark: () => void;
}

export function BottomBar({ hidden, onToggleBookmark }: Props) {
  const pageCount = useReaderStore((s) => s.pageCount);
  const current = useReaderStore(selectCurrentPage);
  const position = useReaderStore((s) => s.position);
  const layout = useReaderStore((s) => s.layout);
  const bookmarks = useReaderStore((s) => s.bookmarks);
  const nav = useReaderStore((s) => s.nav);
  const isOpen = useReaderStore((s) => s.isOpen);
  const setOverlay = useReaderStore((s) => s.setOverlay);
  const toc = useReaderStore((s) => s.toc);
  const rtl = useReaderStore((s) => s.rtl);
  const [scrub, setScrub] = useState<number | null>(null);

  useEffect(() => setScrub(null), [current]);

  const visible = layout === 'double' ? Object.values(spreadPages(position, pageCount)).filter((p): p is number => p !== null) : [current];
  const marked = bookmarks.some((b) => visible.includes(b.pageIndex));
  const value = scrub ?? current;
  const max = Math.max(0, pageCount - 1);
  const chapter = [...toc].reverse().find((t) => t.pageIndex <= value);
  const commit = () => {
    if (scrub !== null && scrub !== current) nav?.goToPage(scrub);
    setScrub(null);
  };

  return (
    <footer className="chrome chrome-bottom toolbar-container safe-pad absolute inset-x-0 bottom-0 z-20 pb-[max(0.5rem,var(--safe-bottom))]" data-hidden={hidden}>
      {scrub !== null && (
        <div className="glass mx-auto mb-2 w-fit max-w-[90vw] truncate rounded-full px-4 py-1.5 text-xs">
          Page {scrub + 1}
          {chapter ? ` · ${chapter.label}` : ''}
        </div>
      )}
      <div className="glass mx-auto flex max-w-3xl items-center gap-1 rounded-full px-1.5 py-1">
        <IconButton label="Previous page" onClick={() => nav?.prev()} disabled={!isOpen || (position === 0 && (layout === 'double' || current === 0))} data-testid="prev-button">
          <IconPrev />
        </IconButton>
        <IconButton label="Contents and bookmarks (T)" onClick={() => setOverlay('toc')} data-testid="toc-button">
          <IconList />
        </IconButton>
        <IconButton label="Page thumbnails (P)" onClick={() => setOverlay('thumbnails')} data-testid="thumbnails-button" className="hide-compact">
          <IconGrid />
        </IconButton>
        <label className="flex flex-1 items-center gap-3 px-2">
          <span className="sr-only">Go to page</span>
          <input
            type="range"
            dir={rtl ? 'rtl' : 'ltr'}
            className="page-slider"
            min={0}
            max={max}
            step={1}
            value={value}
            disabled={!isOpen || pageCount < 2}
            style={{ ['--fill' as string]: `${max ? (value / max) * 100 : 0}%` }}
            onChange={(e) => setScrub(Number(e.target.value))}
            onPointerUp={commit}
            onKeyUp={(e) => (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End' || e.key.startsWith('Page')) && commit()}
            onBlur={commit}
            aria-valuetext={`Page ${value + 1} of ${pageCount}`}
            data-testid="page-slider"
          />
          <span className="hide-compact w-20 shrink-0 text-right text-xs tabular-nums opacity-70">
            {value + 1} / {pageCount}
          </span>
        </label>
        <IconButton label={marked ? 'Remove bookmark' : 'Add bookmark'} active={marked} onClick={onToggleBookmark} disabled={!isOpen} data-testid="bookmark-button">
          <IconBookmark filled={marked} />
        </IconButton>
        <IconButton label="Next page" onClick={() => nav?.next()} disabled={isOpen && current >= pageCount - 1} data-testid="next-button">
          <IconNext />
        </IconButton>
      </div>
    </footer>
  );
}
