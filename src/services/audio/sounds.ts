import {
  SR, addInto, bandpass, brown, highpass, lowpass, makeLoop, mulInPlace, normalize, pink, resonant, rng, roomify, scale, smoothRandom, tone, white,
} from './dsp';

/**
 * Every ambient sound, synthesised from scratch. Beds are seamless loops; events are
 * one-shot variations the engine scatters at random times and positions, so nothing
 * repeats noticeably. All generation is deterministic (seeded) and cached once built.
 */

export type SoundId =
  | 'rain' | 'heavy-rain' | 'rain-window' | 'thunder' | 'ocean' | 'wind' | 'breeze' | 'cold-wind' | 'leaves' | 'birds' | 'seagulls'
  | 'stream' | 'fountain' | 'lake' | 'crickets' | 'night' | 'fire' | 'room' | 'library' | 'pages' | 'clock' | 'cafe' | 'cups'
  | 'coffee-machine' | 'space' | 'chimes' | 'bamboo' | 'magic' | 'music-pad' | 'music-box';

export type Stereo = [Float32Array, Float32Array];

export interface SoundDef {
  id: SoundId;
  label: string;
  group: 'Weather' | 'Water' | 'Nature' | 'Indoor' | 'Fantasy & space' | 'Music';
  bus: 'ambience' | 'music';
  kind: 'bed' | 'events';
  /** Beds: one seamless loop. */
  bed?: () => Stereo;
  /** Events: variations plus the random gap between them (seconds). */
  events?: { make: () => Stereo[]; gap: [number, number]; spread: number };
  /** Default level in mixes. */
  level: number;
}

const secs = (s: number) => Math.round(s * SR);

/** Build a stereo loop of `len` seconds from a per-channel generator, then crossfade it. */
function loop(len: number, gen: (n: number, ch: 0 | 1) => Float32Array, peak = 0.7): Stereo {
  const fade = secs(1.5);
  const n = secs(len) + fade;
  const chs = [gen(n, 0), gen(n, 1)];
  normalize(chs, peak);
  return [makeLoop(chs[0], secs(len), fade), makeLoop(chs[1], secs(len), fade)];
}

const mono = (a: Float32Array, pan = 0): Stereo => [scale(a.slice(), Math.min(1, 1 - pan)), scale(a.slice(), Math.min(1, 1 + pan))];

// ---------------------------------------------------------------- beds

function rainBed(seed: number, drops: number, body: number) {
  return (n: number, ch: 0 | 1) => {
    const r = rng(seed + ch * 101);
    const a = bandpass(pink(n, r), 400, 7000);
    scale(a, body);
    // Individual drops: sparse filtered clicks.
    const d = new Float32Array(n);
    for (let i = 0; i < n; i++) if (r() < drops / SR) d[i] = (r() * 2 - 1) * (0.4 + r());
    addInto(a, resonant(d, 2600 + r() * 800, 1.2), 0.9);
    return a;
  };
}

function waves(n: number, r: () => number, period: number) {
  // Sum of swells: each wave rises over ~40% of its period and recedes slowly.
  const env = new Float32Array(n);
  let t = 0;
  while (t < n) {
    const len = secs(period * (0.8 + r() * 0.4));
    const amp = 0.5 + r() * 0.5;
    for (let i = 0; i < len && t + i < n; i++) {
      const x = i / len;
      env[t + i] += amp * (x < 0.4 ? Math.sin((x / 0.4) * Math.PI * 0.5) : Math.pow(1 - (x - 0.4) / 0.6, 1.6));
    }
    t += Math.round(len * 0.85);
  }
  return env;
}

function crickets(n: number, r: () => number, count: number, gain: number) {
  const out = new Float32Array(n);
  for (let k = 0; k < count; k++) {
    const f = 4200 + r() * 1100;
    const period = 0.45 + r() * 0.5;
    let t = secs(r() * period);
    while (t < n) {
      for (let p = 0; p < 3; p++) {
        const chirp = tone(secs(0.022), f, 0.012, 0.002);
        addInto(out, chirp, gain * (0.5 + r() * 0.5), t + secs(p * 0.034));
      }
      t += secs(period * (0.9 + r() * 0.2));
    }
  }
  return out;
}

