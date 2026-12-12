import { SOUNDS, type SoundId, type Stereo } from './sounds';
import { SR } from './dsp';

export interface MixLayer {
  id: SoundId;
  /** 0..1 relative level of this layer. */
  volume: number;
}

export interface Levels {
  master: number;
  ambience: number;
  music: number;
  muted: boolean;
}

interface Layer {
  id: SoundId;
  gain: GainNode;
  stop: () => void;
}

type Ctx = AudioContext;
const AC: typeof AudioContext | undefined = typeof window !== 'undefined' ? window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext : undefined;

/**
 * Ambient soundscape mixer on the Web Audio API.
 *
 *   layer gains ─┬─▶ ambience bus ─┐
 *                └─▶ music bus ────┴─▶ master ─▶ mute ─▶ speakers/headphones
 *
 * Beds loop seamlessly from a random offset; event layers (birds, thunder, cups…) are
 * scattered at random times with random stereo placement. Buffers are synthesised once
 * in a worker and reused across environment switches. The AudioContext is created only
 * from a user gesture, respecting browser autoplay rules.
 */
export class AmbientEngine {
  readonly supported = Boolean(AC);
  private ctx: Ctx | null = null;
  private master!: GainNode;
  private mute!: GainNode;
  private buses!: Record<'ambience' | 'music', GainNode>;
  private layers = new Map<SoundId, Layer>();
  private buffers = new Map<SoundId, Promise<AudioBuffer[]>>();
  private worker: Worker | null = null;
  private pending = new Map<number, { resolve: (c: Stereo[]) => void; reject: (e: Error) => void }>();
  private reqId = 0;
  private levels: Levels = { master: 0.8, ambience: 1, music: 0.6, muted: false };
  private desired: MixLayer[] = [];
  private running = false;

  get isRunning(): boolean {
    return this.running;
  }

  /** Must be called from a click/tap handler the first time. */
  async start(): Promise<void> {
    if (!AC) throw new Error('Web Audio is not supported in this browser.');
    if (!this.ctx) {
      this.ctx = new AC({ latencyHint: 'playback' });
      this.mute = this.ctx.createGain();
      this.master = this.ctx.createGain();
      this.buses = { ambience: this.ctx.createGain(), music: this.ctx.createGain() };
      this.buses.ambience.connect(this.master);
      this.buses.music.connect(this.master);
      this.master.connect(this.mute);
      this.mute.connect(this.ctx.destination);
      this.applyLevels(0);
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.running = true;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(this.levels.master, this.ctx.currentTime, 0.4);
    await this.sync();
  }

  /** Fade out and suspend (keeps layers so Play resumes exactly). */
  async pause(): Promise<void> {
    if (!this.ctx || !this.running) return;
    this.running = false;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    await new Promise((r) => setTimeout(r, 450));
    if (!this.running) await this.ctx.suspend();
  }

  /** Fade out and remove every layer. */
  async stop(): Promise<void> {
    await this.pause();
    [...this.layers.keys()].forEach((id) => this.removeLayer(id, 0.01));
  }

  setLevels(levels: Partial<Levels>): void {
    this.levels = { ...this.levels, ...levels };
    this.applyLevels(0.12);
  }

  /** Set the full mix: layers fade in/out and existing ones change level smoothly. */
  async setMix(mix: MixLayer[]): Promise<void> {
    this.desired = mix.filter((m) => SOUNDS[m.id]);
    if (this.running) await this.sync();
  }

  /** Warm the cache for a mix (e.g. while previewing an environment). */
  preload(ids: SoundId[]): void {
    ids.forEach((id) => void this.load(id).catch(() => undefined));
  }

  private applyLevels(time: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.mute.gain.setTargetAtTime(this.levels.muted ? 0 : 1, t, 0.05);
    if (this.running) this.master.gain.setTargetAtTime(this.levels.master, t, time || 0.01);
    this.buses.ambience.gain.setTargetAtTime(this.levels.ambience, t, time || 0.01);
    this.buses.music.gain.setTargetAtTime(this.levels.music, t, time || 0.01);
  }

  private async sync() {
    if (!this.ctx) return;
    const want = new Map(this.desired.map((m) => [m.id, m.volume]));
    for (const id of [...this.layers.keys()]) if (!want.has(id)) this.removeLayer(id, 1.2);
    await Promise.all(
      [...want].map(async ([id, volume]) => {
        const existing = this.layers.get(id);
        const level = volume * SOUNDS[id].level;
        if (existing) {
          existing.gain.gain.setTargetAtTime(level, this.ctx!.currentTime, 0.25);
          return;
        }
        const buffers = await this.load(id).catch((e) => {
          console.error(`[Bookscape] Could not build sound "${id}"`, e);
          return null;
        });
        if (!buffers || !this.ctx || this.layers.has(id) || !this.desired.some((m) => m.id === id)) return;
        this.addLayer(id, buffers, level);
      }),
    );
  }

  private addLayer(id: SoundId, buffers: AudioBuffer[], level: number) {
    const ctx = this.ctx!;
    const def = SOUNDS[id];
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.buses[def.bus]);
    gain.gain.setTargetAtTime(level, ctx.currentTime, 0.8);
    let stop: () => void;
    if (def.kind === 'bed') {
      const src = ctx.createBufferSource();
      src.buffer = buffers[0];
      src.loop = true;
      src.connect(gain);
      src.start(0, Math.random() * buffers[0].duration);
      stop = () => {
        try {
          src.stop();
        } catch {
          /* already stopped */
        }
        src.disconnect();
      };
    } else {
      const ev = def.events!;
      let timer = 0;
      let alive = true;
      const fire = () => {
        if (!alive) return;
        if (this.running) {
          const src = ctx.createBufferSource();
          src.buffer = buffers[Math.floor(Math.random() * buffers.length)];
          const pan = ctx.createStereoPanner();
          pan.pan.value = (Math.random() * 2 - 1) * ev.spread;
          const g = ctx.createGain();
          g.gain.value = 0.55 + Math.random() * 0.45;
          src.connect(g).connect(pan).connect(gain);
          src.onended = () => {
            src.disconnect();
            pan.disconnect();
            g.disconnect();
          };
          src.start();
        }
        timer = window.setTimeout(fire, (ev.gap[0] + Math.random() * (ev.gap[1] - ev.gap[0])) * 1000);
      };
      timer = window.setTimeout(fire, (0.3 + Math.random() * ev.gap[0]) * 1000);
      stop = () => {
        alive = false;
        window.clearTimeout(timer);
      };
    }
    this.layers.set(id, { id, gain, stop });
  }

