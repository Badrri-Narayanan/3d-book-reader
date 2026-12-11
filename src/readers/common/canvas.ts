/** Creates a canvas — isolated so tests and future OffscreenCanvas use have a single seam. */
export const createCanvas = (width: number, height: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
};

export const get2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('2D canvas is not available in this browser');
  return ctx;
};

/** Fit (w,h) inside (maxW,maxH) without distortion. */
export const fitContain = (w: number, h: number, maxW: number, maxH: number) => {
  const s = Math.min(maxW / w, maxH / h);
  return { width: w * s, height: h * s, scale: s, x: (maxW - w * s) / 2, y: (maxH - h * s) / 2 };
};

export const canvasToBlob = (canvas: HTMLCanvasElement, type = 'image/jpeg', quality = 0.85): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));

/** Average colour of a canvas — used to tint the binding to match the cover art. */
export const averageColor = (canvas: HTMLCanvasElement): string => {
  const small = createCanvas(8, 8);
  const ctx = get2d(small);
  ctx.drawImage(canvas, 0, 0, 8, 8);
  const d = ctx.getImageData(0, 0, 8, 8).data;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const n = d.length / 4;
  const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
};
