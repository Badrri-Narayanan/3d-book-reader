import * as THREE from 'three';

/**
 * Procedural hand anatomy built from "lofts": smooth tubes swept along a curve with a
 * radius profile and an elliptical (or squarish) cross-section that is wider than it is
 * thick, like real fingers and palms. Ends taper to rounded tips, so no sphere caps or
 * capsule seams are needed. Units are centimetres in "corner space": the origin is the
 * book's outer-bottom page corner, +X outward past the fore-edge, +Y up out of the page,
 * +Z down past the bottom edge (towards the reader once the book is tilted up).
 */

export interface LoftSpec {
  points: THREE.Vector3[];
  /** Radius (cm) along the curve, t ∈ [0,1]. */
  radius: (t: number) => number;
  /** Cross-section width / thickness multipliers (flattening). */
  width?: (t: number) => number;
  thickness?: (t: number) => number;
  /** Dorsal ("up") direction along the curve: nails and knuckles face this way. */
  up: (t: number) => THREE.Vector3;
  /** Superellipse exponent: 2 = ellipse, higher = squarer (palms). */
  squareness?: (t: number) => number;
  /** Round off the start / end over this fraction of the length. */
  capStart?: number;
  capEnd?: number;
  /** Skin tint along t (0 = base tone, 1 = flushed — knuckles and fingertips). */
  flush?: (t: number) => number;
  segments?: number;
  radial?: number;
}

const BASE = new THREE.Color('#d6a083');
const FLUSH = new THREE.Color('#c97b68');

export function loft(spec: LoftSpec): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(spec.points, false, 'centripetal');
  const seg = spec.segments ?? 48;
  const rad = spec.radial ?? 24;
  const capS = spec.capStart ?? 0;
  const capE = spec.capEnd ?? 0.14;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const p = curve.getPointAt(t);
    const T = curve.getTangentAt(t).normalize();
    // Frame: dorsal direction made orthogonal to the tangent; side = T × up.
    const U = spec.up(t).clone().sub(T.clone().multiplyScalar(spec.up(t).dot(T))).normalize();
    const S = new THREE.Vector3().crossVectors(T, U).normalize();
    let r = spec.radius(t);
    // Rounded ends: quarter-ellipse falloff of the radius.
    if (capE > 0 && t > 1 - capE) r *= Math.sqrt(Math.max(0, 1 - ((t - (1 - capE)) / capE) ** 2));
    if (capS > 0 && t < capS) r *= Math.sqrt(Math.max(0, 1 - ((capS - t) / capS) ** 2));
    r = Math.max(r, 0.0001);
    const w = r * (spec.width?.(t) ?? 1);
    const h = r * (spec.thickness?.(t) ?? 1);
    const n = spec.squareness?.(t) ?? 2;
    c.copy(BASE).lerp(FLUSH, Math.min(1, Math.max(0, spec.flush?.(t) ?? 0)));
    for (let j = 0; j < rad; j++) {
      const a = (j / rad) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Superellipse: |x|^n + |y|^n = 1.
      const x = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / n) * w;
      const y = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / n) * h;
      positions.push(p.x + S.x * x + U.x * y, p.y + S.y * x + U.y * y, p.z + S.z * x + U.z * y);
      // The dorsal side is a touch lighter and the volar side warmer.
      const shade = 1 + 0.04 * Math.sin(a);
      colors.push(c.r * shade, c.g * shade, c.b * shade);
    }
  }
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < rad; j++) {
      const a = i * rad + j;
      const b = i * rad + ((j + 1) % rad);
      const d = a + rad;
      const e = b + rad;
      indices.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** A fingernail: a thin curved shell lying on the dorsal side near a digit's tip. */
export function nail(at: THREE.Vector3, along: THREE.Vector3, up: THREE.Vector3, length: number, width: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(width / 2, 0.08, length / 2);
  const T = along.clone().normalize();
  const U = up.clone().sub(T.clone().multiplyScalar(up.dot(T))).normalize();
  // Right-handed basis (U × T, U, T): a mirrored basis would turn the shell inside out.
  const S = new THREE.Vector3().crossVectors(U, T).normalize();
  const m = new THREE.Matrix4().makeBasis(S, U, T).setPosition(at);
  g.applyMatrix4(m);
  return g;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const smooth = (a: number, b: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Piecewise-linear profile through (t, value) stops. */
const profile = (stops: [number, number][]) => (t: number) => {
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, v0] = stops[i - 1];
      const [t1, v1] = stops[i];
      return lerp(v0, v1, smooth(0, 1, (t - t0) / (t1 - t0)));
    }
  }
  return stops[stops.length - 1][1];
};
/** Bumps at joint positions (knuckles are slightly wider and flushed). */
const joints = (base: (t: number) => number, at: number[], amount: number) => (t: number) => base(t) * (1 + at.reduce((s, j) => s + amount * Math.exp(-(((t - j) / 0.05) ** 2)), 0));

export interface HandParts {
  skin: THREE.BufferGeometry[];
  nails: THREE.BufferGeometry[];
}

/**
 * A right hand gripping the outer-bottom corner of the book: palm and fingers behind the
 * back board, the heel of the hand and wrist below the bottom edge, and the thumb wrapping
 * the fore-edge to rest on the page margin. `top` is the page surface height (cm) above
 * the bottom of the back board, so the thumb always sits on the current stack.
 */