function murmur(n: number, r: () => number) {
  // Café babble: many band-limited "voices" with syllable-rate envelopes and pauses.
  const out = new Float32Array(n);
  for (let v = 0; v < 12; v++) {
    const voice = resonant(white(n, r), 350 + r() * 1500, 2.5);
    const syll = smoothRandom(n, 4 + r() * 3, r);
    const phrase = smoothRandom(n, 0.25 + r() * 0.3, r);
    for (let i = 0; i < n; i++) voice[i] *= syll[i] * syll[i] * (phrase[i] > 0.45 ? 1 : 0.15);
    addInto(out, voice, 0.4 + r() * 0.6);
  }
  return lowpass(out, 3200);
}

const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0];

function pad(n: number, ch: 0 | 1) {
  const chords = [
    [130.81, 196.0, 246.94, 329.63], // Cmaj7
    [110.0, 164.81, 220.0, 261.63], // Am7
    [87.31, 174.61, 220.0, 329.63], // Fmaj7
    [98.0, 146.83, 246.94, 293.66], // G6
  ];
  const out = new Float32Array(n);
  const chordLen = secs(16);
  chords.forEach((chord, ci) => {
    const start = ci * chordLen;
    chord.forEach((f, vi) => {
      const detune = 1 + (ch ? 0.0021 : -0.0017) * (vi + 1);
      for (let i = 0; i < chordLen + secs(4); i++) {
        const idx = start + i;
        if (idx >= n) break;
        const t = i / SR;
        const env = Math.min(1, t / 4) * Math.min(1, Math.max(0, (16 + 4 - t) / 5));
        const ph = 2 * Math.PI * f * detune * t;
        out[idx] += (Math.sin(ph) * 0.6 + Math.sin(ph * 2.0) * 0.12 + Math.sin(ph * 0.5) * 0.2) * env * 0.18;
      }
    });
  });
  // Occasional soft bell notes.
  const r = rng(91 + ch);
  for (let t = secs(3); t < n - secs(4); t += secs(5 + r() * 6)) {
    const f = PENTA[Math.floor(r() * PENTA.length)] * 2;
    addInto(out, tone(secs(4), f, 1.4, 0.01), 0.08);
    addInto(out, tone(secs(3), f * 2.01, 0.6, 0.01), 0.025);
  }
  return lowpass(out, 2800);
}

function musicBox(n: number, ch: 0 | 1) {
  const r = rng(404);
  const out = new Float32Array(n);
  const beat = 60 / 76;
  let idx = 2;
  for (let t = 0.4; t < n / SR - 3; t += beat * (r() < 0.25 ? 0.5 : 1)) {
    idx = Math.max(0, Math.min(9, idx + Math.round(r() * 4 - 2)));
    const f = PENTA[idx % 5] * (idx >= 5 ? 4 : 2);
    const note = tone(secs(2.5), f, 0.7, 0.002);
    addInto(note, tone(secs(2.5), f * 3.01, 0.25, 0.002), 0.18);
    addInto(out, note, 0.25 * (ch ? 0.9 + r() * 0.1 : 1), secs(t));
  }
  return out;
}

// ---------------------------------------------------------------- event makers

const variations = (count: number, seed: number, make: (r: () => number) => Stereo): Stereo[] => Array.from({ length: count }, (_, i) => make(rng(seed + i * 17)));

function birdCall(r: () => number): Stereo {
  const n = secs(1.6);
  const out = new Float32Array(n);
  const notes = 2 + Math.floor(r() * 5);
  const base = 2200 + r() * 2200;
  const style = r();
  let t = 0;
  for (let k = 0; k < notes; k++) {
    const dur = 0.05 + r() * 0.1;
    const f0 = base * (0.85 + r() * 0.3);
    const f1 = f0 * (style < 0.5 ? 1.35 : 0.7);
    const note = tone(secs(dur), (x) => f0 + (f1 - f0) * (x / dur) + Math.sin(x * 2 * Math.PI * 45) * 120, dur * 0.6, 0.006);
    addInto(out, note, 0.6 + r() * 0.4, secs(t));
    t += dur + 0.02 + r() * 0.08;
  }
  return mono(out, r() * 1.6 - 0.8);
}

