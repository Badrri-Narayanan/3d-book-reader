import type { BookFormat, DocumentMetadata, ReadingLocation, TocEntry } from '../../types/book';
import type { Typography } from '../../types/settings';

export interface OpenOptions {
  signal?: AbortSignal;
  /** 0..1 loading / pagination progress. */
  onProgress?: (fraction: number, label?: string) => void;
  /** Import only needs metadata; reading needs the full pagination. */
  metadataOnly?: boolean;
  typography?: Typography;
}

export interface RenderTarget {
  /** Output size in device pixels. The adapter must preserve the page aspect ratio. */
  width: number;
  height: number;
  signal?: AbortSignal;
}

/** A run of text on a page with its box in normalised page coordinates (0..1, top-left origin). */
export interface TextSpan {
  /** Character range in PageText.text. */
  start: number;
  end: number;
  rect: [x: number, y: number, w: number, h: number];
}

export interface PageText {
  text: string;
  spans: TextSpan[];
}

/** A hyperlink on a page, in page-local normalised coordinates (0..1 of the page itself). */
export interface PageLink {
  rect: [x: number, y: number, w: number, h: number];
  url?: string;
  pageIndex?: number;
}

/**
 * The single contract between document formats and the 3D book engine.
 * The engine only ever asks "how many pages, what shape, give me page N as pixels".
 * Pages are rendered on a white background; the 3D paper material provides the tint.
 */
export interface BookReaderAdapter {
  readonly format: BookFormat;
  /** True for reflowable formats whose pagination depends on typography. */
  readonly reflowable: boolean;
  open(data: ArrayBuffer, options?: OpenOptions): Promise<DocumentMetadata>;
  getPageCount(): number;
  /** width / height of the book page. */
  getPageAspect(): number;
  renderPage(index: number, target: RenderTarget): Promise<HTMLCanvasElement>;
  getToc(): TocEntry[];
  locationForPage(index: number): ReadingLocation;
  pageForLocation(location: ReadingLocation): number;
  /** Re-paginate with new typography (reflowable formats only). */
  setTypography?(typography: Typography, options?: OpenOptions): Promise<number>;
  /** Cover image for the library, when the document provides one. */
  getCoverImage?(): Promise<Blob | null>;
  /**
   * Text of a page with positions, for search, highlighting and read-aloud.
   * Absent for image-only formats (comics); scanned PDFs return empty text.
   */
  getPageText?(index: number): Promise<PageText>;
  getLanguage?(): string | undefined;
  /** Width / height of an individual page (PDF pages can differ); defaults to getPageAspect(). */
  getPageAspectAt?(index: number): Promise<number>;
  /** Hyperlinks on a page (PDF link annotations). */
  getPageLinks?(index: number): Promise<PageLink[]>;
  destroy(): void;
}

export class DocumentError extends Error {
  constructor(
    message: string,
    readonly code: 'invalid' | 'unsupported' | 'encrypted' | 'empty' | 'render',
  ) {
    super(message);
    this.name = 'DocumentError';
  }
}
