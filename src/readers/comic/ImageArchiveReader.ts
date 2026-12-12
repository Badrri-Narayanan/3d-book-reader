import type { BookReaderAdapter, OpenOptions, RenderTarget } from '../interfaces/BookReaderAdapter';
import { DocumentError } from '../interfaces/BookReaderAdapter';
import type { BookFormat, DocumentMetadata, ReadingLocation, TocEntry } from '../../types/book';
import { clampAspect, cleanMetaString } from '../common/DocumentMetadata';
import { createCanvas, fitContain, get2d } from '../common/canvas';
import { AbortError, throwIfAborted } from '../../utils/async';

const IMAGE_RE = /\.(jpe?g|png|gif|webp|avif|bmp)$/i;
const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp' };

/** Natural order: "page 2" before "page 10", folders kept together. */
export const naturalCompare = (a: string, b: string): number => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

export const isPageImage = (name: string): boolean => {
  const base = name.split('/').pop() ?? name;
  return IMAGE_RE.test(name) && !name.includes('__MACOSX/') && !base.startsWith('.');
};

export interface ComicInfo {
  title?: string;
  author?: string;
  language?: string;
  rtl?: boolean;
}

/** Reads the community-standard ComicInfo.xml (ComicRack) when an archive includes one. */
export function parseComicInfo(xml: string): ComicInfo {
  try {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const get = (tag: string) => cleanMetaString(doc.getElementsByTagName(tag)[0]?.textContent ?? undefined);
    const series = get('Series');
    const number = get('Number');
    const title = get('Title') ?? (series ? `${series}${number ? ` #${number}` : ''}` : undefined);
    return { title, author: get('Writer') ?? get('Penciller'), language: get('LanguageISO'), rtl: /YesAndRightToLeft/i.test(get('Manga') ?? '') };
  } catch {
    return {};
  }
}

/**
 * Comic book archives: one image per page, in natural file-name order. Pages are decoded
 * on demand (never the whole archive at once), scaled with the browser's high-quality
 * resampler, and letterboxed — never stretched — when a page's shape differs.
 */
export abstract class ImageArchiveReader implements BookReaderAdapter {
  abstract readonly format: BookFormat;
  readonly reflowable = false;
  protected pages: string[] = [];
  private aspect = 0.66;
  private info: ComicInfo = {};
  private bytes = new Map<string, Uint8Array>();

  /** Open the archive and return every file name in it. */
  protected abstract openArchive(data: ArrayBuffer): Promise<string[]>;
  protected abstract readEntry(name: string): Promise<Uint8Array>;

  async open(data: ArrayBuffer, options: OpenOptions = {}): Promise<DocumentMetadata> {
    options.onProgress?.(0.1, 'Opening archive');
    let names: string[];
    try {
      names = await this.openArchive(data);
    } catch (e) {
      throwIfAborted(options.signal);
      if (e instanceof DocumentError) throw e;
      throw new DocumentError('This comic archive is damaged or uses an unsupported compression.', 'invalid');
    }
    throwIfAborted(options.signal);
    this.pages = names.filter(isPageImage).sort(naturalCompare);
    if (!this.pages.length) throw new DocumentError('This archive contains no page images.', 'empty');
    const infoName = names.find((n) => /(^|\/)comicinfo\.xml$/i.test(n));
    if (infoName) this.info = parseComicInfo(new TextDecoder().decode(await this.readEntry(infoName)));
    // Book shape: the median of the first few pages (covers are sometimes cropped differently).
    const aspects: number[] = [];
    for (const name of this.pages.slice(0, 3)) {
      const bmp = await createImageBitmap(await this.blob(name)).catch(() => null);
      if (bmp) {
        aspects.push(bmp.width / bmp.height);
        bmp.close();
      }
      throwIfAborted(options.signal);
    }
    if (!aspects.length) throw new DocumentError('The page images in this archive could not be decoded.', 'invalid');
    aspects.sort((a, b) => a - b);
    // A double-page spread as the first image would make a landscape book; prefer single pages.
    const singles = aspects.filter((a) => a < 1.1);
    this.aspect = clampAspect((singles.length ? singles : aspects)[Math.floor((singles.length ? singles : aspects).length / 2)]);
    options.onProgress?.(1, 'Ready');
    return { title: this.info.title, author: this.info.author, language: this.info.language, rtl: this.info.rtl, pageCount: this.pages.length, pageAspect: this.aspect };
  }

  private async blob(name: string): Promise<Blob> {
    let b = this.bytes.get(name);
    if (!b) {
      b = await this.readEntry(name);
      this.bytes.set(name, b);
      while (this.bytes.size > 8) this.bytes.delete(this.bytes.keys().next().value as string);
    }
    const ext = name.split('.').pop()?.toLowerCase() ?? 'jpg';
    return new Blob([b as BlobPart], { type: MIME[ext] ?? 'image/jpeg' });
  }

  getPageCount(): number {
    return this.pages.length;
  }

  getPageAspect(): number {
    return this.aspect;
  }

  async renderPage(index: number, target: RenderTarget): Promise<HTMLCanvasElement> {
    const name = this.pages[index];
    if (!name) throw new DocumentError(`Page ${index + 1} does not exist`, 'render');
    const blob = await this.blob(name);
    if (target.signal?.aborted) throw new AbortError();
    const probe = await createImageBitmap(blob);
    const fit = fitContain(probe.width, probe.height, target.width, target.height);
    probe.close();
    // Decode straight to the target size with the high-quality resampler (sharper than canvas scaling).
    const bmp = await createImageBitmap(blob, { resizeWidth: Math.max(1, Math.round(fit.width)), resizeHeight: Math.max(1, Math.round(fit.height)), resizeQuality: 'high' });
    if (target.signal?.aborted) {
      bmp.close();
      throw new AbortError();
    }
    const canvas = createCanvas(target.width, target.height);
    const ctx = get2d(canvas);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, Math.round(fit.x), Math.round(fit.y));
    bmp.close();
    return canvas;
  }

  getToc(): TocEntry[] {
    return [];
  }

  getLanguage(): string | undefined {
    return this.info.language;
  }

  locationForPage(index: number): ReadingLocation {
    return { kind: 'page', page: index };
  }

  pageForLocation(location: ReadingLocation): number {
    return location.kind === 'page' ? Math.max(0, Math.min(this.pages.length - 1, location.page)) : 0;
  }

  async getCoverImage(): Promise<Blob | null> {
    return this.pages[0] ? this.blob(this.pages[0]) : null;
  }

  destroy(): void {
    this.bytes.clear();
    this.pages = [];
  }
}
