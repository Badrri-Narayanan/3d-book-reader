import type { BookRecord } from '../../types/book';

/** Lightweight CSS-3D book: the shelf never pays for WebGL until a book is opened. */
export function ShelfBook({ book, opening }: { book: BookRecord; opening?: boolean }) {
  const color = book.coverColor ?? '#5b2f2a';
  const aspect = Math.min(1.1, Math.max(0.55, book.pageAspect || 0.667));
  return (
    <div className="shelf-book relative" data-opening={opening ? 'true' : 'false'} style={{ ['--aspect' as string]: aspect }}>
      <div className="shelf-book__body">
        <div className="shelf-book__pages" />
        <div className="shelf-book__spine" style={{ background: color }} />
        <div className="shelf-book__cover" style={{ background: `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 55%, black))` }}>
          {book.coverDataUrl ? (
            <img src={book.coverDataUrl} alt="" className="h-full w-full object-cover" draggable={false} />
          ) : (
            <div className="flex h-full flex-col justify-between p-[9%] text-left">
              <div className="h-px w-1/3 bg-brass-300/70" />
              <div>
                <p className="font-display text-[clamp(0.8rem,2.4cqw,1.15rem)] leading-tight text-brass-300 line-clamp-4">{book.title}</p>
                <p className="mt-2 text-[0.65rem] uppercase tracking-[0.18em] text-parchment-200/70 line-clamp-1">{book.author}</p>
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="shelf-book__shadow" />
    </div>
  );
}
