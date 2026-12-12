import { isComicFormat, type BookFormat, type BookRecord } from '../../types/book';
import { createReader } from '../../readers/createReader';
import { DocumentError } from '../../readers/interfaces/BookReaderAdapter';
import { NOVEL_ASPECT, titleFromFileName } from '../../readers/common/DocumentMetadata';
import { IndexedDbService } from '../storage/IndexedDbService';
import { makeCoverThumbnail } from './BookMetadataService';
import { createId } from '../../utils/id';
import { throwIfAborted } from '../../utils/async';

export const MAX_FILE_BYTES = 1024 * 1024 * 1024; // 1 GB

/**
 * Identify a document by its bytes, not just its name: PDFs start with "%PDF-"
 * (some tools prepend junk, so we search the first KB); EPUBs are ZIP archives whose
 * first entry is the uncompressed "mimetype" file containing application/epub+zip.
 * Comics are routinely mislabelled (a .cbr that is really a ZIP, or the reverse), so for
 * them the archive signature decides: ZIP → CBZ, RAR ("Rar!\x1a\x07") → CBR.
 */
export function sniffFormat(head: Uint8Array, fileName: string): BookFormat | null {
  const ascii = new TextDecoder('latin1').decode(head.subarray(0, 1024));
  if (ascii.includes('%PDF-')) return 'pdf';
  const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
  const isRar = ascii.startsWith('Rar!\x1a\x07');
  const comicName = /\.(cbz|cbr|zip|rar)$/i.test(fileName);
  if (isZip && (ascii.includes('application/epub+zip') || /\.epub$/i.test(fileName))) return 'epub';
  if (isZip && comicName) return 'cbz';
  if (isRar && comicName) return 'cbr';
  return null;
}

export function extensionFormat(fileName: string): BookFormat | null {
  if (/\.pdf$/i.test(fileName)) return 'pdf';
  if (/\.epub$/i.test(fileName)) return 'epub';
  if (/\.(cbz|zip)$/i.test(fileName)) return 'cbz';
  if (/\.(cbr|rar)$/i.test(fileName)) return 'cbr';
  return null;
}

const MIME_BY_FORMAT: Record<BookFormat, string> = {
  pdf: 'application/pdf',
  epub: 'application/epub+zip',
  cbz: 'application/vnd.comicbook+zip',
  cbr: 'application/vnd.comicbook-rar',
  sample: 'text/html',
};

export interface ImportCallbacks {
  signal?: AbortSignal;
  onProgress?: (fraction: number, label: string) => void;
}

export async function importBookFile(file: File, { signal, onProgress }: ImportCallbacks = {}): Promise<BookRecord> {
  const byExt = extensionFormat(file.name);
  if (!byExt) throw new DocumentError(`“${file.name}” is not a PDF, EPUB, CBZ or CBR file.`, 'unsupported');
  if (file.size === 0) throw new DocumentError(`“${file.name}” is empty.`, 'empty');
  if (file.size > MAX_FILE_BYTES) throw new DocumentError(`“${file.name}” is larger than 1 GB.`, 'unsupported');

  onProgress?.(0.05, 'Reading file');
  const data = await file.arrayBuffer();
  throwIfAborted(signal);
  const format = sniffFormat(new Uint8Array(data, 0, Math.min(2048, data.byteLength)), file.name);
  if (!format) throw new DocumentError(`“${file.name}” doesn't look like a valid ${byExt.toUpperCase()} file.`, 'invalid');
  const bothComic = isComicFormat(format) && isComicFormat(byExt);
  if (format !== byExt && !bothComic) throw new DocumentError(`“${file.name}” has a .${byExt} name but contains ${format.toUpperCase()} data.`, 'invalid');

  const reader = await createReader(format);
  try {
    const meta = await reader.open(data, {
      signal,
      metadataOnly: true,
      onProgress: (f) => onProgress?.(0.1 + f * 0.6, 'Reading metadata'),
    });
    throwIfAborted(signal);
    onProgress?.(0.75, 'Preparing cover');
    const coverBlob = (await reader.getCoverImage?.().catch(() => null)) ?? null;
    const thumb = coverBlob ? await makeCoverThumbnail(coverBlob) : null;
    throwIfAborted(signal);

    const record: BookRecord = {
      id: createId(),
      format,
      title: meta.title ?? titleFromFileName(file.name),
      author: meta.author ?? 'Unknown author',
      fileName: file.name,
      fileSize: file.size,
      pageCount: meta.pageCount,
      chapterCount: meta.chapterCount,
      pageAspect: format === 'epub' ? NOVEL_ASPECT : meta.pageAspect,
      rtl: meta.rtl || undefined,
      language: meta.language,
      coverDataUrl: thumb?.dataUrl,
      coverColor: thumb?.color,
      addedAt: Date.now(),
      progress: 0,
    };
    onProgress?.(0.85, 'Saving to your library');
    try {
      await IndexedDbService.addBookWithFile(record, new Blob([data], { type: MIME_BY_FORMAT[format] }));
    } catch (e) {
      const name = (e as { name?: string })?.name ?? '';
      if (name === 'QuotaExceededError' || /quota/i.test(String(e))) {
        throw new DocumentError(`Not enough browser storage to save “${file.name}”. Remove some books from your library and try again.`, 'unsupported');
      }
      throw e;
    }
    onProgress?.(1, 'Done');
    return record;
  } finally {
    reader.destroy();
  }
}
