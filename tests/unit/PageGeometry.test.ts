import { describe, expect, it } from 'vitest';
import { createLeafGeometry, deformLeaf, gutterAngle, gutterProfile, type LeafDims } from '../../src/three/book/PageGeometry';

const dims: LeafDims = { width: 1, height: 1.5, segX: 40, segZ: 6, gutter: 0.12 };
const base = { dir: 1 as const, curl: 1, corner: 0.5, hingeY: 0.03, liftRight: 0, liftLeft: 0 };

const row = (pos: Float32Array, j: number) => {
  const cols = dims.segX + 1;
  return Array.from({ length: cols }, (_, i) => [pos[(j * cols + i) * 3], pos[(j * cols + i) * 3 + 1], pos[(j * cols + i) * 3 + 2]]);
};

describe('page geometry', () => {
  it('lies flat on the right at p = 0 and mirrored on the left at p = 1', () => {
    const pos = new Float32Array((dims.segX + 1) * (dims.segZ + 1) * 3);
    deformLeaf(pos, dims, { ...base, p: 0 });
    const r0 = row(pos, 0);
    expect(r0[dims.segX][0]).toBeCloseTo(1, 5);
    r0.forEach((v) => expect(v[1]).toBeCloseTo(0.03, 5));
    deformLeaf(pos, dims, { ...base, p: 1 });
    expect(row(pos, 3)[dims.segX][0]).toBeCloseTo(-1, 5);
  });

  it('preserves arc length while curling (paper does not stretch)', () => {
    const pos = new Float32Array((dims.segX + 1) * (dims.segZ + 1) * 3);
    for (const p of [0.2, 0.5, 0.8]) {
      deformLeaf(pos, dims, { ...base, p, liftRight: 0.05, liftLeft: 0.02 });
      for (let j = 0; j <= dims.segZ; j++) {
        const pts = row(pos, j);
        let len = 0;
        for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        expect(len).toBeCloseTo(1, 4);
      }
    }
  });

  it('lifts the free edge mid-turn and leads with the grabbed corner', () => {
    const pos = new Float32Array((dims.segX + 1) * (dims.segZ + 1) * 3);
    deformLeaf(pos, dims, { ...base, p: 0.25, corner: 1 });
    const grabbed = row(pos, dims.segZ)[dims.segX]; // z = +H/2 (bottom corner)
    const other = row(pos, 0)[dims.segX];
    expect(grabbed[1]).toBeGreaterThan(0.3);
    // The grabbed corner has travelled further towards the spine than the opposite one.
    expect(grabbed[0]).toBeLessThan(other[0]);
  });

  it('rests on stacks through a gutter curve that matches the stack profile', () => {
    const pos = new Float32Array((dims.segX + 1) * (dims.segZ + 1) * 3);
    deformLeaf(pos, dims, { ...base, p: 0, liftRight: 0.02 });
    const end = row(pos, 2)[dims.segX];
    expect(end[1]).toBeCloseTo(0.03 + 0.02, 2);
    expect(gutterProfile(0, 0.12)).toBe(0);
    expect(gutterProfile(0.12, 0.12)).toBeCloseTo(1);
    expect(gutterProfile(1, 0.12)).toBe(1);
  });

  it('reaches the stack top exactly on thick books, and can dip below the hinge', () => {
    const thick: LeafDims = { ...dims, gutter: 0.384 }; // 1.6 × a 0.24 block
    const pos = new Float32Array((thick.segX + 1) * (thick.segZ + 1) * 3);
    // Half of a thick 0.24 block above the hinge: the small-angle formula would fall short.
    deformLeaf(pos, thick, { ...base, curl: 0, p: 0, liftRight: 0.12 });
    expect(row(pos, 2)[thick.segX][1]).toBeCloseTo(0.03 + 0.12, 3);
    expect(Math.abs(gutterAngle(0.12, 0.384))).toBeLessThan(1.4);
    // A thin left stack below the hinge: the resting left page slopes down out of the spine.
    deformLeaf(pos, thick, { ...base, curl: 0, p: 1, liftLeft: -0.1 });
    const end = row(pos, 2)[thick.segX];
    expect(end[1]).toBeCloseTo(0.03 - 0.1, 3);
    expect(end[0]).toBeLessThan(0);
  });

  it('builds an indexed grid with UVs', () => {
    const g = createLeafGeometry(dims);
    expect(g.getAttribute('position').count).toBe((dims.segX + 1) * (dims.segZ + 1));
    expect(g.getIndex()!.count).toBe(dims.segX * dims.segZ * 6);
    const uv = g.getAttribute('uv');
    expect(uv.getX(0)).toBe(0);
    expect(uv.getY(0)).toBe(1);
  });
});
