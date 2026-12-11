import { describe, expect, it } from 'vitest';
import { currentPageFor, locateAt, spreadPages } from '../../src/store/readerStore';
import { decideLayout } from '../../src/utils/layout';
import { sniffFormat } from '../../src/services/book/BookImportService';
import { computeFraming } from '../../src/three/scene/CameraController';
import { computeBookDims } from '../../src/three/book/BookDimensions';
import { RealisticTheme } from '../../src/three/themes/RealisticTheme';
import { parseHash } from '../../src/app/router';
import { titleFromFileName } from '../../src/readers/common/DocumentMetadata';
import { detectQuality, type DeviceProfile } from '../../src/utils/quality';

describe('spreads and positions', () => {
  it('maps leaf positions to visible pages', () => {
    expect(spreadPages(0, 10)).toEqual({ left: null, right: 0 });
    expect(spreadPages(1, 10)).toEqual({ left: 1, right: 2 });
    expect(spreadPages(5, 10)).toEqual({ left: 9, right: null });
    expect(spreadPages(5, 11)).toEqual({ left: 9, right: 10 });
  });

  it('round-trips page → position/focus → page in single layout', () => {
    for (let page = 0; page < 9; page++) {
      const { position, focus } = locateAt(page);
      expect(currentPageFor(position, focus, 'single', 9)).toBe(page);
    }
  });

  it('reports the left page of a spread as current in double layout', () => {
    expect(currentPageFor(3, 'right', 'double', 20)).toBe(5);
    expect(currentPageFor(0, 'left', 'double', 20)).toBe(0);
  });
});

describe('responsive layout', () => {
  it('uses a single page in portrait and on small landscape phones', () => {
    expect(decideLayout('auto', 390, 844, 0.667)).toBe('single');
    expect(decideLayout('auto', 768, 1024, 0.707)).toBe('single');
    expect(decideLayout('auto', 844, 390, 0.667)).toBe('single');
  });
  it('uses a spread on tablets in landscape, laptops and desktops', () => {
    expect(decideLayout('auto', 1024, 768, 0.667)).toBe('double');
    expect(decideLayout('auto', 1366, 768, 0.707)).toBe('double');
    expect(decideLayout('auto', 1920, 1080, 0.707)).toBe('double');
  });
  it('respects a manual preference', () => {
    expect(decideLayout('double', 390, 844, 0.667)).toBe('double');
    expect(decideLayout('single', 1920, 1080, 0.667)).toBe('single');
  });
});

describe('camera framing', () => {
  const dims = computeBookDims(0.7, 300, RealisticTheme);
  const base = { dims, layout: 'double' as const, focus: 'right' as const, open: true, fov: 34, polar: 0.5, chrome: 0.1 };
  it('stands further back on narrow screens and closer for a single page', () => {
    const wide = computeFraming({ ...base, aspect: 16 / 9 });
    const narrow = computeFraming({ ...base, aspect: 9 / 16 });
    expect(narrow.distance).toBeGreaterThan(wide.distance);
    const single = computeFraming({ ...base, aspect: 9 / 16, layout: 'single' });
    expect(single.distance).toBeLessThan(narrow.distance);
    expect(single.target.x).toBeGreaterThan(0);
    expect(computeFraming({ ...base, aspect: 9 / 16, layout: 'single', focus: 'left' }).target.x).toBeLessThan(0);
  });
});

describe('misc', () => {
  it('sniffs formats by content', () => {
    const bytes = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
    expect(sniffFormat(bytes('%PDF-1.7\n...'), 'x.pdf')).toBe('pdf');
    expect(sniffFormat(bytes('PK\x03\x04....mimetypeapplication/epub+zip'), 'x.epub')).toBe('epub');
    expect(sniffFormat(bytes('hello'), 'x.pdf')).toBeNull();
  });
  it('parses hash routes', () => {
    expect(parseHash('#/read/abc-123')).toEqual({ name: 'read', bookId: 'abc-123' });
    expect(parseHash('')).toEqual({ name: 'library' });
  });
  it('derives a title from a file name', () => {
    expect(titleFromFileName('my_great-book.pdf')).toBe('My Great Book');
  });
  it('detects quality from capabilities, not device type', () => {
    const p: DeviceProfile = { renderer: 'Apple M2', maxTextureSize: 16384, dpr: 2, cores: 8, memoryGb: 8, touch: false, screenArea: 0, webgl2: true };
    expect(detectQuality(p)).toBe('high');
    expect(detectQuality({ ...p, renderer: 'Google SwiftShader', cores: 4 })).toBe('performance');
    expect(detectQuality({ ...p, renderer: 'Adreno (TM) 740', cores: 8, touch: true, dpr: 3 })).toBe('balanced');
  });
});
