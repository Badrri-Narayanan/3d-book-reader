import { REF_WIDTH, type PageLayout } from './EpubTypesetter';
import { createCanvas, get2d } from '../common/canvas';
import { AbortError } from '../../utils/async';
import type { Typography } from '../../types/settings';
import { FONT_STACKS } from './EpubTypesetter';

export type ImageLoader = (chapter: number, src: string) => Promise<ImageBitmap | HTMLImageElement | null>;

/**
 * Paints a typeset page into a canvas at any resolution. Text is drawn as vector glyphs
 * at the target size, so it stays crisp regardless of texture resolution.
 */
export async function renderTypesetPage(
  layout: PageLayout,
  pageNumber: number,
  aspect: number,
  typography: Typography,
  target: { width: number; height: number; signal?: AbortSignal },
  loadImage: ImageLoader,
): Promise<HTMLCanvasElement> {
  const canvas = createCanvas(target.width, target.height);
  const ctx = get2d(canvas);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = target.width / REF_WIDTH;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.textBaseline = 'alphabetic';
  const pageH = REF_WIDTH / aspect;

  for (const op of layout.ops) {
    if (target.signal?.aborted) throw new AbortError();
    if (op.kind === 'text') {
      ctx.font = op.font;
      ctx.fillStyle = op.color;
      ctx.fillText(op.text, op.x, op.y);
    } else if (op.kind === 'rule') {
      ctx.strokeStyle = '#8a7f72';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(op.x1, op.y);
      ctx.lineTo(op.x2, op.y);
      ctx.stroke();
    } else {
      const img = await loadImage(op.chapter, op.src).catch(() => null);
      if (target.signal?.aborted) throw new AbortError();
      if (img) ctx.drawImage(img, op.x, op.y, op.w, op.h);
      else {
        ctx.strokeStyle = '#cfc6b8';
        ctx.strokeRect(op.x, op.y, op.w, op.h);
      }
    }
  }

  // Running head and folio, like a printed book.
  const stack = FONT_STACKS[typography.fontFamily] ?? FONT_STACKS.serif;
  ctx.fillStyle = '#7d746a';
  ctx.textAlign = 'center';
  const m = typography.margin;
  ctx.font = `400 13px ${stack.body}`;
  ctx.fillText(String(pageNumber), REF_WIDTH / 2, pageH - 30 * m);
  if (!layout.chapterStart && layout.chapterTitle) {
    ctx.font = `italic 400 12.5px ${stack.body}`;
    const title = layout.chapterTitle.length > 60 ? `${layout.chapterTitle.slice(0, 57)}…` : layout.chapterTitle;
    ctx.fillText(title, REF_WIDTH / 2, 34 * m);
  }
  ctx.restore();
  return canvas;
}
