import type { BookReaderAdapter, OpenOptions, PageLink, PageText, RenderTarget, TextSpan } from '../interfaces/BookReaderAdapter';
import { DocumentError } from '../interfaces/BookReaderAdapter';
import type { BookFormat, DocumentMetadata, ReadingLocation, TocEntry } from '../../types/book';
import { DEFAULT_TYPOGRAPHY, type Typography } from '../../types/settings';
import { extractFlow } from '../epub/FlowExtractor';
import { FONT_STACKS, REF_WIDTH, Typesetter, pageIndexForPos, type PageLayout, type TypesetChapter } from '../epub/EpubTypesetter';
import { renderTypesetPage } from '../epub/EpubPageRenderer';
import { NOVEL_ASPECT } from './DocumentMetadata';
import { throwIfAborted, yieldToMain } from '../../utils/async';

export interface SourceChapter {
  href: string;
  title?: string;
  root: Element;
}

export interface SourceToc {
  label: string;
  href: string;
  depth: number;
}

export interface FlowSource {
  title?: string;
  author?: string;
  language?: string;
  chapters: SourceChapter[];
  toc: SourceToc[];
}

/**
 * Shared implementation for reflowable sources (EPUB and the built-in sample book):
 * extract → typeset → render. Subclasses only provide chapters and image bytes.
 */
export abstract class FlowBookReader implements BookReaderAdapter {
  abstract readonly format: BookFormat;
  readonly reflowable = true;
  protected chapters: TypesetChapter[] = [];
  protected rawToc: SourceToc[] = [];
  protected language: string | undefined;
  protected pages: PageLayout[] = [];
  protected aspect = NOVEL_ASPECT;
  protected typography: Typography = DEFAULT_TYPOGRAPHY;
  private measureCtx: CanvasRenderingContext2D | null = null;
  private measureCache = new Map<string, number>();
  private imageDims = new Map<string, { w: number; h: number } | null>();
  private bitmaps = new Map<string, ImageBitmap>();

  protected abstract loadSource(data: ArrayBuffer, options: OpenOptions): Promise<FlowSource>;
  protected abstract loadImageBlob(chapter: number, src: string): Promise<Blob | null>;

  async open(data: ArrayBuffer, options: OpenOptions = {}): Promise<DocumentMetadata> {
    const source = await this.loadSource(data, options);
    throwIfAborted(options.signal);
    if (!source.chapters.length) throw new DocumentError('This book has no readable chapters.', 'empty');
    this.rawToc = source.toc;
    this.language = source.language;
    if (options.metadataOnly) {
      return { title: source.title, author: source.author, language: source.language, pageCount: 0, chapterCount: source.chapters.length, pageAspect: this.aspect };
    }
    this.chapters = [];
    for (let i = 0; i < source.chapters.length; i++) {
      const c = source.chapters[i];
      this.chapters.push({ href: c.href, title: c.title, flow: extractFlow(c.root, c.href) });
      if (i % 4 === 3) { await yieldToMain(); throwIfAborted(options.signal); }
      options.onProgress?.(0.1 + 0.3 * ((i + 1) / source.chapters.length), 'Reading chapters');
    }
    this.fillChapterTitles();
    await this.paginate(options.typography ?? this.typography, options);
    return { title: source.title, author: source.author, language: source.language, pageCount: this.pages.length, chapterCount: this.chapters.length, pageAspect: this.aspect };
  }

  /** Chapters without a TOC title borrow their first heading for the running head. */
  private fillChapterTitles() {
    this.chapters.forEach((c) => {
      if (c.title) return;
      const h = c.flow.blocks.find((b) => b.type === 'text' && /^h[1-3]$/.test(b.kind));
      if (h && h.type === 'text') c.title = h.runs.map((r) => r.text).join('').trim().slice(0, 80);
    });
  }

