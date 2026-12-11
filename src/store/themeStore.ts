import { create } from 'zustand';
import type { EnvironmentId, ThemeId } from '../types/settings';
import { LocalStorageService } from '../services/storage/LocalStorageService';

interface ThemeState {
  theme: ThemeId;
  environment: EnvironmentId;
  setTheme: (theme: ThemeId) => void;
  setEnvironment: (environment: EnvironmentId) => void;
}

const saved = LocalStorageService.get<{ theme: ThemeId; environment: EnvironmentId }>('theme', { theme: 'realistic', environment: 'desk' });

export const useThemeStore = create<ThemeState>((set, get) => ({
  ...saved,
  setTheme: (theme) => {
    set({ theme });
    LocalStorageService.set('theme', { theme, environment: get().environment });
  },
  setEnvironment: (environment) => {
    set({ environment });
    LocalStorageService.set('theme', { theme: get().theme, environment });
  },
}));
