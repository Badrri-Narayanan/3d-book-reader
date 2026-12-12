import type { BookFormat } from '../types/book';
import type { BookReaderAdapter } from './interfaces/BookReaderAdapter';

/** Format adapters are code-split: pdf.js and epub.js only load when a book needs them. */
export async function createReader(format: BookFormat): Promise<BookReaderAdapter> {
  switch (format) {
    case 'pdf': {
      const { PdfReader } = await import('./pdf/PdfReader');
      return new PdfReader();
    }
    case 'epub': {
      const { EpubReader } = await import('./epub/EpubReader');
      return new EpubReader();
    }
    case 'cbz': {
      const { CbzReader } = await import('./comic/CbzReader');
      return new CbzReader();
    }
    case 'cbr': {
      const { CbrReader } = await import('./comic/CbrReader');
      return new CbrReader();
    }
    case 'sample': {
      const { SampleReader } = await import('./sample/SampleReader');
      return new SampleReader();
    }
  }
}