  private async ensureFonts(t: Typography) {
    if (typeof document === 'undefined' || !document.fonts) return;
    const stack = FONT_STACKS[t.fontFamily];
    const loads = [`400 20px ${stack.body}`, `italic 400 20px ${stack.body}`, `600 20px ${stack.body}`, `600 20px ${stack.heading}`].map((f) =>
      document.fonts.load(f).catch(() => []),
    );
    // Never block reading on a slow/offline font CDN; fall back to system fonts.
    await Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 2500))]);
  }

  protected measure = (text: string, font: string): number => {
    const key = `${font}|${text}`;
    const hit = this.measureCache.get(key);
    if (hit !== undefined) return hit;
    if (!this.measureCtx) {
      this.measureCtx = document.createElement('canvas').getContext('2d');
      if (!this.measureCtx) throw new DocumentError('Canvas text measurement is unavailable.', 'render');
    }
    this.measureCtx.font = font;
    const w = this.measureCtx.measureText(text).width;
    if (this.measureCache.size > 50000) this.measureCache.clear();
    this.measureCache.set(key, w);
    return w;
  };

  private async loadBitmap(chapter: number, src: string): Promise<ImageBitmap | null> {
    const key = `${chapter}|${src}`;
    const cached = this.bitmaps.get(key);
    if (cached) {
      this.bitmaps.delete(key);
      this.bitmaps.set(key, cached); // LRU bump
      return cached;
    }
    const blob = await this.loadImageBlob(chapter, src).catch(() => null);
    if (!blob || typeof createImageBitmap === 'undefined') return null;
    const bmp = await createImageBitmap(blob).catch(() => null);
    if (!bmp) return null;
    this.bitmaps.set(key, bmp);
    while (this.bitmaps.size > 16) {
      const [oldKey, old] = this.bitmaps.entries().next().value as [string, ImageBitmap];
      old.close();
      this.bitmaps.delete(oldKey);
    }
    return bmp;
  }

  private imageSize = async (chapter: number, src: string) => {
    const key = `${chapter}|${src}`;
    if (this.imageDims.has(key)) return this.imageDims.get(key) ?? null;
    const bmp = await this.loadBitmap(chapter, src);
    const dims = bmp ? { w: bmp.width, h: bmp.height } : null;
    this.imageDims.set(key, dims);
    return dims;
  };

  private async paginate(t: Typography, options: OpenOptions) {
    this.typography = t;
    await this.ensureFonts(t);
    this.measureCache.clear();
    const setter = new Typesetter(this.aspect, t);
    this.pages = await setter.layout(this.chapters, {
      measure: this.measure,
      imageSize: this.imageSize,
      signal: options.signal,
      onProgress: (f) => options.onProgress?.(0.4 + 0.6 * f, 'Typesetting pages'),
    });
  }

  async setTypography(typography: Typography, options: OpenOptions = {}): Promise<number> {
    await this.paginate(typography, options);
    return this.pages.length;
  }

  getPageCount(): number {
    return this.pages.length;
  }

  getPageAspect(): number {
    return this.aspect;
  }

  renderPage(index: number, target: RenderTarget): Promise<HTMLCanvasElement> {
    const layout = this.pages[index];
    if (!layout) return Promise.reject(new DocumentError(`Page ${index + 1} does not exist`, 'render'));
    return renderTypesetPage(layout, index + 1, this.aspect, this.typography, target, (c, s) => this.loadBitmap(c, s));
  }

  /** Page text straight from the typeset draw operations — exact boxes, no OCR or DOM needed. */
  async getPageText(index: number): Promise<PageText> {
    const layout = this.pages[index];
    if (!layout) return { text: '', spans: [] };
    const pageH = REF_WIDTH / this.aspect;
    let text = '';
    const spans: TextSpan[] = [];
    let prevEnd = -1;
    let prevY = -1;
    for (const op of layout.ops) {
      if (op.kind !== 'text') continue;
      const size = parseFloat(/([\d.]+)px/.exec(op.font)?.[1] ?? '16');
      const width = this.measure(op.text, op.font);
      // Separate runs with a space unless they continue the same line without a gap.
      const contiguous = Math.abs(op.y - prevY) < 0.5 && op.x - prevEnd < size * 0.15;
      if (text && !contiguous && !text.endsWith(' ') && !op.text.startsWith(' ')) text += ' ';
      const start = text.length;
      text += op.text;
      spans.push({ start, end: text.length, rect: [op.x / REF_WIDTH, (op.y - size * 0.86) / pageH, width / REF_WIDTH, (size * 1.18) / pageH] });
      prevEnd = op.x + width;
      prevY = op.y;
    }
    return { text, spans };
  }

  /**
   * Links from the typeset draw operations: web and mail links open as URLs; links into the
   * book (`chapter.xhtml#note-3`) resolve to the page where their target is set.
   */
  async getPageLinks(index: number): Promise<PageLink[]> {
    const layout = this.pages[index];
    if (!layout) return [];
    const pageH = REF_WIDTH / this.aspect;
    const out: (PageLink & { href: string; y: number })[] = [];
    for (const op of layout.ops) {
      if (op.kind !== 'text' || !op.href) continue;
      const size = parseFloat(/([\d.]+)px/.exec(op.font)?.[1] ?? '16');
      const rect: PageLink['rect'] = [op.x / REF_WIDTH, (op.y - size * 0.86) / pageH, this.measure(op.text, op.font) / REF_WIDTH, (size * 1.18) / pageH];
      // Join pieces of the same link on the same line (split by font changes or justification).
      const prev = out[out.length - 1];
      if (prev && prev.href === op.href && Math.abs(prev.y - op.y) < 0.5) {
        prev.rect[2] = rect[0] + rect[2] - prev.rect[0];
        continue;
      }
      const target = this.resolveLink(op.href);
      if (target) out.push({ ...target, rect, href: op.href, y: op.y });
    }
    return out.map(({ rect, url, pageIndex }) => ({ rect, url, pageIndex }));
  }

  private resolveLink(href: string): Omit<PageLink, 'rect'> | null {
    if (/^(https?:|mailto:)/i.test(href)) return { url: href };
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return null; // other schemes are not followed
    const [file, frag] = href.split('#');
    const ci = this.findChapter(file);
    if (ci < 0) return null;
    const block = frag ? this.chapters[ci].flow.anchors.get(frag) ?? 0 : 0;
    return { pageIndex: pageIndexForPos(this.pages, { chapter: ci, block, char: 0 }) };
  }

  getLanguage(): string | undefined {
    return this.language;
  }

  getToc(): TocEntry[] {
    const out: TocEntry[] = [];
    this.rawToc.forEach((t, i) => {
      const [file, frag] = t.href.split('#');
      const ci = this.findChapter(file);
      if (ci < 0) return;
      const block = frag ? this.chapters[ci].flow.anchors.get(frag) ?? 0 : 0;
      out.push({ id: `toc-${i}`, label: t.label, depth: t.depth, pageIndex: pageIndexForPos(this.pages, { chapter: ci, block, char: 0 }) });
    });
    if (!out.length) {
      // No navigation document: synthesise a TOC from chapter titles.
      this.chapters.forEach((c, ci) => {
        if (c.title && c.flow.blocks.length) out.push({ id: `ch-${ci}`, label: c.title, depth: 0, pageIndex: pageIndexForPos(this.pages, { chapter: ci, block: 0, char: 0 }) });
      });
    }
    return out;
  }

  protected findChapter(href: string): number {
    const clean = decodeURIComponent(href).replace(/^\.?\//, '');
    let i = this.chapters.findIndex((c) => c.href === clean || c.href === href);
    if (i < 0) {
      const name = clean.split('/').pop();
      i = this.chapters.findIndex((c) => c.href.split('/').pop() === name);
    }
    return i;
  }

  locationForPage(index: number): ReadingLocation {
    const p = this.pages[Math.max(0, Math.min(index, this.pages.length - 1))];
    if (!p) return { kind: 'flow', spineHref: '', block: 0, char: 0 };
    return { kind: 'flow', spineHref: this.chapters[p.start.chapter]?.href ?? '', block: p.start.block, char: p.start.char };
  }

  pageForLocation(location: ReadingLocation): number {
    if (location.kind === 'page') return Math.min(location.page, this.pages.length - 1);
    const ci = this.findChapter(location.spineHref);
    if (ci < 0) return 0;
    return pageIndexForPos(this.pages, { chapter: ci, block: location.block, char: location.char });
  }

  destroy(): void {
    this.bitmaps.forEach((b) => b.close());
    this.bitmaps.clear();
    this.pages = [];
    this.chapters = [];
  }
}
