import { averageColor, createCanvas, get2d } from '../../readers/common/canvas';
import { IndexedDbService } from '../storage/IndexedDbService';
import type { BookRecord } from '../../types/book';

/** Downscale a cover image into a small JPEG data URL plus its average colour. */
export async function makeCoverThumbnail(blob: Blob, maxHeight = 420): Promise<{ dataUrl: string; color: string } | null> {
  try {
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, maxHeight / bmp.height);
    const c = createCanvas(bmp.width * scale, bmp.height * scale);
    const ctx = get2d(c);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return { dataUrl: c.toDataURL('image/jpeg', 0.82), color: averageColor(c) };
  } catch {
    return null;
  }
}

export const BookMetadataService = {
  async update(id: string, patch: Partial<Pick<BookRecord, 'title' | 'author' | 'lastOpenedAt' | 'progress' | 'rtl'>>): Promise<BookRecord | undefined> {
    const book = await IndexedDbService.getBook(id);
    if (!book) return undefined;
    const next = { ...book, ...patch };
    await IndexedDbService.putBook(next);
    return next;
  },
};
