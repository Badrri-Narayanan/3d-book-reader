import { create } from 'zustand';
import { ambient, type Levels, type MixLayer } from '../services/audio/AmbientEngine';
import type { SoundId } from '../services/audio/sounds';
import { LocalStorageService } from '../services/storage/LocalStorageService';

export interface AudioState extends Levels {
  playing: boolean;
  starting: boolean;
  mix: MixLayer[];
  /** Keep the custom mix when switching environments (otherwise each environment brings its own). */
  keepMix: boolean;
  error: string | null;
  play: () => Promise<void>;
  pause: () => Promise<void>;
  stop: () => Promise<void>;
  setLevels: (patch: Partial<Levels>) => void;
  setMix: (mix: MixLayer[]) => void;
  setLayer: (id: SoundId, volume: number) => void;
  removeLayer: (id: SoundId) => void;
  setKeepMix: (keep: boolean) => void;
}

type Persisted = Pick<AudioState, 'master' | 'ambience' | 'music' | 'muted' | 'mix' | 'keepMix'>;
const saved = LocalStorageService.get<Persisted>('audio', { master: 0.7, ambience: 1, music: 0.6, muted: false, mix: [{ id: 'room', volume: 0.6 }], keepMix: false });

export const useAudioStore = create<AudioState>((set, get) => {
  const persist = () => {
    const { master, ambience, music, muted, mix, keepMix } = get();
    LocalStorageService.set<Persisted>('audio', { master, ambience, music, muted, mix, keepMix });
  };
  ambient.setLevels(saved);
  void ambient.setMix(saved.mix);
  return {
    ...saved,
    playing: false,
    starting: false,
    error: null,
    // Only ever called from a click: browsers require a user gesture to start audio.
    play: async () => {
      if (!ambient.supported) {
        set({ error: 'This browser does not support the Web Audio API.' });
        return;
      }
      set({ starting: true, error: null });
      try {
        await ambient.start();
        set({ playing: true });
      } catch (e) {
        set({ error: e instanceof Error ? e.message : 'Audio could not start.' });
      } finally {
        set({ starting: false });
      }
    },
    pause: async () => {
      set({ playing: false });
      await ambient.pause();
    },
    stop: async () => {
      set({ playing: false });
      await ambient.stop();
      await ambient.setMix(get().mix);
    },
    setLevels: (patch) => {
      set(patch);
      ambient.setLevels(patch);
      persist();
    },
    setMix: (mix) => {
      set({ mix });
      void ambient.setMix(mix);
      persist();
    },
    setLayer: (id, volume) => {
      const mix = get().mix.some((m) => m.id === id) ? get().mix.map((m) => (m.id === id ? { ...m, volume } : m)) : [...get().mix, { id, volume }];
      get().setMix(mix);
    },
    removeLayer: (id) => get().setMix(get().mix.filter((m) => m.id !== id)),
    setKeepMix: (keepMix) => {
      set({ keepMix });
      persist();
    },
  };
});
