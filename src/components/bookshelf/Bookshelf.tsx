import { useCallback, useEffect, useMemo, useState } from 'react';
import { useBookStore } from '../../store/bookStore';
import type { BookRecord } from '../../types/book';
import { ShelfBook } from './ShelfBook';
import { ImportButton } from '../book-import/ImportButton';
import { DropOverlay } from '../book-import/DropOverlay';
import { ImportTray } from '../book-import/ImportTray';
import { useFileDrop } from '../book-import/useFileDrop';
import { IconBook, IconEdit, IconSearch, IconTrash } from '../common/Icons';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { EditBookDialog } from './EditBookDialog';
import { SAMPLE_BOOK } from '../../services/book/sampleBook';
import { IndexedDbService } from '../../services/storage/IndexedDbService';
import { navigate } from '../../app/router';
import { InstallButton } from '../pwa/PwaUi';
import { isDesktop } from '../../services/desktop/desktop';

type SortKey = 'recent' | 'title' | 'author' | 'added';

const formatBytes = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`);

export function Bookshelf() {
  const { books, loaded, storageError, importFiles, removeBook } = useBookStore();
  const clearAll = useBookStore((s) => s.clearAll);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('recent');
  const [opening, setOpening] = useState<string | null>(null);
  const [editing, setEditing] = useState<BookRecord | null>(null);
  const [removing, setRemoving] = useState<BookRecord | null>(null);
  const [clearing, setClearing] = useState<'reading' | 'all' | null>(null);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const desktop = isDesktop();
  const place = desktop ? 'this app' : 'this browser';

  const onFiles = useCallback((files: File[]) => void importFiles(files), [importFiles]);
  const dragging = useFileDrop(onFiles);

  useEffect(() => {
    void IndexedDbService.estimate().then(setUsage).catch(() => undefined);
  }, [books.length]);

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = books.filter((b) => !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q));
    const by: Record<SortKey, (a: BookRecord, b: BookRecord) => number> = {
      recent: (a, b) => (b.lastOpenedAt ?? b.addedAt) - (a.lastOpenedAt ?? a.addedAt),
      title: (a, b) => a.title.localeCompare(b.title),
      author: (a, b) => a.author.localeCompare(b.author),
      added: (a, b) => b.addedAt - a.addedAt,
    };
    return [...list].sort(by[sort]);
  }, [books, query, sort]);

  const sampleMatches = !query || SAMPLE_BOOK.title.toLowerCase().includes(query.toLowerCase());
  const recent = useMemo(() => [...books].filter((b) => b.lastOpenedAt).sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))[0], [books]);

  const open = (id: string) => {
    if (opening) return;
    setOpening(id);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => navigate({ name: 'read', bookId: id }), reduce ? 0 : 480);
  };

  const renderBook = (b: BookRecord, sample = false) => (
    <li key={b.id} className="group relative fade-up">
      <button type="button" className="block w-full text-left" onClick={() => open(b.id)} aria-label={`Open ${b.title} by ${b.author}`} data-testid={`book-${b.id}`}>
        <div className="px-3 pt-2">
          <ShelfBook book={b} opening={opening === b.id} />
        </div>
        <div className="mt-5 px-1">
          <p className="line-clamp-2 font-display text-[0.98rem] leading-snug">{b.title}</p>
          <p className="mt-0.5 truncate text-xs text-parchment-200/60">{b.author}</p>
          <div className="mt-2 flex items-center gap-2 text-[0.7rem] text-parchment-200/50">
            <span className="rounded-full border border-white/10 px-1.5 py-px uppercase tracking-wider">{sample ? 'Sample' : b.format}</span>
            {(b.progress ?? 0) > 0 && (
              <span className="flex flex-1 items-center gap-1.5">
                <span className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/10">
                  <span className="block h-full bg-brass-400" style={{ width: `${Math.round((b.progress ?? 0) * 100)}%` }} />
                </span>
                {Math.round((b.progress ?? 0) * 100)}%
              </span>
            )}
          </div>
        </div>
      </button>
      {!sample && (
        <div className="absolute top-1 right-1 flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button type="button" className="icon-btn glass !min-h-9 !min-w-9" aria-label={`Edit details of ${b.title}`} onClick={() => setEditing(b)}>
            <IconEdit width={16} height={16} />
          </button>
          <button type="button" className="icon-btn glass !min-h-9 !min-w-9" aria-label={`Remove ${b.title}`} onClick={() => setRemoving(b)}>
            <IconTrash width={16} height={16} />
          </button>
        </div>
      )}
    </li>
  );

  return (
    <div className="min-h-[100dvh] overflow-y-auto bg-[radial-gradient(120%_80%_at_50%_-10%,#3a2a1f_0%,#17120f_55%,#0f0c0a_100%)]" data-theme="realistic">
      <header className="safe-pad sticky top-0 z-20 pt-[max(0.75rem,var(--safe-top))] pb-3 backdrop-blur-md [background:linear-gradient(to_bottom,rgb(15_12_10/0.9),rgb(15_12_10/0.6))]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <IconBook width={26} height={26} className="text-brass-300" />
            <h1 className="font-display text-2xl tracking-tight">
              Bookscape <span className="text-brass-300">3D</span>
            </h1>
          </div>
          <div className="order-3 flex w-full items-center gap-2 sm:order-none sm:ml-auto sm:w-auto">
            <label className="glass flex min-h-11 flex-1 items-center gap-2 rounded-full px-4 sm:w-64 sm:flex-none">
              <IconSearch width={16} height={16} className="text-parchment-200/60" />
              <span className="sr-only">Search books</span>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title or author" className="w-full bg-transparent text-sm outline-none placeholder:text-parchment-200/40" type="search" />
            </label>
            <label className="glass flex min-h-11 items-center rounded-full px-3">
              <span className="sr-only">Sort books</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="bg-transparent text-sm outline-none [&>option]:bg-ink-900">
                <option value="recent">Recent</option>
                <option value="title">Title</option>
                <option value="author">Author</option>
                <option value="added">Date added</option>
              </select>
            </label>
          </div>
          <div className="ml-auto flex gap-2 sm:ml-0">
            <InstallButton />
            <ImportButton onFiles={onFiles} />
          </div>
        </div>
      </header>

      <main className="safe-pad mx-auto max-w-6xl pb-[calc(6rem+var(--safe-bottom))]">
        {storageError && (
          <p role="alert" className="mt-4 rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-200">
            Browser storage is unavailable ({storageError}). You can still read the sample book, but imported books can't be saved in this mode.
          </p>
        )}

        {recent && !query && (
          <section className="mt-6 fade-up" aria-labelledby="continue-heading">
            <button type="button" onClick={() => open(recent.id)} className="glass flex w-full items-center gap-5 rounded-3xl p-4 text-left transition hover:bg-white/[0.06] sm:p-5">
              <div className="w-16 shrink-0 sm:w-20">
                <ShelfBook book={recent} opening={opening === recent.id} />
              </div>
              <div className="min-w-0 flex-1">
                <p id="continue-heading" className="text-xs uppercase tracking-[0.2em] text-brass-300/90">Continue reading</p>
                <p className="mt-1 truncate font-display text-xl">{recent.title}</p>
                <p className="truncate text-sm text-parchment-200/60">{recent.author}</p>
                <div className="mt-3 h-1 max-w-sm overflow-hidden rounded-full bg-white/10">
                  <div className="h-full bg-brass-400" style={{ width: `${Math.round((recent.progress ?? 0) * 100)}%` }} />
                </div>
              </div>
            </button>
          </section>
        )}

        {loaded && books.length === 0 && (
          <section className="mt-10 flex flex-col items-center text-center fade-up">
            <p className="font-display text-3xl sm:text-4xl">Your shelf is waiting.</p>
            <p className="mt-3 max-w-md text-parchment-200/70">
              Import PDF, EPUB or comic (CBZ/CBR) books — or drop them anywhere on this page. They stay on this device. Meanwhile, open the sample below to feel the pages turn.
            </p>
            <div className="mt-6">
              <ImportButton onFiles={onFiles} variant="ghost" />
            </div>
          </section>
        )}

        <section className="mt-10" aria-label="Your books">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-12 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {sampleMatches && renderBook(SAMPLE_BOOK, true)}
            {sorted.map((b) => renderBook(b))}
          </ul>
          {query && !sorted.length && !sampleMatches && <p className="mt-10 text-center text-parchment-200/60">No books match “{query}”.</p>}
        </section>

        <footer className="mt-20 border-t border-white/5 pt-6 text-xs text-parchment-200/50">
          <p>
            Imported books are saved on this device and work offline; nothing is uploaded. Books, progress and bookmarks are stored only in {place}{usage ? ` (${formatBytes(usage.usage)} used)` : ''}. {desktop ? 'Removing the app’s data' : 'Clearing site data'} removes them — keep your original files.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="rounded-full border border-white/10 px-3 py-2 hover:bg-white/5" onClick={() => setClearing('reading')}>
              Clear reading progress & bookmarks
            </button>
            <button type="button" className="rounded-full border border-red-400/20 px-3 py-2 text-red-200/80 hover:bg-red-500/10" onClick={() => setClearing('all')}>
              Remove all books
            </button>
          </div>
        </footer>
      </main>

      <DropOverlay visible={dragging} />
      <ImportTray />
      <EditBookDialog book={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!removing}
        title="Remove book?"
        message={`“${removing?.title}” and its bookmarks and progress will be deleted from ${place}.`}
        confirmLabel="Remove"
        danger
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) void removeBook(removing.id);
          setRemoving(null);
        }}
      />
      <ConfirmDialog
        open={!!clearing}
        title={clearing === 'all' ? 'Remove every book?' : 'Clear reading data?'}
        message={clearing === 'all' ? `All imported files, progress and bookmarks will be permanently deleted from ${place}.` : 'Reading positions and bookmarks for all books will be deleted. Your books stay.'}
        confirmLabel={clearing === 'all' ? 'Remove all' : 'Clear'}
        danger
        onCancel={() => setClearing(null)}
        onConfirm={() => {
          if (clearing === 'all') void clearAll();
          else
            void IndexedDbService.clearReadingData().then(() => {
              books.forEach((b) => void useBookStore.getState().updateBook(b.id, { progress: 0 }));
            });
          setClearing(null);
        }}
      />
    </div>
  );
}
