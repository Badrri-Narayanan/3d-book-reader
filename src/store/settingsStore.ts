import { create } from 'zustand';
import type { LayoutPreference, QualityLevel, QualityPreference, Typography } from '../types/settings';
import { DEFAULT_TYPOGRAPHY } from '../types/settings';
import { LocalStorageService } from '../services/storage/LocalStorageService';
import type { ViewpointId } from '../three/scene/viewpoints';

export type MotionPreference = 'system' | 'reduce' | 'full';

export interface Settings {
  quality: QualityPreference;
  layout: LayoutPreference;
  typography: Typography;
  wheelZoom: boolean;
  motion: MotionPreference;
  autoHideControls: boolean;
  viewpoint: ViewpointId;
}

interface SettingsState extends Settings {
  /** Result of capability detection (not persisted). */
  detectedQuality: QualityLevel;
  /** Set at runtime when sustained low frame rates are measured during animation. */
  runtimeDowngrade: boolean;
  update: (patch: Partial<Settings>) => void;
  setTypography: (patch: Partial<Typography>) => void;
  setDetectedQuality: (q: QualityLevel) => void;
  setRuntimeDowngrade: (v: boolean) => void;
  reset: () => void;
}

const DEFAULTS: Settings = {
  quality: 'auto',
  layout: 'auto',
  typography: DEFAULT_TYPOGRAPHY,
  wheelZoom: false,
  motion: 'system',
  autoHideControls: true,
  viewpoint: 'reading',
};

const saved = LocalStorageService.get<Settings>('settings', DEFAULTS);
saved.typography = { ...DEFAULT_TYPOGRAPHY, ...saved.typography };

export const useSettingsStore = create<SettingsState>((set, get) => {
  const persist = () => {
    const { quality, layout, typography, wheelZoom, motion, autoHideControls, viewpoint } = get();
    LocalStorageService.set<Settings>('settings', { quality, layout, typography, wheelZoom, motion, autoHideControls, viewpoint });
  };
  return {
    ...saved,
    detectedQuality: 'balanced',
    runtimeDowngrade: false,
    update: (patch) => {
      set(patch);
      persist();
    },
    setTypography: (patch) => {
      set({ typography: { ...get().typography, ...patch } });
      persist();
    },
    setDetectedQuality: (detectedQuality) => set({ detectedQuality }),
    setRuntimeDowngrade: (runtimeDowngrade) => set({ runtimeDowngrade }),
    reset: () => {
      set(DEFAULTS);
      persist();
    },
  };
});

const ORDER: QualityLevel[] = ['performance', 'balanced', 'high'];

/** Effective quality: manual choice, or detection (stepped down once if frames were slow). */
export const effectiveQuality = (s: Pick<SettingsState, 'quality' | 'detectedQuality' | 'runtimeDowngrade'>): QualityLevel => {
  if (s.quality !== 'auto') return s.quality;
  const i = ORDER.indexOf(s.detectedQuality);
  return ORDER[Math.max(0, i - (s.runtimeDowngrade ? 1 : 0))];
};

export const prefersReducedMotion = (pref: MotionPreference): boolean => {
  if (pref === 'reduce') return true;
  if (pref === 'full') return false;
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
};
