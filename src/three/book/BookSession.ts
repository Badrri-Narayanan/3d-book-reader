import type { PageTurnController } from './PageTurnController';
import type { PageTextureCache } from '../../readers/common/PageTexture';
import type { BookMotion } from '../animation/BookOpenAnimation';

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
}
