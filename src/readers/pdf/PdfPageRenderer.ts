import type { PDFPageProxy, RenderTask } from 'pdfjs-dist';
import type { RenderTarget } from '../interfaces/BookReaderAdapter';
import { createCanvas, fitContain, get2d } from '../common/canvas';
import { AbortError } from '../../utils/async';

/**
 * Renders one PDF page into a canvas of exactly target.width × target.height.
 * The page is fitted with "contain" so pages whose size differs from the first page
 * are letterboxed on white paper instead of being stretched. Rendering is cancelled
 * through the AbortSignal when the reader navigates away before it completes.
 */
export async function renderPdfPage(page: PDFPageProxy, target: RenderTarget): Promise<HTMLCanvasElement> {
  const { width, height, signal } = target;
  if (signal?.aborted) throw new AbortError();
  const base = page.getViewport({ scale: 1 });
  const fit = fitContain(base.width, base.height, width, height);
  const viewport = page.getViewport({ scale: fit.scale });

  const out = createCanvas(width, height);
  const ctx = get2d(out);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  const pageCanvas = createCanvas(viewport.width, viewport.height);
  let task: RenderTask | null = null;
  const abort = () => task?.cancel();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    task = page.render({ canvas: pageCanvas, canvasContext: get2d(pageCanvas), viewport, background: '#ffffff' });
    await task.promise;
  } catch (e) {
    if (signal?.aborted) throw new AbortError();
    throw e;
  } finally {
    signal?.removeEventListener('abort', abort);
  }
  ctx.drawImage(pageCanvas, Math.round(fit.x), Math.round(fit.y));
  // Release the intermediate bitmap promptly (helps Safari's canvas memory limits).
  pageCanvas.width = pageCanvas.height = 0;
  page.cleanup();
  return out;
}
