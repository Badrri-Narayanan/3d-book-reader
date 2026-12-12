import type { BookFormat } from '../../types/book';

export type Rect = [number, number, number, number];

export const A4_PORTRAIT = 210 / 297;
export const A4_LANDSCAPE = 297 / 210;

/**
 * Presentation frame for the flat viewers. PDFs are shown on A4 sheets — portrait or
 * landscape to match each page's own orientation — with the page scaled to fit and
 * centred, never stretched or cropped. Reflowable books and comics keep their natural
 * shape. This is presentation only: documents themselves are never modified.
 */
export function frameAspectFor(format: BookFormat, pageAspect: number, bookAspect: number): number {
  if (format === 'pdf') return pageAspect > 1 ? A4_LANDSCAPE : A4_PORTRAIT;
  return bookAspect;
}

/** Where content of aspect `inner` sits when contained in a frame of aspect `outer` (normalised). */
export function containBox(inner: number, outer: number): Rect {
  if (inner > outer) {
    const h = outer / inner;
    return [0, (1 - h) / 2, 1, h];
  }
  const w = inner / outer;
  return [(1 - w) / 2, 0, w, 1];
}

/** Map a rect from page-local space (0..1 of the page) into a frame that contains the page. */
export function pageToFrame(r: Rect, pageAspect: number, frameAspect: number): Rect {
  const [ox, oy, sw, sh] = containBox(pageAspect, frameAspect);
  return [ox + r[0] * sw, oy + r[1] * sh, r[2] * sw, r[3] * sh];
}

/**
 * Text and highlight rects are expressed in the 3D book's page frame (the page contained in
 * the book's aspect). Convert them to page-local space, then into the viewer's frame.
 */
export function bookToFrame(r: Rect, bookAspect: number, pageAspect: number, frameAspect: number): Rect {
  const [ox, oy, sw, sh] = containBox(pageAspect, bookAspect);
  const local: Rect = [(r[0] - ox) / sw, (r[1] - oy) / sh, r[2] / sw, r[3] / sh];
  return pageToFrame(local, pageAspect, frameAspect);
}
