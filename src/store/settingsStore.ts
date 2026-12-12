import { create } from 'zustand';
import type { LayoutPreference, QualityLevel, QualityPreference, Typography } from '../types/settings';
import { DEFAULT_TYPOGRAPHY } from '../types/settings';
import { LocalStorageService } from '../services/storage/LocalStorageService';
import type { ViewpointId } from '../three/scene/viewpoints';

export type MotionPreference = 'system' | 'reduce' | 'full';
export type ViewMode = '3d' | 'single' | 'double' | 'scroll';
export type ViewPreference = ViewMode | 'auto';
export type ZoomMode = 'page' | 'width' | 'actual' | 'custom';

export interface Settings {
  quality: QualityPreference;
  layout: LayoutPreference;
  typography: Typography;
  wheelZoom: boolean;
  motion: MotionPreference;
  autoHideControls: boolean;
  viewpoint: ViewpointId;
  /** How pages are presented: the 3D book or a conventional viewer. */
  view: ViewPreference;
  zoomMode: ZoomMode;
  /** Zoom factor when zoomMode is 'custom' (1 = actual size). */
  zoom: number;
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
  view: 'auto',
  zoomMode: 'page',
  zoom: 1,
};

const saved = LocalStorageService.get<Settings>('settings', DEFAULTS);
saved.typography = { ...DEFAULT_TYPOGRAPHY, ...saved.typography };

export const useSettingsStore = create<SettingsState>((set, get) => {
  const persist = () => {
    const { quality, layout, typography, wheelZoom, motion, autoHideControls, viewpoint, view, zoomMode, zoom } = get();
    LocalStorageService.set<Settings>('settings', { quality, layout, typography, wheelZoom, motion, autoHideControls, viewpoint, view, zoomMode, zoom });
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

/**
 * Resolve 'auto': phones held upright get the conventional single-page viewer (easiest to
 * read on a narrow screen); everything else gets the 3D book. An explicit choice always wins.
 */
export function resolveView(pref: ViewPreference, vw: number, vh: number, coarse: boolean): ViewMode {
  if (pref !== 'auto') return pref;
  return coarse && vw < 600 && vh > vw ? 'single' : '3d';
}
