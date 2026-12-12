export type BookFormat = 'pdf' | 'epub' | 'cbz' | 'cbr' | 'sample';

export const isComicFormat = (f: BookFormat): boolean => f === 'cbz' || f === 'cbr';

/** Persisted record describing one book in the personal library. */
export interface BookRecord {
  id: string;
  format: BookFormat;
  title: string;
  author: string;
  fileName: string;
  fileSize: number;
  /** PDF page count or EPUB chapter count (EPUB page count depends on typography). */
  pageCount: number;
  chapterCount?: number;
  /** Width / height of a page, used to size the 3D book. */
  pageAspect: number;
  /** Small JPEG data URL of the cover, used in the bookshelf and on the 3D cover. */
  coverDataUrl?: string;
  /** Dominant colour sampled from the cover, used to tint the 3D binding. */
  coverColor?: string;
  addedAt: number;
  lastOpenedAt?: number;
  /** 0..1 — cached for the bookshelf so it doesn't need to load progress records. */
  progress?: number;
  /** Right-to-left reading (manga). Detected from ComicInfo.xml or set by the user. */
  rtl?: boolean;
  /** BCP-47 language from the document metadata, used to pick a speech voice. */
  language?: string;
}

/**
 * A format-agnostic reading position.
 * PDF uses the page number; EPUB uses a chapter (spine) reference plus the block and
 * character offset inside that chapter, which stays stable when typography changes.
 */
export type ReadingLocation =
  | { kind: 'page'; page: number }
  | { kind: 'flow'; spineHref: string; block: number; char: number; cfi?: string };

export interface ReadingProgress {
  bookId: string;
  location: ReadingLocation;
  /** Page index (0-based) at the time it was saved — a fast path for restoring. */
  pageIndex: number;
  pageCount: number;
  updatedAt: number;
}

export interface Bookmark {
  id: string;
  bookId: string;
  location: ReadingLocation;
  pageIndex: number;
  label: string;
  createdAt: number;
}

export interface TocEntry {
  id: string;
  label: string;
  depth: number;
  /** 0-based page index in the current pagination; resolved by the adapter. */
  pageIndex: number;
}

export interface DocumentMetadata {
  title?: string;
  author?: string;
  language?: string;
  rtl?: boolean;
  pageCount: number;
  chapterCount?: number;
  pageAspect: number;
}
