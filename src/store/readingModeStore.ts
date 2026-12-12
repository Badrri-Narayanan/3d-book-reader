import { create } from 'zustand';
import type { ReadingModeId } from '../three/themes/readingModes';
import { LocalStorageService } from '../services/storage/LocalStorageService';

export interface ReadingModeState {
  mode: ReadingModeId;
  /** Night Light: screen-wide warm filter strength, 0..1. */
  warmth: number;
  /** Screen brightness, 0.35..1 (1 = unchanged). */
  brightness: number;
  nightLight: boolean;
  set: (patch: Partial<Pick<ReadingModeState, 'mode' | 'warmth' | 'brightness' | 'nightLight'>>) => void;
}

type Persisted = Pick<ReadingModeState, 'mode' | 'warmth' | 'brightness' | 'nightLight'>;
const saved = LocalStorageService.get<Persisted>('reading-mode', { mode: 'day', warmth: 0.45, brightness: 1, nightLight: false });

export const useReadingModeStore = create<ReadingModeState>((set, get) => ({
  ...saved,
  set: (patch) => {
    set(patch);
    const { mode, warmth, brightness, nightLight } = get();
    LocalStorageService.set<Persisted>('reading-mode', { mode, warmth, brightness, nightLight });
  },
}));
