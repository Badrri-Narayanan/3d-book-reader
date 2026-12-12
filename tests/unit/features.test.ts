import { describe, expect, it } from 'vitest';
import { buildPattern, findInPage, rectsForRange, searchDocument } from '../../src/services/search/DocumentSearch';
import type { PageText } from '../../src/readers/interfaces/BookReaderAdapter';
import { isPageImage, naturalCompare, parseComicInfo } from '../../src/readers/comic/ImageArchiveReader';
import { sniffFormat, extensionFormat } from '../../src/services/book/BookImportService';
import { ENVIRONMENTS, ENV_BY_ID, envOrDefault } from '../../src/three/environments/registry';
import { PRESETS } from '../../src/three/environments/presets';
import { SOUNDS } from '../../src/services/audio/sounds';
import { VIEWPOINTS, VIEWPOINT_ORDER } from '../../src/three/scene/viewpoints';
import { READING_MODES } from '../../src/three/themes/readingModes';
import { pickVoice } from '../../src/services/speech/ReadAloud';

const page = (parts: string[]): PageText => {
  let text = '';
  const spans: PageText['spans'] = [];
  parts.forEach((p, i) => {
    if (text) text += ' ';
    const start = text.length;
    text += p;
    spans.push({ start, end: text.length, rect: [0.1, 0.1 + i * 0.05, 0.8, 0.04] });
  });
  return { text, spans };
};

describe('search', () => {
  it('matches case-insensitively across line breaks and returns boxes', () => {
    const p = page(['The Gutter is where', 'pages meet the gutter.']);
    const pattern = buildPattern('where pages')!;
    const m = findInPage(p, 3, pattern);
    expect(m).toHaveLength(1);
    expect(m[0].page).toBe(3);
    // The phrase spans two text runs, so it gets two highlight boxes.
    expect(m[0].rects).toHaveLength(2);
    expect(findInPage(p, 0, buildPattern('gutter')!)).toHaveLength(2);
    expect(findInPage(p, 0, buildPattern('Gutter', { caseSensitive: true })!)).toHaveLength(1);
  });

  it('respects whole-word matching and escapes regex characters', () => {
    const p = page(['cat catalog (cat)']);
    expect(findInPage(p, 0, buildPattern('cat', { wholeWord: true })!)).toHaveLength(2);
    expect(findInPage(p, 0, buildPattern('(cat)')!)).toHaveLength(1);
  });

  it('computes sub-span boxes proportionally', () => {
    const p: PageText = { text: 'abcdefghij', spans: [{ start: 0, end: 10, rect: [0, 0, 1, 0.1] }] };
    const [r] = rectsForRange(p, 2, 5);
    expect(r[0]).toBeCloseTo(0.2);
    expect(r[2]).toBeCloseTo(0.3);
  });

  it('searches a whole document and can be cancelled', async () => {
    const pages = [page(['alpha beta']), page(['nothing']), page(['beta gamma beta'])];
    const res = await searchDocument('beta', 3, async (i) => pages[i]);
    expect(res.map((r) => r.page)).toEqual([0, 2, 2]);
    const ac = new AbortController();
    ac.abort();
    await expect(searchDocument('beta', 3, async (i) => pages[i], { signal: ac.signal })).rejects.toThrow();
  });
});

describe('comics', () => {
  it('orders pages naturally and skips junk', () => {
    const names = ['p10.jpg', 'p2.jpg', 'p1.jpg', '__MACOSX/._p1.jpg', '.hidden.png', 'notes.txt', 'Cover.PNG'];
    expect(names.filter(isPageImage).sort(naturalCompare)).toEqual(['Cover.PNG', 'p1.jpg', 'p2.jpg', 'p10.jpg']);
  });

  it('reads ComicInfo metadata including manga direction', () => {
    const info = parseComicInfo('<ComicInfo><Series>Night Train</Series><Number>3</Number><Writer>A. Author</Writer><Manga>YesAndRightToLeft</Manga><LanguageISO>ja</LanguageISO></ComicInfo>');
    expect(info).toEqual({ title: 'Night Train #3', author: 'A. Author', language: 'ja', rtl: true });
  });

  it('detects comic archives by content, even with the wrong extension', () => {
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]);
    const rar = new Uint8Array([...'Rar!\x1a\x07\x00'].map((c) => c.charCodeAt(0)));
    expect(sniffFormat(zip, 'x.cbz')).toBe('cbz');
    expect(sniffFormat(rar, 'x.cbr')).toBe('cbr');
    expect(sniffFormat(zip, 'mislabelled.cbr')).toBe('cbz');
    expect(extensionFormat('Book.CBR')).toBe('cbr');
  });
});

describe('environments, presets and viewpoints', () => {
  it('has 16 scenarios plus the 3 classic looks, all internally consistent', () => {
    expect(ENVIRONMENTS.filter((e) => !e.legacy)).toHaveLength(16);
    for (const e of ENVIRONMENTS) {
      expect(e.times).toContain(e.defaultTime);
      for (const t of e.times) {
        const p = e.palette(t);
        expect(p.skyTop).toMatch(/^#/);
        expect(p.key.intensity).toBeGreaterThan(0);
      }
      for (const s of e.sounds) expect(SOUNDS[s.id]).toBeDefined();
    }
    expect(envOrDefault('nope').id).toBe('desk');
  });

  it('presets reference real environments, sounds and reading modes', () => {
    expect(PRESETS.map((p) => p.label)).toEqual(['Deep Focus', 'Relaxation', 'Cozy Reading', 'Study Mode', 'Sleep Reading']);
    for (const p of PRESETS) {
      expect(ENV_BY_ID[p.env]).toBeDefined();
      expect(ENV_BY_ID[p.env].times).toContain(p.time);
      expect(READING_MODES[p.readingMode]).toBeDefined();
      for (const s of p.mix) expect(SOUNDS[s.id]).toBeDefined();
    }
  });

  it('defines every required camera viewpoint', () => {
    for (const id of ['classic', 'top', 'desk', 'hand', 'closeup', 'side'] as const) expect(VIEWPOINTS[id]).toBeDefined();
    expect(new Set(VIEWPOINT_ORDER).size).toBe(Object.keys(VIEWPOINTS).length);
    expect(VIEWPOINTS.hand.pose).toBe('hand');
  });
});

describe('read aloud voice selection', () => {
  const v = (name: string, lang: string, extra: Partial<SpeechSynthesisVoice> = {}) => ({ name, lang, voiceURI: name, localService: true, default: false, ...extra }) as SpeechSynthesisVoice;
  it('prefers the book language, then the same primary language, then the default', () => {
    const voices = [v('A', 'en-US', { default: true }), v('B', 'fr-FR'), v('C', 'ja-JP')];
    expect(pickVoice(voices, 'ja', null)?.name).toBe('C');
    expect(pickVoice(voices, 'fr-CA', null)?.name).toBe('B');
    expect(pickVoice(voices, 'de', null)?.name).toBe('A');
    expect(pickVoice(voices, 'ja', 'B')?.name).toBe('B');
  });
});
