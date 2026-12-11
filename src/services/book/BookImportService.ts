import type { BookFormat, BookRecord } from '../../types/book';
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
 */
export function sniffFormat(head: Uint8Array, fileName: string): BookFormat | null {
  const ascii = new TextDecoder('latin1').decode(head.subarray(0, 1024));
  if (ascii.includes('%PDF-')) return 'pdf';
  const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
  if (isZip && (ascii.includes('application/epub+zip') || /\.epub$/i.test(fileName))) return 'epub';
  return null;
}

export function extensionFormat(fileName: string): BookFormat | null {
  if (/\.pdf$/i.test(fileName)) return 'pdf';
  if (/\.epub$/i.test(fileName)) return 'epub';
  return null;
}

export interface ImportCallbacks {
  signal?: AbortSignal;
  onProgress?: (fraction: number, label: string) => void;
}

export async function importBookFile(file: File, { signal, onProgress }: ImportCallbacks = {}): Promise<BookRecord> {
  const byExt = extensionFormat(file.name);
  if (!byExt) throw new DocumentError(`“${file.name}” is not a PDF or EPUB file.`, 'unsupported');
  if (file.size === 0) throw new DocumentError(`“${file.name}” is empty.`, 'empty');
  if (file.size > MAX_FILE_BYTES) throw new DocumentError(`“${file.name}” is larger than 1 GB.`, 'unsupported');

  onProgress?.(0.05, 'Reading file');
  const data = await file.arrayBuffer();
  throwIfAborted(signal);
  const format = sniffFormat(new Uint8Array(data, 0, Math.min(2048, data.byteLength)), file.name);
  if (!format) throw new DocumentError(`“${file.name}” doesn't look like a valid ${byExt.toUpperCase()} file.`, 'invalid');
  if (format !== byExt) throw new DocumentError(`“${file.name}” has a .${byExt} name but contains ${format.toUpperCase()} data.`, 'invalid');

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
      coverDataUrl: thumb?.dataUrl,
      coverColor: thumb?.color,
      addedAt: Date.now(),
      progress: 0,
    };
    onProgress?.(0.85, 'Saving to your library');
    await IndexedDbService.addBookWithFile(record, new Blob([data], { type: format === 'pdf' ? 'application/pdf' : 'application/epub+zip' }));
    onProgress?.(1, 'Done');
    return record;
  } finally {
    reader.destroy();
  }
}
