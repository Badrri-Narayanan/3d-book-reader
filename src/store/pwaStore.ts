import { create } from 'zustand';
import { isDesktop } from '../services/desktop/desktop';

/** Chromium's install prompt event (not yet in the DOM typings). */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  online: boolean;
  installed: boolean;
  installEvent: BeforeInstallPromptEvent | null;
  updateReady: boolean;
  offlineReady: boolean;
  swSupported: boolean;
  set: (patch: Partial<Omit<PwaState, 'set'>>) => void;
}

const standalone = () =>
  typeof window !== 'undefined' && (matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

export const usePwaStore = create<PwaState>((set) => ({
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  installed: standalone() || isDesktop(),
  installEvent: null,
  updateReady: false,
  offlineReady: false,
  swSupported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
  set: (patch) => set(patch),
}));