export function buildRightHand(top: number): HandParts {
  const skin: THREE.BufferGeometry[] = [];
  const nails: THREE.BufferGeometry[] = [];
  const palmUp = () => v(0, 1, 0); // palm faces the back board

  // Forearm → wrist → palm → knuckles, one continuous loft that flattens into the palm.
  skin.push(
    loft({
      points: [v(6.5, -9.5, 34), v(3.6, -5.6, 15), v(1.4, -3.2, 4.6), v(-1.4, -2.3, -0.8), v(-4.6, -2.0, -4.6), v(-6.2, -1.95, -6.2)],
      radius: profile([
        [0, 3.4],
        [0.35, 2.75],
        [0.55, 2.6],
        [0.75, 3.9],
        [1, 3.7],
      ]),
      width: profile([
        [0, 1.05],
        [0.5, 1.1],
        [0.72, 1.12],
        [1, 1.12],
      ]),
      // The heel of the hand stays thick and rounded; it only flattens towards the knuckles.
      thickness: profile([
        [0, 0.92],
        [0.5, 0.8],
        [0.72, 0.62],
        [1, 0.48],
      ]),
      squareness: profile([
        [0, 2],
        [0.55, 2.1],
        [0.8, 2.5],
        [1, 2.8],
      ]),
      up: palmUp,
      capEnd: 0.06,
      flush: (t) => 0.15 * smooth(0.6, 1, t),
      segments: 64,
      radial: 28,
    }),
  );

  // Fingers: spread across the knuckle line, curling lightly against the back board.
  const knuckle = v(-5.8, -1.9, -6.0);
  const T = v(-0.66, 0.06, -0.75).normalize();
  const S = new THREE.Vector3().crossVectors(T, v(0, 1, 0)).normalize(); // towards the thumb side
  const fingers: [offset: number, length: number, r: number][] = [
    [2.6, 9.0, 0.92],
    [0.85, 9.8, 0.95],
    [-0.9, 9.2, 0.9],
    [-2.55, 7.4, 0.8],
  ];
  for (const [off, len, r] of fingers) {
    const b = knuckle.clone().add(S.clone().multiplyScalar(off)).add(T.clone().multiplyScalar(-0.8));
    const pts = [b, b.clone().add(T.clone().multiplyScalar(len * 0.42)).add(v(0, 0.55, 0)), b.clone().add(T.clone().multiplyScalar(len * 0.78)).add(v(0, 0.8, 0)), b.clone().add(T.clone().multiplyScalar(len)).add(v(0, 0.55, 0))];
    skin.push(
      loft({
        points: pts,
        radius: joints(profile([
          [0, r * 1.05],
          [1, r * 0.78],
        ]), [0.42, 0.75], 0.08),
        width: () => 1.12,
        thickness: () => 0.86,
        up: () => v(0, -1, 0), // backs of the fingers face away from the book
        capStart: 0,
        capEnd: 0.16,
        flush: (t) => 0.35 * smooth(0.82, 1, t),
        segments: 28,
        radial: 16,
      }),
    );
  }

  // Thumb: from deep in the thenar pad, around the fore-edge, onto the page margin.
  // Heel of the thumb (inside the palm) → thenar beside the corner → knuckle over the
  // fore-edge → pad pressed flat on the margin, pointing diagonally up and in.
  const thumbPts = [v(0.2, -2.8, 2.6), v(1.9, -1.0, 1.4), v(1.5, top + 0.35, 0.55), v(-0.6, top + 0.92, -0.35), v(-2.9, top + 0.72, -1.25)];
  // Dorsal direction: outward (+X) at the base, rolling to face the reader (+Y) on the page.
  const thumbUp = (t: number) => v(1, 0, 0).lerp(v(0, 1, 0.15), smooth(0.25, 0.6, t)).normalize();
  skin.push(
    loft({
      points: thumbPts,
      radius: joints(profile([
        [0, 2.2],
        [0.28, 1.9],
        [0.52, 1.12],
        [0.78, 0.96],
        [1, 0.9],
      ]), [0.55, 0.8], 0.06),
      width: profile([
        [0, 1.2],
        [0.5, 1.1],
        [0.85, 1.12],
        [1, 1.18],
      ]),
      // The pad flattens where it presses on the page.
      thickness: profile([
        [0, 0.9],
        [0.5, 0.82],
        [0.8, 0.72],
        [1, 0.68],
      ]),
      up: thumbUp,
      capEnd: 0.12,
      flush: (t) => 0.25 * Math.exp(-(((t - 0.56) / 0.06) ** 2)) + 0.4 * smooth(0.86, 1, t),
      segments: 60,
      radial: 22,
    }),
  );
  // Thumbnail near the tip, on the side facing the reader.
  const tipCurve = new THREE.CatmullRomCurve3(thumbPts, false, 'centripetal');
  const tAt = 0.9;
  const along = tipCurve.getTangentAt(tAt);
  const up = thumbUp(tAt);
  // Sit the nail just proud of the skin: dorsal half-thickness at this point, plus a hair.
  const at = tipCurve.getPointAt(tAt).add(up.clone().multiplyScalar(0.9 * 0.68 - 0.02)).add(along.clone().multiplyScalar(0.12));
  nails.push(nail(at, along, up, 1.5, 1.08));
  return { skin, nails };
}

/** Merge into one non-indexed geometry (one draw call per material). */
export function mergeGeometries(list: THREE.BufferGeometry[], withColor: boolean): THREE.BufferGeometry {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const count = parts.reduce((n, g) => n + g.getAttribute('position').count, 0);
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const col = withColor ? new Float32Array(count * 3) : null;
  let o = 0;
  for (const g of parts) {
    pos.set(g.getAttribute('position').array as Float32Array, o * 3);
    nor.set(g.getAttribute('normal').array as Float32Array, o * 3);
    if (col) {
      const c = g.getAttribute('color');
      if (c) col.set(c.array as Float32Array, o * 3);
      else col.fill(1, o * 3, (o + g.getAttribute('position').count) * 3);
    }
    o += g.getAttribute('position').count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  list.forEach((g) => g.dispose());
  parts.forEach((g) => g.dispose());
  return out;
}
