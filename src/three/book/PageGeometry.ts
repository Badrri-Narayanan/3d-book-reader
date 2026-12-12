import * as THREE from 'three';
import { smoothstep } from '../../utils/math';

/**
 * Page (leaf) geometry and the page-curl deformation.
 *
 * Coordinate frame: the book lies on the XZ plane, Y up. The spine runs along Z at x = 0.
 * A leaf is a grid parameterised by arc length s ∈ [0, W] (from the spine) and z.
 *
 * Deformation: each row of the grid (fixed z) is a 2D curve in the XY plane described by
 * its angle φ(s). Positions are obtained by integrating (cos φ, sin φ) along s, which keeps
 * the arc length — the paper never stretches, however much it bends. φ blends three things:
 *   1. a resting profile on the right stack, rising out of the gutter to the stack height,
 *   2. the mirrored resting profile on the left stack,
 *   3. a curl that is zero at rest and peaks mid-turn, stronger towards the free edge and
 *      skewed towards the grabbed corner (rows near that corner lead, the others lag).
 * At p = 0 and p = 1 the leaf exactly matches the static pages, so turns start and land
 * without popping.
 */

export interface LeafDims {
  /** Page width along X. */
  width: number;
  /** Page height along Z. */
  height: number;
  segX: number;
  segZ: number;
  /** Arc length over which pages curve down into the gutter. */
  gutter: number;
}

export interface LeafPose {
  p: number;
  dir: 1 | -1;
  curl: number;
  corner: number;
  /** Y of the spine hinge. */
  hingeY: number;
  /**
   * Height of the stack top above the hinge on the right/left side. Negative when a thin
   * stack lies below the hinge (the page then dips down out of the spine).
   */
  liftRight: number;
  liftLeft: number;
}

export function createLeafGeometry(d: LeafDims): THREE.BufferGeometry {
  const cols = d.segX + 1;
  const rows = d.segZ + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      uvs[k * 2] = i / d.segX;
      // z goes from -H/2 (head of the page, far from the reader) to +H/2; texture top = head.
      uvs[k * 2 + 1] = 1 - j / d.segZ;
    }
  }
  for (let j = 0; j < d.segZ; j++) {
    for (let i = 0; i < d.segX; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const e = c + 1;
      // Wound so the front face (recto) points +Y when the leaf lies on the right.
      indices.push(a, c, b, b, c, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(cols * rows * 3), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(indices);
  deformLeaf(positions, d, { p: 0, dir: 1, curl: 0, corner: 0, hingeY: 0, liftRight: 0, liftLeft: 0 });
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** Writes deformed vertex positions in place (no allocation — safe to call every frame). */
export function deformLeaf(positions: Float32Array | number[], d: LeafDims, pose: LeafPose): void {
  const cols = d.segX + 1;
  const rows = d.segZ + 1;
  const ds = d.width / d.segX;
  const G = Math.max(1e-4, d.gutter);
  const phiR = gutterAngle(pose.liftRight, G);
  const phiL = gutterAngle(pose.liftLeft, G);
  const p = pose.p;
  const env = Math.sin(Math.PI * p); // curl envelope: 0 at rest, 1 mid-turn
  const dir = pose.dir;

  for (let j = 0; j < rows; j++) {
    const z = -d.height / 2 + (j / d.segZ) * d.height;
    const zn = (z / (d.height / 2)) * pose.corner; // +1 on the grabbed corner's row
    let x = 0;
    let y = pose.hingeY;
    let k = j * cols;
    positions[k * 3] = x;
    positions[k * 3 + 1] = y;
    positions[k * 3 + 2] = z;
    for (let i = 0; i < d.segX; i++) {
      const s = (i + 0.5) * ds; // midpoint rule
      const t = s / d.width;
      const g = 1 - smoothstep(0, G, s);
      const base = (1 - p) * (phiR * g) + p * (Math.PI - phiL * g);
      const bend = dir * env * (pose.curl * 0.95 * Math.pow(t, 1.5) + zn * 0.6 * t);
      // Keep the curl from folding the page through itself, but let resting pages dip
      // below the hinge (base < 0 on the right, > π on the left).
      const phi = Math.min(Math.max(Math.PI, base), Math.max(Math.min(0, base), base + bend));
      x += Math.cos(phi) * ds;
      y += Math.sin(phi) * ds;
      k++;
      positions[k * 3] = x;
      positions[k * 3 + 1] = y;
      positions[k * 3 + 2] = z;
    }
  }
}

/**
 * Angle at the spine that makes a page curving out of the gutter (φ(s) = φ₀·(1 − smoothstep))
 * climb exactly `lift` by the end of the gutter. Solved with a few Newton steps on
 * ∫ sin(φ₀·g(s)) ds = lift; the small-angle guess 2·lift/G undershoots on thick books.
 */
export function gutterAngle(lift: number, gutter: number): number {
  const N = 24;
  const ds = gutter / N;
  const maxAngle = 1.4;
  let phi = Math.max(-maxAngle, Math.min(maxAngle, (2 * lift) / gutter));
  for (let iter = 0; iter < 4; iter++) {
    let f = -lift;
    let df = 0;
    for (let i = 0; i < N; i++) {
      const g = 1 - smoothstep(0, gutter, (i + 0.5) * ds);
      f += Math.sin(phi * g) * ds;
      df += g * Math.cos(phi * g) * ds;
    }
    if (Math.abs(df) < 1e-9) break;
    phi = Math.max(-maxAngle, Math.min(maxAngle, phi - f / df));
  }
  return phi;
}

/**
 * Normalised height profile of a page stack top: 0 at the spine rising to 1 at the end of
 * the gutter — the same curve the resting pages follow (small-angle approximation).
 */
export function gutterProfile(s: number, gutter: number): number {
  if (s >= gutter) return 1;
  // ∫ (1 - smoothstep(0,G,u)) du from 0 to s, divided by its value at G (= G/2).
  const t = s / gutter;
  const integral = gutter * (t - t * t * t + 0.5 * t * t * t * t);
  return integral / (gutter / 2);
}
