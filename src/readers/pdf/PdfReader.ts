import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFDocumentLoadingTask } from 'pdfjs-dist';
// `?url` makes Vite emit the worker as a hashed asset and return a base-relative URL,
// so it resolves correctly under a GitHub Pages repository subpath.
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { BookReaderAdapter, OpenOptions, PageLink, PageText, RenderTarget, TextSpan } from '../interfaces/BookReaderAdapter';
import { DocumentError } from '../interfaces/BookReaderAdapter';
import type { DocumentMetadata, ReadingLocation, TocEntry } from '../../types/book';
import { clampAspect, cleanMetaString } from '../common/DocumentMetadata';
import { renderPdfPage } from './PdfPageRenderer';
import { fitContain } from '../common/canvas';
import { throwIfAborted } from '../../utils/async';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

interface OutlineNode {
  title: string;
  dest: string | unknown[] | null;
  items: OutlineNode[];
}

export class PdfReader implements BookReaderAdapter {
  readonly format = 'pdf' as const;
  readonly reflowable = false;
  private doc: PDFDocumentProxy | null = null;
  private task: PDFDocumentLoadingTask | null = null;
  private aspect = 0.707;
  private toc: TocEntry[] = [];
  private language: string | undefined;
  private textCache = new Map<number, PageText>();

