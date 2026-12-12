import type { ThemeVisuals } from '../themes/types';

export interface BookDims {
  /** Page width (X) and height (Z) in world units. */
  W: number;
  H: number;
  leafCount: number;
  /** Total thickness of the text block and of one leaf. */
  block: number;
  leafT: number;
  coverT: number;
  overhang: number;
  radius: number;
  gutter: number;
  /**
   * Height of the spine hinge above the back board. Pages fan out from the middle of the
   * text block, as in a bound book, so each side only rises (or dips) by half the block
   * rather than climbing the whole stack out of the gutter.
   */
  hinge: number;
}

/** Page height is fixed at 1.6 world units; width follows the document's aspect ratio. */
export const PAGE_HEIGHT = 1.6;

export function computeBookDims(aspect: number, pageCount: number, theme: ThemeVisuals): BookDims {
  const H = PAGE_HEIGHT;
  const W = Math.min(2.8, Math.max(0.7, H * aspect));
  const leafCount = Math.ceil(pageCount / 2);
  const block = Math.min(theme.book.maxBlock, Math.max(0.03, leafCount * 0.0016));
  return {
    W,
    H,
    leafCount,
    block,
    leafT: block / Math.max(1, leafCount),
    coverT: theme.book.coverThickness,
    overhang: theme.book.overhang,
    radius: theme.book.radius,
    gutter: Math.max(0.1 * W, 1.6 * block),
    hinge: block / 2,
  };
}

/** Footprint of the open book (for camera framing). */
export function openBookExtent(d: BookDims) {
  return { width: 2 * (d.W + d.overhang), depth: d.H + 2 * d.overhang, height: d.coverT + d.block };
}
