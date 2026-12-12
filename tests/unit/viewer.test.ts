import { describe, expect, it } from 'vitest';
import { A4_LANDSCAPE, A4_PORTRAIT, bookToFrame, containBox, frameAspectFor, pageToFrame } from '../../src/readers/common/frames';
import { frameWidth, stepZoom } from '../../src/components/viewer/layout';
import { resolveView } from '../../src/store/settingsStore';

describe('A4 presentation frames', () => {
  it('uses portrait or landscape A4 for PDFs by page orientation, natural shape otherwise', () => {
    expect(frameAspectFor('pdf', 612 / 792, 0.7)).toBeCloseTo(A4_PORTRAIT);
    expect(frameAspectFor('pdf', 842 / 595, 0.7)).toBeCloseTo(A4_LANDSCAPE);
    expect(frameAspectFor('pdf', 1, 0.7)).toBeCloseTo(A4_PORTRAIT); // square → portrait sheet
    expect(frameAspectFor('epub', 1, 0.667)).toBeCloseTo(0.667);
    expect(frameAspectFor('cbz', 1.5, 0.64)).toBeCloseTo(0.64);
  });

  it('fits content without stretching: wider content is letterboxed, taller is pillarboxed', () => {
    const [x, y, w, h] = containBox(1, A4_PORTRAIT);
    expect(x).toBe(0);
    expect(w).toBe(1);
    expect(h).toBeCloseTo(A4_PORTRAIT); // square page uses ~70% of the sheet height
    expect(y).toBeCloseTo((1 - A4_PORTRAIT) / 2);
    const [px, , pw] = containBox(0.5, A4_PORTRAIT);
    expect(pw).toBeCloseTo(0.5 / A4_PORTRAIT);
    expect(px).toBeGreaterThan(0);
  });

  it('maps page-local and book-frame rects into the sheet consistently', () => {
    // A US Letter page in an A4-shaped book, shown on an A4 sheet: a full-page rect maps to the content box.
    const letter = 612 / 792;
    const full = pageToFrame([0, 0, 1, 1], letter, A4_PORTRAIT);
    expect(full).toEqual(containBox(letter, A4_PORTRAIT));
    // Book frame → sheet round trip for an identical aspect is the identity.
    const r: [number, number, number, number] = [0.1, 0.2, 0.3, 0.05];
    bookToFrame(r, 0.667, 0.667, 0.667).forEach((v, i) => expect(v).toBeCloseTo(r[i]));
  });
});

describe('viewer zoom and views', () => {
  const base = { zoom: 1, availW: 1000, availH: 800, frameAspect: A4_PORTRAIT, isA4: true, columns: 1 as const, gap: 10 };
  it('computes fit page, fit width and actual size', () => {
    expect(frameWidth({ ...base, zoomMode: 'page' })).toBeCloseTo(800 * A4_PORTRAIT);
    expect(frameWidth({ ...base, zoomMode: 'width' })).toBe(1000);
    expect(frameWidth({ ...base, zoomMode: 'actual' })).toBe(794);
    expect(frameWidth({ ...base, zoomMode: 'custom', zoom: 2 })).toBe(1588);
    expect(frameWidth({ ...base, zoomMode: 'width', columns: 2 })).toBe(495);
  });
  it('steps zoom through browser-like levels', () => {
    expect(stepZoom(1, 1)).toBe(1.1);
    expect(stepZoom(1, -1)).toBe(0.9);
    expect(stepZoom(4, 1)).toBe(4);
  });
  it("resolves 'auto' to single pages on phones held upright and 3D elsewhere", () => {
    expect(resolveView('auto', 390, 844, true)).toBe('single');
    expect(resolveView('auto', 844, 390, true)).toBe('3d');
    expect(resolveView('auto', 1366, 768, false)).toBe('3d');
    expect(resolveView('scroll', 1366, 768, false)).toBe('scroll');
  });
});
