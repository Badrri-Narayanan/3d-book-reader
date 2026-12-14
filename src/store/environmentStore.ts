import { create } from 'zustand';
import type { EnvironmentDef, TimeOfDay } from '../three/environments/types';
import { envOrDefault } from '../three/environments/registry';
import { snapTime, timeOfDayAt } from '../three/environments/clock';
import { LocalStorageService } from '../services/storage/LocalStorageService';
import { useAudioStore } from './audioStore';

/** 'clock' follows the device's local time; 'manual' uses the chosen time of day. */
export type TimeMode = 'manual' | 'clock';

export interface EnvironmentState {
  envId: string;
  /** The last time of day chosen by hand (restored when Auto is turned off). */
  time: TimeOfDay;
  timeMode: TimeMode;
  /** Time of day from the local clock (not persisted; kept current by useClockTime). */
  clockTime: TimeOfDay;
  /** 0.4..1.4 multiplier on environment lighting. */
  brightness: number;
  animations: boolean;
  /** Low-power mode: sky and surface only, no props or particles. */
  minimal: boolean;
  /** Temporary preview from the gallery (not persisted). */
  previewId: string | null;
  /** A time picked while previewing; null follows the current mode. */
  previewTime: TimeOfDay | null;
  set: (patch: Partial<Pick<EnvironmentState, 'envId' | 'time' | 'timeMode' | 'brightness' | 'animations' | 'minimal'>>) => void;
  preview: (id: string | null) => void;
  /** Apply an environment. A given time is a manual choice and turns Auto off. */
  apply: (id: string, time?: TimeOfDay) => void;
}

type Persisted = Pick<EnvironmentState, 'envId' | 'time' | 'timeMode' | 'brightness' | 'animations' | 'minimal'>;
const legacy = LocalStorageService.get<{ environment?: string }>('theme', {}).environment;
const DEFAULTS: Persisted = { envId: legacy === 'clean' ? 'clean' : 'desk', time: 'day', timeMode: 'manual', brightness: 1, animations: true, minimal: false };
// Merge over defaults so fields added later (timeMode) exist for readers with older saved settings.
const saved: Persisted = { ...DEFAULTS, ...LocalStorageService.get<Partial<Persisted>>('environment', {}) };

export const useEnvironmentStore = create<EnvironmentState>((set, get) => {
  const persist = () => {
    const { envId, time, timeMode, brightness, animations, minimal } = get();
    LocalStorageService.set<Persisted>('environment', { envId, time, timeMode, brightness, animations, minimal });
  };
  return {
    ...saved,
    clockTime: timeOfDayAt(new Date()),
    previewId: null,
    previewTime: null,
    set: (patch) => {
      set(patch);
      persist();
    },
    preview: (id) => set({ previewId: id, previewTime: null }),
    apply: (id, time) => {
      const env = envOrDefault(id);
      set({
        envId: env.id,
        time: time && env.times.includes(time) ? time : env.defaultTime,
        ...(time ? { timeMode: 'manual' as const } : {}),
        previewId: null,
        previewTime: null,
      });
      persist();
      // Each environment brings its own soundscape unless the reader locked their own mix.
      const audio = useAudioStore.getState();
      if (!audio.keepMix) audio.setMix(env.sounds);
    },
  };
});

type Resolvable = Pick<EnvironmentState, 'envId' | 'time' | 'timeMode' | 'clockTime' | 'previewId' | 'previewTime'>;

/**
 * The environment actually shown and its time of day. A preview overrides the applied
 * scene; Auto uses the local clock; a time the scene lacks snaps to the nearest it has.
 */
export function resolveEnvironment(s: Resolvable): { env: EnvironmentDef; time: TimeOfDay; auto: boolean } {
  const env = envOrDefault(s.previewId ?? s.envId);
  const picked = s.previewId ? s.previewTime : null;
  const auto = s.timeMode === 'clock' && !picked;
  const wanted = picked ?? (auto ? s.clockTime : s.previewId ? env.defaultTime : s.time);
  return { env, time: snapTime(wanted, env.times), auto };
}

/** React hook: selects primitives so components re-render only when the result changes. */
export function useActiveEnvironment() {
  const envId = useEnvironmentStore((s) => s.envId);
  const time = useEnvironmentStore((s) => s.time);
  const timeMode = useEnvironmentStore((s) => s.timeMode);
  const clockTime = useEnvironmentStore((s) => s.clockTime);
  const previewId = useEnvironmentStore((s) => s.previewId);
  const previewTime = useEnvironmentStore((s) => s.previewTime);
  return resolveEnvironment({ envId, time, timeMode, clockTime, previewId, previewTime });
}
