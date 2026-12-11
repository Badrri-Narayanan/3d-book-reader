import type { BookRecord } from '../../types/book';
import { SAMPLE_AUTHOR, SAMPLE_TITLE } from '../../readers/sample/sampleContent';
import { NOVEL_ASPECT } from '../../readers/common/DocumentMetadata';

/** The built-in book (not stored in IndexedDB; its progress and bookmarks are). */
export const SAMPLE_BOOK: BookRecord = {
  id: 'sample',
  format: 'sample',
  title: SAMPLE_TITLE,
  author: SAMPLE_AUTHOR,
  fileName: 'built-in',
  fileSize: 0,
  pageCount: 0,
  pageAspect: NOVEL_ASPECT,
  coverColor: '#6b3a2e',
  addedAt: 0,
  progress: 0,
};
