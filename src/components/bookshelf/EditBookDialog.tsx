import { useEffect, useState } from 'react';
import type { BookRecord } from '../../types/book';
import { useBookStore } from '../../store/bookStore';

/** Lets users fix titles/authors when the file's metadata is missing or wrong. */
export function EditBookDialog({ book, onClose }: { book: BookRecord | null; onClose: () => void }) {
  const update = useBookStore((s) => s.updateBook);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  useEffect(() => {
    if (book) {
      setTitle(book.title);
      setAuthor(book.author);
    }
  }, [book]);
  useEffect(() => {
    if (!book) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [book, onClose]);
  if (!book) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-title">
      <form
        className="glass fade-up w-full max-w-sm rounded-3xl p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void update(book.id, { title: title.trim() || book.title, author: author.trim() || 'Unknown author' });
          onClose();
        }}
      >
        <h2 id="edit-title" className="font-display text-xl">Book details</h2>
        <p className="mt-1 truncate text-xs text-parchment-200/50">{book.fileName} · {book.format.toUpperCase()} · {book.format === 'pdf' ? `${book.pageCount} pages` : `${book.chapterCount ?? '?'} chapters`}</p>
        <label className="mt-5 block text-xs text-parchment-200/70">
          Title
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-parchment-50 outline-none focus:border-brass-400" />
        </label>
        <label className="mt-3 block text-xs text-parchment-200/70">
          Author
          <input value={author} onChange={(e) => setAuthor(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-parchment-50 outline-none focus:border-brass-400" />
        </label>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="rounded-full px-4 py-2.5 text-sm hover:bg-white/10" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="rounded-full bg-brass-400 px-4 py-2.5 text-sm font-medium text-ink-950 hover:bg-brass-300">
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
