import * as THREE from 'three';
import { hash01 } from '../../utils/math';

/**
 * All surface detail is generated procedurally on canvas: no texture downloads, no
 * licensing questions, and every texture can be sized to the device's quality level.
 */

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return { c, ctx };
};

const toTexture = (c: HTMLCanvasElement, srgb = true, repeat = false): THREE.CanvasTexture => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
};

/** Converts a greyscale height canvas into a tangent-space normal map. */
function heightToNormal(src: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const sctx = src.getContext('2d')!;
  const data = sctx.getImageData(0, 0, w, h).data;
  const { c, ctx } = canvas(w, h);
  const out = ctx.createImageData(w, h);
  const H = (x: number, y: number) => data[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      out.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      out.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      out.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return c;
}

const cache = new Map<string, THREE.Texture>();
const memo = <T extends THREE.Texture>(key: string, make: () => T): T => {
  const hit = cache.get(key) as T | undefined;
  if (hit) return hit;
  const t = make();
  cache.set(key, t);
  return t;
};

/** Woven book-cloth bump (photorealistic covers). */
export const clothNormalMap = (size = 256) =>
  memo(`cloth-${size}`, () => {
    const { c, ctx } = canvas(size, size);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const warp = Math.sin((x / size) * Math.PI * 2 * 48) * 0.5 + 0.5;
        const weft = Math.sin((y / size) * Math.PI * 2 * 48) * 0.5 + 0.5;
        const over = (Math.floor((x / size) * 48) + Math.floor((y / size) * 48)) % 2 === 0;
        const v = (over ? warp * 0.7 + weft * 0.3 : weft * 0.7 + warp * 0.3) * 0.8 + hash01(x * 913 + y * 7) * 0.2;
        const i = (y * size + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v * 255;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return toTexture(heightToNormal(c, 1.6), false, true);
  });

/** Pebbled leather grain. */
export const leatherNormalMap = (size = 256) =>
  memo(`leather-${size}`, () => {
    const { c, ctx } = canvas(size, size);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < size * 6; i++) {
      const x = hash01(i * 3.1) * size;
      const y = hash01(i * 7.7) * size;
      const r = 1 + hash01(i * 1.3) * 3.5;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return toTexture(heightToNormal(c, 2.2), false, true);
  });

/** Smooth 2D value noise for procedural grain. */
const valueNoise = (x: number, y: number): number => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const h = (i: number, j: number) => hash01(i * 157 + j * 311);
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
};

/** Warm walnut desk: long planks, straight-ish grain with gentle figure and fine pores. */
export const woodTexture = (size = 1024) =>
  memo(`wood-${size}`, () => {
    const { c, ctx } = canvas(size, size);
    const img = ctx.createImageData(size, size);
    const planks = 4;
    for (let y = 0; y < size; y++) {
      const ny = y / size;
      const plank = Math.floor(ny * planks);
      const py = ny * planks - plank; // 0..1 across the plank
      const seed = plank * 7.13;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        // Grain lines run along X; low-frequency noise bends them into a natural figure.
        const warp = valueNoise(nx * 3 + seed, py * 2 + seed) * 2.2 + valueNoise(nx * 9, py * 5 + seed) * 0.4;
        const lines = Math.sin((py * 26 + warp) * Math.PI * 2);
        const band = Math.pow(Math.abs(lines), 0.6);
        const pores = valueNoise(nx * 220 + seed, py * 900) * 0.5 + valueNoise(nx * 60, py * 300 + seed) * 0.5;
        const tone = 0.9 + hash01(plank * 17 + 3) * 0.18;
        const k = (0.78 + band * 0.22) * (0.9 + pores * 0.14) * tone;
        const seam = py < 0.004 || py > 0.996 ? 0.45 : 1;
        const i = (y * size + x) * 4;
        img.data[i] = 112 * k * seam;
        img.data[i + 1] = 70 * k * seam;
        img.data[i + 2] = 42 * k * seam;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return toTexture(c, true, true);
  });

/** Fine horizontal lines of stacked page edges. */
export const pageEdgeTexture = () =>
  memo('edges', () => {
    const { c, ctx } = canvas(64, 512);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 64, 512);
    for (let y = 0; y < 512; y += 2) {
      const shade = 200 + Math.floor(hash01(y * 3.7) * 50);
      ctx.fillStyle = `rgba(${shade - 30},${shade - 36},${shade - 48},${0.35 + hash01(y) * 0.4})`;
      ctx.fillRect(0, y, 64, 1);
    }
    const t = toTexture(c, true, true);
    return t;
  });

/** Endpaper: a quiet repeating pattern, tinted by the binding colour. */
export const endpaperTexture = (tint: string) =>
  memo(`endpaper-${tint}`, () => {
    const { c, ctx } = canvas(512, 512);
    ctx.fillStyle = '#f3ece0';
    ctx.fillRect(0, 0, 512, 512);
    ctx.globalAlpha = 0.085;
    ctx.strokeStyle = tint;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 16; i++) {
      for (let j = 0; j < 16; j++) {
        const x = i * 32 + (j % 2) * 16;
        const y = j * 32;
        ctx.beginPath();
        ctx.ellipse(x, y, 10, 5, Math.PI / 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    return toTexture(c, true, true);
  });

export interface CoverArtOptions {
  title: string;
  author: string;
  image?: HTMLImageElement | null;
  style: 'foil' | 'modern';
  binding: string;
  accent: string;
  aspect: number;
}

const wrapText = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] => {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines.slice(0, 5);
};

/**
 * Front cover artwork. With a cover image we print it like a jacket; without one we set
 * the title in foil (photorealistic) or clean modern type (stylized).
 * Returned canvas has alpha so foil lettering can sit on the cloth.
 */
export function drawCoverArt(o: CoverArtOptions): HTMLCanvasElement {
  const H = 1024;
  const W = Math.round(H * o.aspect);
  const { c, ctx } = canvas(W, H);
  if (o.image) {
    const s = Math.max(W / o.image.width, H / o.image.height);
    ctx.drawImage(o.image, (W - o.image.width * s) / 2, (H - o.image.height * s) / 2, o.image.width * s, o.image.height * s);
    if (o.style === 'modern') {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, 'rgba(255,255,255,0.10)');
      g.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    return c;
  }
  const serif = '"Fraunces", Georgia, serif';
  const sans = '"Inter", system-ui, sans-serif';
  if (o.style === 'foil') {
    // Transparent background: the cloth shows through, lettering is stamped foil.
    ctx.strokeStyle = o.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(W * 0.07, H * 0.05, W * 0.86, H * 0.9);
    ctx.lineWidth = 2;
    ctx.strokeRect(W * 0.09, H * 0.065, W * 0.82, H * 0.87);
    ctx.fillStyle = o.accent;
    ctx.textAlign = 'center';
    ctx.font = `600 ${Math.round(W * 0.1)}px ${serif}`;
    const lines = wrapText(ctx, o.title, W * 0.7);
    const lh = W * 0.12;
    let y = H * 0.36 - ((lines.length - 1) * lh) / 2;
    lines.forEach((l) => { ctx.fillText(l, W / 2, y); y += lh; });
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.6, W * 0.02, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `400 ${Math.round(W * 0.052)}px ${serif}`;
    ctx.fillText(o.author.toUpperCase(), W / 2, H * 0.82);
  } else {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, o.binding);
    g.addColorStop(1, o.accent);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(W * 0.85, H * 0.18, W * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = `600 ${Math.round(W * 0.1)}px ${sans}`;
    const lines = wrapText(ctx, o.title, W * 0.78);
    let y = H * 0.62;
    lines.forEach((l) => { ctx.fillText(l, W * 0.1, y); y += W * 0.115; });
    ctx.globalAlpha = 0.8;
    ctx.font = `500 ${Math.round(W * 0.045)}px ${sans}`;
    ctx.fillText(o.author, W * 0.1, H * 0.92);
  }
  return c;
}

/** Spine lettering: title running top-to-bottom, as on English-language books. */
export function drawSpineArt(o: { title: string; author: string; color: string; style: 'foil' | 'modern'; lengthPx?: number }): HTMLCanvasElement {
  const L = o.lengthPx ?? 1024;
  const T = 128;
  const { c, ctx } = canvas(L, T);
  ctx.clearRect(0, 0, L, T);
  ctx.fillStyle = o.color;
  ctx.textBaseline = 'middle';
  ctx.font = o.style === 'foil' ? `600 ${T * 0.42}px "Fraunces", Georgia, serif` : `600 ${T * 0.38}px "Inter", system-ui, sans-serif`;
  const title = o.title.length > 48 ? `${o.title.slice(0, 46)}…` : o.title;
  ctx.fillText(title, L * 0.08, T / 2);
  ctx.textAlign = 'right';
  ctx.font = `400 ${T * 0.3}px Georgia, serif`;
  ctx.fillText(o.author.split(/\s+/).slice(-1)[0] ?? '', L * 0.94, T / 2);
  if (o.style === 'foil') {
    ctx.fillRect(L * 0.03, T * 0.15, 3, T * 0.7);
    ctx.fillRect(L * 0.97, T * 0.15, 3, T * 0.7);
  }
  return c;
}

export const canvasTexture = toTexture;
