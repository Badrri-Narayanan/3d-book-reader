import { useEffect, useState } from 'react';
import { Panel } from '../common/Panel';
import { selectCurrentPage, useReaderStore } from '../../store/readerStore';
import { IconTrash } from '../common/Icons';

export function ContentsPanel({ onRemoveBookmark }: { onRemoveBookmark: (id: string) => void }) {
  const overlay = useReaderStore((s) => s.overlay);
  const setOverlay = useReaderStore((s) => s.setOverlay);
  const toc = useReaderStore((s) => s.toc);
  const bookmarks = useReaderStore((s) => s.bookmarks);
  const nav = useReaderStore((s) => s.nav);
  const current = useReaderStore(selectCurrentPage);
  const [tab, setTab] = useState<'toc' | 'bookmarks'>('toc');
  const isOpen = overlay === 'toc';
  // Choose the tab when the panel opens (the TOC may load after this component mounts).
  useEffect(() => {
    if (isOpen) setTab(toc.length ? 'toc' : 'bookmarks');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
  const close = () => setOverlay(null);
  const go = (page: number) => {
    nav?.goToPage(page);
    close();
  };
  const activeChapter = [...toc].reverse().find((t) => t.pageIndex <= current)?.id;

  return (
    <Panel open={overlay === 'toc'} title="Contents" onClose={close} side="left" testId="contents-panel">
      <div role="tablist" className="mb-3 flex gap-1 rounded-full bg-black/15 p-1 text-sm">
        {(['toc', 'bookmarks'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} type="button" onClick={() => setTab(t)} className={`min-h-9 flex-1 rounded-full ${tab === t ? 'bg-white/90 text-ink-900' : 'opacity-70'}`}>
            {t === 'toc' ? 'Chapters' : `Bookmarks (${bookmarks.length})`}
          </button>
        ))}
      </div>
      {tab === 'toc' ? (
        toc.length ? (
          <ol className="space-y-0.5">
            {toc.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => go(t.pageIndex)}
                  className={`flex w-full items-baseline gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-white/10 ${t.id === activeChapter ? 'bg-white/10 font-medium' : ''}`}
                  style={{ paddingLeft: `${0.75 + t.depth * 1}rem` }}
                >
                  <span className="flex-1">{t.label}</span>
                  <span className="text-xs tabular-nums opacity-50">{t.pageIndex + 1}</span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="py-6 text-center text-sm opacity-60">This book has no table of contents.</p>
        )
      ) : bookmarks.length ? (
        <ul className="space-y-0.5">
          {bookmarks.map((b) => (
            <li key={b.id} className="flex items-center gap-1">
              <button type="button" onClick={() => go(b.pageIndex)} className="flex flex-1 items-baseline gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-white/10">
                <span className="flex-1 truncate">{b.label}</span>
                <span className="text-xs tabular-nums opacity-50">p. {b.pageIndex + 1}</span>
              </button>
              <button type="button" className="icon-btn" aria-label={`Delete bookmark ${b.label}`} onClick={() => onRemoveBookmark(b.id)}>
                <IconTrash width={16} height={16} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-6 text-center text-sm opacity-60">No bookmarks yet. Use the bookmark button or press B.</p>
      )}
    </Panel>
  );
}