  private removeLayer(id: SoundId, fade: number) {
    const layer = this.layers.get(id);
    if (!layer || !this.ctx) return;
    this.layers.delete(id);
    layer.gain.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 3);
    window.setTimeout(() => {
      layer.stop();
      layer.gain.disconnect();
    }, fade * 1000 + 200);
  }

  private load(id: SoundId): Promise<AudioBuffer[]> {
    let p = this.buffers.get(id);
    if (!p) {
      p = this.build(id).then((clips) => clips.map(([l, r]) => {
        const b = new AudioBuffer({ length: l.length, numberOfChannels: 2, sampleRate: SR });
        b.copyToChannel(l as Float32Array<ArrayBuffer>, 0);
        b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
        return b;
      }));
      p.catch(() => this.buffers.delete(id));
      this.buffers.set(id, p);
    }
    return p;
  }

  private build(id: SoundId): Promise<Stereo[]> {
    if (typeof Worker !== 'undefined') {
      if (!this.worker) {
        this.worker = new Worker(new URL('./soundWorker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e: MessageEvent<{ req: number; clips?: Stereo[]; error?: string }>) => {
          const p = this.pending.get(e.data.req);
          if (!p) return;
          this.pending.delete(e.data.req);
          if (e.data.clips) p.resolve(e.data.clips);
          else p.reject(new Error(e.data.error ?? 'Sound generation failed'));
        };
      }
      const req = ++this.reqId;
      return new Promise((resolve, reject) => {
        this.pending.set(req, { resolve, reject });
        this.worker!.postMessage({ id, req });
      });
    }
    // Fallback: build on the main thread.
    const def = SOUNDS[id];
    return Promise.resolve(def.kind === 'bed' ? [def.bed!()] : def.events!.make());
  }
}

/** One engine for the whole app: sound keeps playing across page turns and fullscreen. */
export const ambient = new AmbientEngine();
