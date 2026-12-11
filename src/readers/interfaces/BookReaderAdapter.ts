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