function gullCall(r: () => number): Stereo {
  const n = secs(2.2);
  const out = new Float32Array(n);
  const reps = 2 + Math.floor(r() * 3);
  for (let k = 0; k < reps; k++) {
    const dur = 0.32 + r() * 0.12;
    const f0 = 1250 + r() * 250;
    const call = tone(secs(dur), (x) => f0 - 420 * (x / dur) + Math.sin(x * 2 * Math.PI * 9) * 30, dur * 0.7, 0.02, 'saw');
    addInto(out, resonant(call, 2200, 3), 1, secs(k * (dur + 0.06)));
  }
  return roomify(mono(lowpass(out, 4200), r() * 1.4 - 0.7), 0.35) as Stereo;
}

function thunderClap(r: () => number): Stereo {
  const n = secs(7);
  const rum = brown(n, r);
  lowpass(rum, 160 + r() * 140);
  mulInPlace(rum, (i) => {
    const t = i / SR;
    return Math.min(1, t / 0.08) * Math.exp(-t / (1.6 + r() * 0.01)) * (0.7 + 0.3 * Math.sin(t * 7));
  });
  const crack = bandpass(white(secs(0.6), r), 600, 3000);
  mulInPlace(crack, (i) => Math.exp(-i / SR / 0.12));
  addInto(rum, crack, 0.35, secs(0.05));
  return roomify(mono(rum, r() * 0.8 - 0.4), 0.3) as Stereo;
}

function pageTurn(r: () => number): Stereo {
  const n = secs(0.6);
  const a = white(n, r);
  bandpass(a, 900, 5000);
  mulInPlace(a, (i) => {
    const t = i / SR;
    return Math.sin(Math.min(1, t / 0.45) * Math.PI) * (0.6 + 0.4 * Math.sin(t * 90 + r()));
  });
  return mono(scale(a, 0.5), r() - 0.5);
}

function clink(r: () => number): Stereo {
  const n = secs(1.4);
  const out = new Float32Array(n);
  const f = 1900 + r() * 1400;
  for (const [m, g, d] of [[1, 1, 0.35], [2.76, 0.5, 0.18], [5.4, 0.3, 0.08]] as const) addInto(out, tone(n, f * m, d, 0.001), g * 0.5);
  if (r() < 0.4) addInto(out, out.slice(0, secs(0.8)), 0.6, secs(0.12 + r() * 0.1));
  return roomify(mono(out, r() * 1.4 - 0.7), 0.2) as Stereo;
}

function coffeeMachine(r: () => number): Stereo {
  const steam = r() < 0.6;
  const n = secs(steam ? 4.5 : 3.5);
  const a = steam ? resonant(white(n, r), 4200, 0.7) : lowpass(addInto(tone(n, 140, 999, 0.05, 'saw'), white(n, r), 0.6), 900);
  mulInPlace(a, (i) => {
    const t = i / SR;
    const T = n / SR;
    return Math.min(1, t / 0.3) * Math.min(1, (T - t) / 0.6) * (steam ? 0.7 + 0.3 * Math.sin(t * 13) : 0.8 + 0.2 * Math.sin(t * 40));
  });
  return roomify(mono(scale(a, 0.35), r() * 1.2 - 0.6), 0.25) as Stereo;
}

function chime(r: () => number): Stereo {
  const n = secs(5);
  const out = new Float32Array(n);
  const notes = 2 + Math.floor(r() * 4);
  for (let k = 0; k < notes; k++) {
    const f = PENTA[Math.floor(r() * 5)] * 4;
    for (const [m, g, d] of [[1, 1, 2.2], [2.76, 0.35, 0.9], [5.4, 0.15, 0.4]] as const) addInto(out, tone(secs(4), f * m, d, 0.002), g * 0.35, secs(k * (0.15 + r() * 0.35)));
  }
  return roomify(mono(out, r() * 1.6 - 0.8), 0.3) as Stereo;
}

function bambooKnock(r: () => number): Stereo {
  const n = secs(1.2);
  const out = tone(n, 520 + r() * 120, 0.09, 0.001);
  addInto(out, tone(n, 1310, 0.04, 0.001), 0.4);
  const click = highpass(white(secs(0.02), r), 2000);
  addInto(out, click, 0.5);
  return roomify(mono(out, r() - 0.5), 0.4) as Stereo;
}

