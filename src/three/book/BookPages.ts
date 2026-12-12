import * as THREE from 'three';
import { gutterProfile } from './PageGeometry';
import type { BookDims } from './BookDimensions';
import { hash01 } from '../../utils/math';

/**
 * The page block on one side of the open book, built at unit height and scaled in Y by
 * the stack thickness (so it never needs rebuilding while pages turn).
 * Its top follows the same gutter curve as the resting pages; only the visible faces are
 * generated: fore-edge (x = W) and the head/tail faces (z = ∓H/2).
 * The fore-edge gets tiny per-row irregularities so it doesn't look machined.
 */
export function createStackGeometry(d: BookDims, samples = 24): THREE.BufferGeometry {
  const positions: number[] = [];
  // Morph target: the same faces with a flat top (y = 1). Blending by hinge/height raises the
  // spine end of the gutter curve to the hinge while the outer part stays at the stack height.
  const flat: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const inset = 0.004; // stack sits a hair inside the page outline
  const W = d.W - inset;
  const zh = d.H / 2 - inset;

  // Head (z = -zh) and tail (z = +zh) faces: strip of (x, 0) – (x, top(x)).
  const addCap = (z: number, flip: boolean) => {
    const start = positions.length / 3;
    for (let i = 0; i <= samples; i++) {
      const x = (i / samples) * W;
      const top = gutterProfile(x, d.gutter);
      positions.push(x, 0, z, x, top, z);
      flat.push(x, 0, z, x, 1, z);
      uvs.push(x / W, 0, x / W, top);
    }
    for (let i = 0; i < samples; i++) {
      const a = start + i * 2;
      const b = a + 1;
      const c = a + 2;
      const e = a + 3;
      if (flip) indices.push(a, b, c, b, e, c);
      else indices.push(a, c, b, b, c, e);
    }
  };
  addCap(zh, false);
  addCap(-zh, true);

  // Fore-edge at x = W, subdivided so it can carry slight irregularities.
  const rows = 12;
  const cols = 16;
  const start = positions.length / 3;
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const y = r / rows;
      const z = -zh + (c / cols) * zh * 2;
      const jitter = (hash01(r * 31 + c * 7) - 0.5) * 0.0025 + Math.sin((c / cols) * Math.PI) * -0.004;
      positions.push(W + jitter, y, z);
      flat.push(W + jitter, y, z);
      uvs.push(c / cols, y);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = start + r * (cols + 1) + c;
      const b = a + 1;
      const e = a + cols + 1;
      const f = e + 1;
      indices.push(a, e, b, b, e, f);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  // Normals from the flat-topped shape: the base cap is degenerate at the spine (zero height),
  // which would give invalid normals there once the morph raises it. Both shapes share them.
  const flatAttr = new THREE.Float32BufferAttribute(flat, 3);
  g.setAttribute('position', flatAttr);
  g.computeVertexNormals();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.morphAttributes.position = [flatAttr];
  return g;
}

/**
 * The spine: a curved strip joining the back board's hinge edge to the front board's.
 * Closed, it bulges outward into a rounded spine; open, it collapses under the gutter.
 */
export function createSpineGeometry(d: BookDims, segments = 16): THREE.BufferGeometry {
  const cols = 2;
  const positions = new Float32Array((segments + 1) * cols * 3);
  const uvs = new Float32Array((segments + 1) * cols * 2);
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    for (let j = 0; j < cols; j++) {
      const k = i * cols + j;
      uvs[k * 2] = j; // along z (title runs along the spine's length)
      uvs[k * 2 + 1] = i / segments;
    }
  }
  for (let i = 0; i < segments; i++) {
    const a = i * cols;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(indices);
  updateSpineGeometry(g, d, 0);
  return g;
}

/** Recompute spine vertices for a given board rotation angle θ of the front board pivot. */
export function updateSpineGeometry(g: THREE.BufferGeometry, d: BookDims, openness: number, leftH = 0, rightH = d.block): void {
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const segments = pos.count / 2 - 1;
  const a = d.coverT + (leftH + rightH) / 2; // hinge axis height
  const theta = -Math.PI * (1 - openness);
  const half = d.coverT / 2;
  // Back board hinge edge, and the front board's, rotated about (0, a).
  const bx = -0.002;
  const by = half;
  const ly = half - a;
  const fx = -ly * Math.sin(theta) - 0.002;
  const fy = ly * Math.cos(theta) + a;
  const vx = fx - bx;
  const vy = fy - by;
  const len = Math.hypot(vx, vy);
  const px = len > 1e-5 ? -vy / len : 0;
  const py = len > 1e-5 ? vx / len : -1;
  const bulge = len * 0.32 + d.coverT * 0.4;
  const cx = (bx + fx) / 2 + px * bulge;
  const cy = (by + fy) / 2 + py * bulge;
  const zh = d.H / 2 + d.overhang;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const mt = 1 - t;
    const x = mt * mt * bx + 2 * mt * t * cx + t * t * fx;
    const y = mt * mt * by + 2 * mt * t * cy + t * t * fy;
    pos.setXYZ(i * 2, x, y, -zh);
    pos.setXYZ(i * 2 + 1, x, y, zh);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
}
