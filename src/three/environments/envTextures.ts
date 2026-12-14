import * as THREE from 'three';
import type { GroundKind, SurfaceKind } from './types';
import { hash01 } from '../../utils/math';
import { woodTexture } from '../materials/proceduralTextures';

const cache = new Map<string, THREE.Texture>();

function canvasTex(key: string, size: number, draw: (ctx: CanvasRenderingContext2D, img: ImageData | null) => void, pixel?: (x: number, y: number) => [number, number, number]) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  if (pixel) {
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const [r, g, b] = pixel(x / size, y / size);
        const i = (y * size + x) * 4;
        img.data[i] = r;
        img.data[i + 1] = g;
        img.data[i + 2] = b;
        img.data[i + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
  }
  draw(ctx, null);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

const noise = (x: number, y: number, f: number, seed = 0) => {
  const xi = Math.floor(x * f), yi = Math.floor(y * f);
  const xf = x * f - xi, yf = y * f - yi;
  const h = (i: number, j: number) => hash01(((i % f) + f) % f * 131 + (((j % f) + f) % f) * 977 + seed);
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
};
const fbm = (x: number, y: number, seed = 0) => noise(x, y, 4, seed) * 0.5 + noise(x, y, 8, seed) * 0.25 + noise(x, y, 16, seed) * 0.15 + noise(x, y, 32, seed) * 0.1;

/** Tileable procedural ground textures (greyscale-ish, tinted by material colour). */
export function groundTexture(kind: GroundKind, size = 512): THREE.Texture {
  switch (kind) {
    case 'wood':
      return woodTexture(size);
    case 'sand':
      return canvasTex(`sand-${size}`, size, () => undefined, (x, y) => {
        const ripple = Math.sin((y * 22 + fbm(x, y, 3) * 4) * Math.PI) * 0.06;
        const g = 0.82 + fbm(x, y, 1) * 0.15 + ripple + (hash01(x * 9e3 + y * 7e5) - 0.5) * 0.08;
        return [236 * g, 214 * g, 172 * g];
      });
    case 'grass':
    case 'moss':
      return canvasTex(`${kind}-${size}`, size, () => undefined, (x, y) => {
        const g = 0.55 + fbm(x, y, kind === 'moss' ? 5 : 2) * 0.45 + (hash01(x * 5e3 + y * 3e5) - 0.5) * 0.25;
        return kind === 'moss' ? [74 * g, 102 * g, 52 * g] : [86 * g, 128 * g, 66 * g];
      });
    case 'snow':
      return canvasTex(`snow-${size}`, size, () => undefined, (x, y) => {
        const g = 0.9 + fbm(x, y, 4) * 0.1;
        return [240 * g, 244 * g, 250 * g];
      });
    case 'stone':
      // Flagstones: jittered grid cells with dark grout.
      return canvasTex(`stone-${size}`, size, () => undefined, (x, y) => {
        const cells = 4;
        const cx = x * cells, cy = y * cells + (Math.floor(x * cells) % 2) * 0.5;
        const fx = cx - Math.floor(cx), fy = cy - Math.floor(cy);
        const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
        const tone = 0.55 + hash01(Math.floor(cx) * 7 + Math.floor(cy) * 13) * 0.2 + fbm(x, y, 9) * 0.15;
        const g = edge < 0.025 ? 0.25 : tone;
        return [128 * g, 122 * g, 116 * g];
      });
    case 'marble':
      return canvasTex(`marble-${size}`, size, () => undefined, (x, y) => {
        const v = Math.abs(Math.sin((x * 3 + y * 2 + fbm(x, y, 2) * 3) * Math.PI));
        const g = 0.75 + Math.pow(v, 6) * -0.35 + fbm(x, y, 5) * 0.1;
        return [210 * g, 206 * g, 220 * g];
      });
    case 'metal':
      return canvasTex(`metal-${size}`, size, () => undefined, (x, y) => {
        const panel = (Math.abs(x * 4 - Math.round(x * 4)) < 0.006 || Math.abs(y * 4 - Math.round(y * 4)) < 0.006) ? 0.45 : 1;
        const brushed = 0.82 + noise(x * 0.05, y, 220) * 0.1;
        const g = panel * brushed;
        return [150 * g, 158 * g, 170 * g];
      });
    case 'zen':
      // Raked gravel: concentric/parallel ridges.
      return canvasTex(`zen-${size}`, size, () => undefined, (x, y) => {
        const ridge = 0.86 + Math.sin(y * Math.PI * 40) * 0.07 + (hash01(x * 6e3 + y * 4e5) - 0.5) * 0.1;
        return [232 * ridge, 226 * ridge, 210 * ridge];
      });
    case 'carpet':
      return canvasTex(`carpet-${size}`, size, () => undefined, (x, y) => {
        const border = Math.min(x, 1 - x, y, 1 - y) < 0.06 ? 0.7 : 1;
        const pattern = 0.85 + Math.sin(x * Math.PI * 12) * Math.sin(y * Math.PI * 12) * 0.06;
        const g = (0.8 + (hash01(x * 9e3 + y * 7e5) - 0.5) * 0.2) * border * pattern;
        return [200 * g, 200 * g, 200 * g];
      });
    case 'tile':
    default:
      return canvasTex(`tile-${size}`, size, () => undefined, (x, y) => {
        const grout = Math.abs(x * 6 - Math.round(x * 6)) < 0.01 || Math.abs(y * 6 - Math.round(y * 6)) < 0.01 ? 0.7 : 1;
        const g = (0.88 + fbm(x, y, 7) * 0.1) * grout;
        return [220 * g, 216 * g, 210 * g];
      });
  }
}

/** Woven textiles for outdoor blankets: a striped beach towel and a wool plaid. */
export function fabricTexture(kind: 'stripes' | 'plaid', size = 256): THREE.Texture {
  return canvasTex(`${kind}-${size}`, size, () => undefined, (x, y) => {
    const weave = 0.92 + ((Math.floor(x * size) + Math.floor(y * size)) % 2) * 0.06;
    if (kind === 'stripes') {
      const band = Math.floor(x * 10) % 5;
      const c = [[236, 228, 214], [62, 128, 170], [236, 228, 214], [232, 160, 74], [62, 128, 170]][band];
      return [c[0] * weave, c[1] * weave, c[2] * weave];
    }
    const a = Math.floor(x * 8) % 2;
    const b = Math.floor(y * 8) % 2;
    const thin = Math.abs(((x * 8) % 1) - 0.5) < 0.06 || Math.abs(((y * 8) % 1) - 0.5) < 0.06;
    const base = a && b ? [120, 40, 36] : a || b ? [150, 60, 48] : [176, 84, 60];
    const c = thin ? [210, 190, 120] : base;
    return [c[0] * weave, c[1] * weave, c[2] * weave];
  });
}

export const SURFACE: Record<Exclude<SurfaceKind, 'none'>, { color: string; roughness: number; metalness: number; texture: GroundKind | null }> = {
  oak: { color: '#c79a68', roughness: 0.55, metalness: 0, texture: 'wood' },
  walnut: { color: '#8a5d3c', roughness: 0.5, metalness: 0, texture: 'wood' },
  white: { color: '#f1efea', roughness: 0.45, metalness: 0, texture: null },
  blanket: { color: '#b8a48c', roughness: 0.95, metalness: 0, texture: 'carpet' },
  slab: { color: '#b9b3a8', roughness: 0.9, metalness: 0, texture: 'snow' },
  metal: { color: '#9aa4b2', roughness: 0.35, metalness: 0.7, texture: 'metal' },
};

/** Yellow-and-black warning chevrons for industrial trim. */
export const hazardTexture = () =>
  canvasTex('hazard', 128, (ctx) => {
    ctx.fillStyle = '#d9a514';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#16150f';
    for (let i = -128; i < 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 32, 0);
      ctx.lineTo(i + 160, 128);
      ctx.lineTo(i + 128, 128);
      ctx.fill();
    }
  });
