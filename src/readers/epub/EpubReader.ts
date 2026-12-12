import ePub, { type Book, type NavItem } from 'epubjs';
import JSZip from 'jszip';
import type { OpenOptions } from '../interfaces/BookReaderAdapter';
import { DocumentError } from '../interfaces/BookReaderAdapter';
import { FlowBookReader, type FlowSource, type SourceChapter, type SourceToc } from '../common/FlowBookReader';
import { cleanMetaString } from '../common/DocumentMetadata';
import { throwIfAborted, yieldToMain } from '../../utils/async';

interface SectionLike {
  href: string;
  url: string;
  index: number;
  load(request?: unknown): Promise<Element> | Element;
  unload(): void;
}

const withTimeout = <T,>(p: Promise<T>, ms: number, message: string): Promise<T> =>
  Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new DocumentError(message, 'invalid')), ms))]);

/**
 * EPUB adapter. epub.js parses the container, OPF package, spine, navigation and
 * resources; we then typeset the chapter XHTML ourselves (see FlowBookReader) so the
 * resulting pages can become WebGL textures.
 */
export class EpubReader extends FlowBookReader {
  readonly format = 'epub' as const;
  private book: Book | null = null;
  private sectionUrls: string[] = [];

  protected async loadSource(data: ArrayBuffer, options: OpenOptions): Promise<FlowSource> {
    const { signal, onProgress } = options;
    onProgress?.(0.02, 'Opening EPUB');
    // epub.js can stall on malformed archives; check the container structure first so
    // corrupted files fail fast with a clear message.
    try {
      const zip = await JSZip.loadAsync(data.slice(0));
      if (!zip.file('META-INF/container.xml')) throw new Error('missing container');
    } catch {
      throw new DocumentError('This file is not a valid EPUB (its archive or container is damaged).', 'invalid');
    }
    throwIfAborted(signal);
    let book: Book;
    try {
      book = ePub(data.slice(0) as unknown as string);
      await withTimeout(book.ready as unknown as Promise<unknown>, 30000, 'Timed out reading this EPUB.');
    } catch (e) {
      throwIfAborted(signal);
      if (e instanceof DocumentError) throw e;
      throw new DocumentError('This file is not a valid EPUB or is damaged.', 'invalid');
    }
    this.book = book;
    throwIfAborted(signal);
    const meta = book.packaging?.metadata;
    const spine = book.spine as unknown as { spineItems: SectionLike[] };
    const sections = spine.spineItems ?? [];
    if (!sections.length) throw new DocumentError('This EPUB has no chapters.', 'empty');

    const toc: SourceToc[] = [];
    const walk = (items: NavItem[], depth: number) =>
      items.forEach((n) => {
        toc.push({ label: n.label.trim(), href: n.href, depth });
        if (n.subitems?.length && depth < 3) walk(n.subitems, depth + 1);
      });
    walk(book.navigation?.toc ?? [], 0);

    const chapters: SourceChapter[] = [];
    this.sectionUrls = sections.map((s) => s.url);
    if (!options.metadataOnly) {
      for (let i = 0; i < sections.length; i++) {
        throwIfAborted(signal);
        const s = sections[i];
        try {
          const root = await s.load(book.load.bind(book));
          // Clone into a standalone document so epub.js can release its copy.
          const doc = document.implementation.createHTMLDocument('');
          const body = (root as Element).querySelector('body') ?? root;
          doc.body.replaceWith(doc.importNode(body, true));
          chapters.push({ href: s.href, root: doc.documentElement });
          s.unload();
        } catch (e) {
          // One broken chapter shouldn't make the whole book unreadable; surface it in the console.
          console.warn(`[EPUB] Skipping unreadable chapter ${s.href}`, e);
          chapters.push({ href: s.href, root: document.createElement('div') });
        }
        onProgress?.(0.05 + 0.05 * ((i + 1) / sections.length), 'Loading chapters');
        if (i % 8 === 7) await yieldToMain();
      }
    } else {
      sections.forEach((s) => chapters.push({ href: s.href, root: document.createElement('div') }));
    }
    return { title: cleanMetaString(meta?.title), author: cleanMetaString(meta?.creator), language: cleanMetaString((meta as { language?: string } | undefined)?.language), chapters, toc };
  }

  protected async loadImageBlob(chapter: number, src: string): Promise<Blob | null> {
    const book = this.book;
    if (!book || /^data:/.test(src)) return src.startsWith('data:') ? fetch(src).then((r) => r.blob()) : null;
    const base = this.sectionUrls[chapter] ?? '/';
    const path = new URL(src, `https://epub.invalid${base.startsWith('/') ? '' : '/'}${base}`).pathname;
    const archive = book.archive as unknown as { getBlob(url: string): Promise<Blob> | undefined } | undefined;
    if (!archive) return null;
    return (await archive.getBlob(path)) ?? null;
  }

  async getCoverImage(): Promise<Blob | null> {
    if (!this.book) return null;
    try {
      const url = await this.book.coverUrl();
      if (!url) return null;
      return await (await fetch(url)).blob();
    } catch {
      return null;
    }
  }

  destroy(): void {
    super.destroy();
    try {
      this.book?.destroy();
    } catch {
      /* epub.js may throw if already torn down */
    }
    this.book = null;
  }
}
