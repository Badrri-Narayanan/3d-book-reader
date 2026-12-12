import { describe, expect, it } from 'vitest';
import { SOUNDS, type SoundId } from '../../src/services/audio/sounds';
import { SR, makeLoop } from '../../src/services/audio/dsp';
import { splitSentences } from '../../src/services/speech/sentences';

describe('synthesised ambience', () => {
  it('builds every sound as finite, bounded stereo audio', () => {
    const timings: Record<string, number> = {};
    for (const id of Object.keys(SOUNDS) as SoundId[]) {
      const def = SOUNDS[id];
      const t0 = performance.now();
      const clips = def.kind === 'bed' ? [def.bed!()] : def.events!.make();
      timings[id] = Math.round(performance.now() - t0);
      expect(clips.length).toBeGreaterThan(0);
      for (const [l, r] of clips) {
        expect(l.length).toBe(r.length);
        expect(l.length).toBeGreaterThan(SR * 0.01);
        let peak = 0;
        for (let i = 0; i < l.length; i += 97) {
          expect(Number.isFinite(l[i]) && Number.isFinite(r[i])).toBe(true);
          peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
        }
        expect(peak).toBeGreaterThan(0.001);
        expect(peak).toBeLessThan(2.5);
      }
    }
    console.info('sound build ms', timings);
  }, 60_000);

  it('crossfades loop ends so playback wraps without a jump', () => {
    const n = 1000;
    const src = new Float32Array(n + 200).map((_, i) => Math.sin(i / 7));
    const loop = makeLoop(src, n, 200);
    expect(loop.length).toBe(n);
    // The wrap point (end → start) is continuous: start ≈ what followed the end.
    expect(Math.abs(loop[0] - src[n])).toBeLessThan(0.05);
  });
});

describe('sentences for read-aloud', () => {
  it('splits with offsets and chunks very long sentences', () => {
    const text = 'First sentence. Second one here! And a third? ' + 'word, '.repeat(120);
    const s = splitSentences(text, 'en');
    expect(s[0]).toMatchObject({ text: 'First sentence.', start: 0 });
    expect(s[1].text).toBe('Second one here!');
    expect(text.slice(s[1].start, s[1].end)).toBe('Second one here!');
    expect(Math.max(...s.map((x) => x.text.length))).toBeLessThanOrEqual(220);
  });
});