// ---------------------------------------------------------------- registry

export const SOUNDS: Record<SoundId, SoundDef> = {
  rain: { id: 'rain', label: 'Gentle rain', group: 'Weather', bus: 'ambience', kind: 'bed', level: 0.55, bed: () => loop(24, rainBed(1, 260, 0.6)) },
  'heavy-rain': {
    id: 'heavy-rain', label: 'Heavy rain', group: 'Weather', bus: 'ambience', kind: 'bed', level: 0.5,
    bed: () => loop(24, (n, ch) => { const r = rng(5 + ch); const a = bandpass(white(n, r), 200, 4500); addInto(a, lowpass(brown(n, r), 300), 0.6); return a; }),
  },
  'rain-window': {
    id: 'rain-window', label: 'Rain on glass', group: 'Weather', bus: 'ambience', kind: 'bed', level: 0.5,
    bed: () => loop(24, (n, ch) => { const a = lowpass(rainBed(9, 90, 0.45)(n, ch), 3800); const r = rng(77 + ch); const taps = new Float32Array(n); for (let i = 0; i < n; i++) if (r() < 14 / SR) taps[i] = 1 + r(); addInto(a, resonant(taps, 1700 + r() * 500, 5), 1.1); return a; }),
  },
  thunder: { id: 'thunder', label: 'Distant thunder', group: 'Weather', bus: 'ambience', kind: 'events', level: 0.55, events: { make: () => variations(4, 300, thunderClap), gap: [28, 75], spread: 0.6 } },
  ocean: {
    id: 'ocean', label: 'Ocean waves', group: 'Water', bus: 'ambience', kind: 'bed', level: 0.6,
    bed: () => loop(40, (n, ch) => { const r = rng(21); const env = waves(n, r, 9); const r2 = rng(22 + ch); const body = lowpass(brown(n, r2), 650); const foam = bandpass(pink(n, r2), 900, 6000); for (let i = 0; i < n; i++) { body[i] = body[i] * (0.25 + env[i]) + foam[i] * env[i] * env[i] * 0.9; } return body; }),
  },
  wind: {
    id: 'wind', label: 'Wind', group: 'Weather', bus: 'ambience', kind: 'bed', level: 0.45,
    bed: () => loop(30, (n, ch) => { const r = rng(31 + ch); const a = pink(n, r); resonant(a, 500, 0.7); const gust = smoothRandom(n, 0.25, rng(32), 0.15, 1); return mulInPlace(a, gust); }),
  },
  breeze: {
    id: 'breeze', label: 'Soft breeze', group: 'Nature', bus: 'ambience', kind: 'bed', level: 0.35,
    bed: () => loop(30, (n, ch) => { const r = rng(41 + ch); const a = bandpass(pink(n, r), 300, 2500); return mulInPlace(a, smoothRandom(n, 0.18, rng(42), 0.2, 0.8)); }),
  },
  'cold-wind': {
    id: 'cold-wind', label: 'Mountain wind', group: 'Weather', bus: 'ambience', kind: 'bed', level: 0.4,
    bed: () => loop(30, (n, ch) => { const r = rng(51 + ch); const a = resonant(pink(n, r), 900, 6); addInto(a, resonant(pink(n, r), 1350, 9), 0.6); addInto(a, lowpass(brown(n, r), 400), 0.6); return mulInPlace(a, smoothRandom(n, 0.2, rng(52), 0.1, 1)); }),
  },
  leaves: {
    id: 'leaves', label: 'Rustling leaves', group: 'Nature', bus: 'ambience', kind: 'bed', level: 0.35,
    bed: () => loop(24, (n, ch) => { const r = rng(61 + ch); const a = highpass(white(n, r), 2500); const flutter = smoothRandom(n, 14, r, 0, 1); const gust = smoothRandom(n, 0.3, rng(62), 0, 1); for (let i = 0; i < n; i++) a[i] *= flutter[i] * flutter[i] * gust[i]; return lowpass(a, 9000); }),
  },
  birds: { id: 'birds', label: 'Birdsong', group: 'Nature', bus: 'ambience', kind: 'events', level: 0.35, events: { make: () => variations(10, 500, birdCall), gap: [1.5, 7], spread: 0.9 } },
  seagulls: { id: 'seagulls', label: 'Seagulls', group: 'Nature', bus: 'ambience', kind: 'events', level: 0.3, events: { make: () => variations(5, 600, gullCall), gap: [9, 26], spread: 0.8 } },
  stream: {
    id: 'stream', label: 'Flowing water', group: 'Water', bus: 'ambience', kind: 'bed', level: 0.45,
    bed: () => loop(20, (n, ch) => { const r = rng(71 + ch); const a = bandpass(white(n, r), 700, 4000); const bub = smoothRandom(n, 22, r, 0.2, 1); mulInPlace(a, bub); addInto(a, resonant(white(n, r), 3200, 4), 0.25); return a; }),
  },
  fountain: {
    id: 'fountain', label: 'Water fountain', group: 'Water', bus: 'ambience', kind: 'bed', level: 0.4,
    bed: () => loop(20, (n, ch) => { const r = rng(81 + ch); const a = highpass(white(n, r), 1500); mulInPlace(a, smoothRandom(n, 30, r, 0.4, 1)); const d = new Float32Array(n); for (let i = 0; i < n; i++) if (r() < 60 / SR) d[i] = r() * 2 - 1; addInto(a, resonant(d, 1100 + r() * 900, 8), 2); return a; }),
  },
  lake: {
    id: 'lake', label: 'Lapping lake', group: 'Water', bus: 'ambience', kind: 'bed', level: 0.45,
    bed: () => loop(24, (n, ch) => { const r = rng(91); const env = waves(n, r, 3.2); const a = lowpass(brown(n, rng(92 + ch)), 520); const s = bandpass(white(n, rng(93 + ch)), 1500, 5000); for (let i = 0; i < n; i++) a[i] = a[i] * (0.2 + env[i] * 0.6) + s[i] * env[i] * env[i] * 0.12; return a; }),
  },
  crickets: { id: 'crickets', label: 'Crickets', group: 'Nature', bus: 'ambience', kind: 'bed', level: 0.3, bed: () => loop(15, (n, ch) => crickets(n, rng(101 + ch), 4, 0.5)) },
  night: {
    id: 'night', label: 'Night air', group: 'Nature', bus: 'ambience', kind: 'bed', level: 0.35,
    bed: () => loop(20, (n, ch) => { const r = rng(111 + ch); const a = lowpass(pink(n, r), 900); scale(a, 0.6); addInto(a, lowpass(crickets(n, rng(112 + ch), 3, 0.3), 3500)); return a; }),
  },
  fire: {
    id: 'fire', label: 'Crackling fire', group: 'Indoor', bus: 'ambience', kind: 'bed', level: 0.55,
    bed: () => loop(20, (n, ch) => {
      const r = rng(121 + ch);
      const roar = lowpass(brown(n, r), 380);
      mulInPlace(roar, smoothRandom(n, 1.5, r, 0.5, 1));
      const cr = new Float32Array(n);
      for (let i = 0; i < n; i++) if (r() < 9 / SR) { const amp = r() < 0.1 ? 3 : 0.5 + r(); const len = secs(0.004 + r() * 0.03); for (let j = 0; j < len && i + j < n; j++) cr[i + j] += (r() * 2 - 1) * amp * Math.exp(-j / (len * 0.3)); }
      addInto(roar, bandpass(cr, 900, 6000), 0.7);
      return roar;
    }),
  },
  room: { id: 'room', label: 'Quiet room', group: 'Indoor', bus: 'ambience', kind: 'bed', level: 0.3, bed: () => loop(20, (n, ch) => { const r = rng(131 + ch); const a = lowpass(brown(n, r), 220); addInto(a, lowpass(pink(n, r), 1200), 0.08); return a; }, 0.5) },
  library: { id: 'library', label: 'Library hush', group: 'Indoor', bus: 'ambience', kind: 'bed', level: 0.3, bed: () => loop(24, (n, ch) => { const r = rng(141 + ch); const a = lowpass(brown(n, r), 300); addInto(a, bandpass(pink(n, r), 300, 1800), 0.12); return mulInPlace(a, smoothRandom(n, 0.1, r, 0.7, 1)); }, 0.5) },
  pages: { id: 'pages', label: 'Page turns', group: 'Indoor', bus: 'ambience', kind: 'events', level: 0.3, events: { make: () => variations(6, 700, pageTurn), gap: [10, 35], spread: 0.6 } },
  clock: {
    id: 'clock', label: 'Clock ticking', group: 'Indoor', bus: 'ambience', kind: 'bed', level: 0.22,
    bed: () => loop(10, (n, ch) => { const out = new Float32Array(n); const r = rng(151); for (let t = 0; t < 12; t++) { const tick = tone(secs(0.05), t % 2 ? 1650 : 1900, 0.012, 0.0005); addInto(tick, highpass(white(secs(0.006), r), 3000), 0.6); addInto(out, tick, ch ? 0.85 : 1, secs(t + 0.01)); } return out; }, 0.5),
  },
  cafe: { id: 'cafe', label: 'Café chatter', group: 'Indoor', bus: 'ambience', kind: 'bed', level: 0.4, bed: () => loop(40, (n, ch) => murmur(n, rng(161 + ch * 7))) },
  cups: { id: 'cups', label: 'Cups & spoons', group: 'Indoor', bus: 'ambience', kind: 'events', level: 0.3, events: { make: () => variations(6, 800, clink), gap: [3, 12], spread: 0.8 } },
  'coffee-machine': { id: 'coffee-machine', label: 'Coffee machine', group: 'Indoor', bus: 'ambience', kind: 'events', level: 0.3, events: { make: () => variations(4, 900, coffeeMachine), gap: [22, 55], spread: 0.6 } },
  space: {
    id: 'space', label: 'Space station hum', group: 'Fantasy & space', bus: 'ambience', kind: 'bed', level: 0.4,
    bed: () => loop(40, (n, ch) => { const out = lowpass(brown(n, rng(171 + ch)), 120); for (const [f, g] of [[55, 0.3], [82.4, 0.2], [110.6, 0.12]] as const) for (let i = 0; i < n; i++) { const t = i / SR; out[i] += Math.sin(2 * Math.PI * (f + (ch ? 0.07 : -0.05)) * t + Math.sin(t * 0.21) * 2) * g; } const air = resonant(pink(n, rng(172 + ch)), 320, 2); mulInPlace(air, smoothRandom(n, 0.08, rng(173), 0.2, 1)); addInto(out, air, 0.5); return out; }),
  },
  chimes: { id: 'chimes', label: 'Wind chimes', group: 'Fantasy & space', bus: 'ambience', kind: 'events', level: 0.25, events: { make: () => variations(6, 1000, chime), gap: [6, 18], spread: 0.8 } },
  bamboo: { id: 'bamboo', label: 'Bamboo fountain', group: 'Water', bus: 'ambience', kind: 'events', level: 0.3, events: { make: () => variations(3, 1100, bambooKnock), gap: [14, 32], spread: 0.4 } },
  magic: {
    id: 'magic', label: 'Arcane shimmer', group: 'Fantasy & space', bus: 'ambience', kind: 'bed', level: 0.3,
    bed: () => loop(30, (n, ch) => { const r = rng(181 + ch); const out = resonant(pink(n, r), 2400, 1.5); scale(out, 0.15); mulInPlace(out, smoothRandom(n, 0.12, r, 0.3, 1)); for (let t = secs(0.5); t < n - secs(2); t += secs(0.4 + r() * 1.6)) addInto(out, tone(secs(1.5), 2000 + r() * 4000, 0.35, 0.004), 0.12 + r() * 0.1, t); return roomify([out, out], 0.35)[ch]; }),
  },
  'music-pad': { id: 'music-pad', label: 'Ambient pad', group: 'Music', bus: 'music', kind: 'bed', level: 0.45, bed: () => loop(64, (n, ch) => roomify([pad(n, ch)], 0.4)[0]) },
  'music-box': { id: 'music-box', label: 'Music box', group: 'Music', bus: 'music', kind: 'bed', level: 0.35, bed: () => loop(32, (n, ch) => roomify([musicBox(n, ch)], 0.45)[0]) },
};

export const SOUND_GROUPS = ['Weather', 'Water', 'Nature', 'Indoor', 'Fantasy & space', 'Music'] as const;
