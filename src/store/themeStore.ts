import { create } from 'zustand';
import type { ThemeId } from '../types/settings';
import { LocalStorageService } from '../services/storage/LocalStorageService';
import { useEnvironmentStore } from './environmentStore';

interface ThemeState {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
}

const saved = LocalStorageService.get<{ theme: ThemeId }>('theme', { theme: 'realistic' });

export const useThemeStore = create<ThemeState>((set) => ({
  theme: saved.theme,
  setTheme: (theme) => {
    set({ theme });
    LocalStorageService.set('theme', { theme });
    // Each book style has a matching "home" surrounding; swap only between those two.
    const env = useEnvironmentStore.getState();
    if (theme === 'stylized' && env.envId === 'desk') env.apply('studio');
    if (theme === 'realistic' && env.envId === 'studio') env.apply('desk');
  },
}));
