import { create } from 'zustand';
import type { TimeOfDay } from '../three/environments/types';
import { envOrDefault } from '../three/environments/registry';
import { LocalStorageService } from '../services/storage/LocalStorageService';
import { useAudioStore } from './audioStore';

export interface EnvironmentState {
  envId: string;
  time: TimeOfDay;
  /** 0.4..1.4 multiplier on environment lighting. */
  brightness: number;
  animations: boolean;
  /** Low-power mode: sky and surface only, no props or particles. */
  minimal: boolean;
  /** Temporary preview from the gallery (not persisted). */
  previewId: string | null;
  previewTime: TimeOfDay | null;
  set: (patch: Partial<Pick<EnvironmentState, 'envId' | 'time' | 'brightness' | 'animations' | 'minimal'>>) => void;
  preview: (id: string | null) => void;
  /** Apply an environment at its default (or a given) time of day. */
  apply: (id: string, time?: TimeOfDay) => void;
}

type Persisted = Pick<EnvironmentState, 'envId' | 'time' | 'brightness' | 'animations' | 'minimal'>;
const legacy = LocalStorageService.get<{ environment?: string }>('theme', {}).environment;
const saved = LocalStorageService.get<Persisted>('environment', { envId: legacy === 'clean' ? 'clean' : 'desk', time: 'day', brightness: 1, animations: true, minimal: false });

export const useEnvironmentStore = create<EnvironmentState>((set, get) => {
  const persist = () => {
    const { envId, time, brightness, animations, minimal } = get();
    LocalStorageService.set<Persisted>('environment', { envId, time, brightness, animations, minimal });
  };
  return {
    ...saved,
    previewId: null,
    previewTime: null,
    set: (patch) => {
      set(patch);
      persist();
    },
    preview: (id) => set({ previewId: id, previewTime: id ? envOrDefault(id).defaultTime : null }),
    apply: (id, time) => {
      const env = envOrDefault(id);
      set({ envId: env.id, time: time && env.times.includes(time) ? time : env.defaultTime, previewId: null, previewTime: null });
      persist();
      // Each environment brings its own soundscape unless the reader locked their own mix.
      const audio = useAudioStore.getState();
      if (!audio.keepMix) audio.setMix(env.sounds);
    },
  };
});

/** The environment actually shown (a preview overrides the applied one). */
export const activeEnvironment = (s: EnvironmentState) => {
  const env = envOrDefault(s.previewId ?? s.envId);
  const wanted = s.previewId ? s.previewTime ?? env.defaultTime : s.time;
  return { env, time: env.times.includes(wanted) ? wanted : env.defaultTime };
};
