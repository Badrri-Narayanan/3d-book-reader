/**
 * Small DSP toolkit for synthesising ambience offline. Everything is generated from noise
 * and oscillators — no recordings — so there is nothing to license or download.
 */
export const SR = 44100;

/** Deterministic PRNG so a sound is identical every time it's built (and cacheable). */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

export const white = (n: number, r: () => number) => {
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = r() * 2 - 1;
  return a;
};

/** Pink noise (Paul Kellet's economical filter). */
export const pink = (n: number, r: () => number) => {
  const a = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    a[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return a;
};

/** Brown (red) noise: integrated white noise, deep and rumbling. */
export const brown = (n: number, r: () => number) => {
  const a = new Float32Array(n);
  let last = 0;
  for (let i = 0; i < n; i++) {
    last = (last + 0.02 * (r() * 2 - 1)) / 1.02;
    a[i] = last * 3.5;
  }
  return a;
};

/** One-pole filters (cheap, stable, good enough for ambience shaping). */
export function lowpass(a: Float32Array, hz: number) {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / SR);
  let y = 0;
  for (let i = 0; i < a.length; i++) a[i] = y += k * (a[i] - y);
  return a;
}
export function highpass(a: Float32Array, hz: number) {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / SR);
  let y = 0;
  for (let i = 0; i < a.length; i++) {
    y += k * (a[i] - y);
    a[i] -= y;
  }
  return a;
}
export const bandpass = (a: Float32Array, lo: number, hi: number) => lowpass(highpass(a, lo), hi);

/** Biquad band-pass for resonant/tonal shaping (RBJ cookbook). */
export function resonant(a: Float32Array, hz: number, q: number) {
  const w = (2 * Math.PI * hz) / SR;
  const alpha = Math.sin(w) / (2 * q);
  const b0 = alpha, b2 = -alpha, a0 = 1 + alpha, a1 = -2 * Math.cos(w), a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = (b0 * x + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    a[i] = y;
  }
  return a;
}

/** Smooth random envelope (values 0..1) changing at roughly `rate` Hz. */
export function smoothRandom(n: number, rate: number, r: () => number, min = 0, max = 1) {
  const a = new Float32Array(n);
  const step = Math.max(1, Math.round(SR / rate));
  let from = r(), to = r();
  for (let i = 0; i < n; i++) {
    const t = (i % step) / step;
    if (i % step === 0 && i) {
      from = to;
      to = r();
    }
    const s = t * t * (3 - 2 * t);
    a[i] = min + (from + (to - from) * s) * (max - min);
  }
  return a;
}

export const mulInPlace = (a: Float32Array, b: Float32Array | ((i: number) => number)) => {
  for (let i = 0; i < a.length; i++) a[i] *= typeof b === 'function' ? b(i) : b[i];
  return a;
};
export const addInto = (a: Float32Array, b: Float32Array, gain = 1, offset = 0) => {
  for (let i = 0; i < b.length && i + offset < a.length; i++) if (i + offset >= 0) a[i + offset] += b[i] * gain;
  return a;
};
export const scale = (a: Float32Array, g: number) => mulInPlace(a, () => g);

/** Exponentially decaying burst/partial helpers for events. */
export function tone(n: number, hz: number | ((t: number) => number), decay: number, attack = 0.002, wave: 'sine' | 'tri' | 'saw' = 'sine') {
  const a = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = typeof hz === 'function' ? hz(t) : hz;
    phase += (2 * Math.PI * f) / SR;
    const p = phase / (2 * Math.PI);
    const v = wave === 'sine' ? Math.sin(phase) : wave === 'tri' ? 1 - 4 * Math.abs(Math.round(p - 0.25) - (p - 0.25)) : 2 * (p - Math.floor(p + 0.5));
    const env = Math.min(1, t / attack) * Math.exp(-t / decay);
    a[i] = v * env;
  }
  return a;
}

/** Crossfade the tail into the head so the buffer loops without a seam. */
export function makeLoop(ch: Float32Array, loopLen: number, fade: number): Float32Array {
  const out = ch.slice(0, loopLen);
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    out[i] = ch[i] * t + ch[loopLen + i] * (1 - t);
  }
  return out;
}

export function normalize(chs: Float32Array[], peak = 0.8) {
  let m = 1e-6;
  for (const c of chs) for (let i = 0; i < c.length; i++) m = Math.max(m, Math.abs(c[i]));
  const g = peak / m;
  for (const c of chs) for (let i = 0; i < c.length; i++) c[i] *= g;
  return chs;
}

/** Cheap stereo "room": a few decaying delay taps, different per channel. */
export function roomify(chs: Float32Array[], amount = 0.25, r = rng(7)) {
  return chs.map((c, ch) => {
    const out = c.slice();
    for (let k = 0; k < 6; k++) {
      const d = Math.round((0.023 + r() * 0.09 + ch * 0.011) * SR * (1 + k * 0.6));
      const g = amount * Math.pow(0.55, k);
      for (let i = d; i < out.length; i++) out[i] += c[i - d] * g;
    }
    return out;
  });
}