  async open(data: ArrayBuffer, options: OpenOptions = {}): Promise<DocumentMetadata> {
    const { signal, onProgress } = options;
    // pdf.js transfers the buffer to its worker; give it a copy so callers keep theirs.
    this.task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) });
    this.task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
      if (total > 0) onProgress?.(Math.min(0.9, loaded / total), 'Reading PDF');
    };
    const abort = () => void this.task?.destroy();
    signal?.addEventListener('abort', abort, { once: true });
    try {
      this.doc = await this.task.promise;
    } catch (e) {
      throwIfAborted(signal);
      const name = e instanceof Error ? e.name : '';
      if (name === 'PasswordException') throw new DocumentError('This PDF is password protected.', 'encrypted');
      throw new DocumentError('This file is not a valid PDF or is damaged.', 'invalid');
    } finally {
      signal?.removeEventListener('abort', abort);
    }
    throwIfAborted(signal);
    if (this.doc.numPages < 1) throw new DocumentError('This PDF has no pages.', 'empty');

    // The book is shaped after the first page; other sizes are letterboxed, never stretched.
    const first = await this.doc.getPage(1);
    const vp = first.getViewport({ scale: 1 });
    this.aspect = clampAspect(vp.width / vp.height);

    const meta = await this.doc.getMetadata().catch(() => null);
    const info = (meta?.info ?? {}) as Record<string, unknown>;
    this.language = cleanMetaString(info.Language);
    if (!options.metadataOnly) this.toc = await this.buildToc().catch(() => []);
    onProgress?.(1, 'Ready');
    return {
      title: cleanMetaString(info.Title),
      author: cleanMetaString(info.Author),
      pageCount: this.doc.numPages,
      pageAspect: this.aspect,
      language: this.language,
    };
  }

  private async buildToc(): Promise<TocEntry[]> {
    const doc = this.doc;
    if (!doc) return [];
    const outline = (await doc.getOutline()) as OutlineNode[] | null;
    if (!outline) return [];
    const out: TocEntry[] = [];
    const walk = async (nodes: OutlineNode[], depth: number) => {
      for (const n of nodes) {
        let pageIndex = -1;
        try {
          const dest = typeof n.dest === 'string' ? await doc.getDestination(n.dest) : n.dest;
          const ref = Array.isArray(dest) ? dest[0] : null;
          if (typeof ref === 'number') pageIndex = ref;
          else if (ref && typeof ref === 'object') pageIndex = await doc.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
        } catch {
          pageIndex = -1;
        }
        if (pageIndex >= 0) out.push({ id: `pdf-${out.length}`, label: n.title || `Page ${pageIndex + 1}`, depth, pageIndex });
        if (n.items?.length && depth < 3) await walk(n.items, depth + 1);
      }
    };
    await walk(outline, 0);
    return out;
  }

  getPageCount(): number {
    return this.doc?.numPages ?? 0;
  }

  getPageAspect(): number {
    return this.aspect;
  }

  async renderPage(index: number, target: RenderTarget): Promise<HTMLCanvasElement> {
    if (!this.doc) throw new DocumentError('Document is not open', 'render');
    const page = await this.doc.getPage(index + 1);
    return renderPdfPage(page, target);
  }

  /**
   * Text items with boxes in book-page coordinates. Boxes account for the letterboxing
   * applied when a page's shape differs from the book's, so highlights line up exactly.
   */
  async getPageText(index: number): Promise<PageText> {
    const cached = this.textCache.get(index);
    if (cached) return cached;
    if (!this.doc) return { text: '', spans: [] };
    const page = await this.doc.getPage(index + 1);
    const vp = page.getViewport({ scale: 1 });
    const W = 1000;
    const H = W / this.aspect;
    const fit = fitContain(vp.width, vp.height, W, H);
    const content = await page.getTextContent();
    let text = '';
    const spans: TextSpan[] = [];
    for (const item of content.items) {
      if (!('str' in item) || !item.str) continue;
      const tx = pdfjs.Util.transform(vp.transform, item.transform) as number[];
      const fontH = Math.hypot(tx[2], tx[3]) || Math.abs(item.height) || 10;
      const x = tx[4];
      const top = tx[5] - fontH * 0.85;
      if (text && !text.endsWith(' ') && !item.str.startsWith(' ')) text += ' ';
      const start = text.length;
      text += item.str;
      spans.push({
        start,
        end: text.length,
        rect: [(fit.x + x * fit.scale) / W, (fit.y + top * fit.scale) / H, (item.width * fit.scale) / W, (fontH * 1.15 * fit.scale) / H],
      });
      if (item.hasEOL && !text.endsWith(' ')) text += ' ';
    }
    const result = { text, spans };
    if (this.textCache.size > 600) this.textCache.clear();
    this.textCache.set(index, result);
    return result;
  }

  getLanguage(): string | undefined {
    return this.language;
  }

  private aspects = new Map<number, number>();

  async getPageAspectAt(index: number): Promise<number> {
    const hit = this.aspects.get(index);
    if (hit) return hit;
    if (!this.doc) return this.aspect;
    const vp = (await this.doc.getPage(index + 1)).getViewport({ scale: 1 });
    const a = vp.width / vp.height;
    this.aspects.set(index, a);
    return a;
  }

  /** Link annotations: external URLs and internal destinations resolved to page indices. */
  async getPageLinks(index: number): Promise<PageLink[]> {
    const doc = this.doc;
    if (!doc) return [];
    const page = await doc.getPage(index + 1);
    const vp = page.getViewport({ scale: 1 });
    const annots = (await page.getAnnotations().catch(() => [])) as { subtype?: string; rect?: number[]; url?: string; unsafeUrl?: string; dest?: unknown }[];
    const out: PageLink[] = [];
    for (const a of annots) {
      if (a.subtype !== 'Link' || !a.rect) continue;
      const [x1, y1] = vp.convertToViewportPoint(a.rect[0], a.rect[1]) as number[];
      const [x2, y2] = vp.convertToViewportPoint(a.rect[2], a.rect[3]) as number[];
      const rect: PageLink['rect'] = [Math.min(x1, x2) / vp.width, Math.min(y1, y2) / vp.height, Math.abs(x2 - x1) / vp.width, Math.abs(y2 - y1) / vp.height];
      const url = a.url ?? a.unsafeUrl;
      if (url && /^(https?:|mailto:)/i.test(url)) {
        out.push({ rect, url });
        continue;
      }
      if (a.dest) {
        try {
          const dest = typeof a.dest === 'string' ? await doc.getDestination(a.dest) : (a.dest as unknown[]);
          const ref = Array.isArray(dest) ? dest[0] : null;
          const pageIndex = typeof ref === 'number' ? ref : ref ? await doc.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0]) : -1;
          if (pageIndex >= 0) out.push({ rect, pageIndex });
        } catch {
          /* unresolvable destination */
        }
      }
    }
    return out;
  }

  getToc(): TocEntry[] {
    return this.toc;
  }

  locationForPage(index: number): ReadingLocation {
    return { kind: 'page', page: index };
  }

  pageForLocation(location: ReadingLocation): number {
    if (location.kind !== 'page') return 0;
    return Math.max(0, Math.min(this.getPageCount() - 1, location.page));
  }

  async getCoverImage(): Promise<Blob | null> {
    if (!this.doc) return null;
    const page = await this.doc.getPage(1);
    const h = 480;
    const canvas = await renderPdfPage(page, { width: Math.round(h * this.aspect), height: h });
    return new Promise((r) => canvas.toBlob((b) => r(b), 'image/jpeg', 0.85));
  }

  destroy(): void {
    void this.task?.destroy();
    this.doc = null;
    this.task = null;
  }
}
