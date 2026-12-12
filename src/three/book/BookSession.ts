import type { PageTurnController } from './PageTurnController';
import type { PageTextureCache } from '../../readers/common/PageTexture';
import type { BookMotion } from '../animation/BookOpenAnimation';
import type { PageLink } from '../../readers/interfaces/BookReaderAdapter';

/** Names of the resting page meshes, so pointer handling can hit-test what is printed on them. */
export const PAGE_MESH = { right: 'page-right', left: 'page-left' } as const;

export interface BookSessionMeta {
  title: string;
  author: string;
  coverDataUrl?: string;
  coverColor?: string;
}

/**
 * Everything the 3D scene needs about the open book. Created once per opened document;
 * it survives theme switches, layout changes and orientation changes untouched.
 */
export interface BookSession {
  controller: PageTurnController;
  textures: PageTextureCache;
  motion: BookMotion;
  pageCount: number;
  aspect: number;
  meta: BookSessionMeta;
  /**
   * Links on a page, with rects in the 3D page frame (the page contained in the book's
   * aspect, x from the page's left edge, y from its top). Absent for formats without links.
   */
  links?: (index: number) => Promise<PageLink[]>;
}
