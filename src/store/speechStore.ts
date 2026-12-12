import { create } from 'zustand';
import { LocalStorageService } from '../services/storage/LocalStorageService';

export interface SpeechState {
  supported: boolean;
  status: 'idle' | 'playing' | 'paused';
  rate: number;
  voiceURI: string | null;
  autoTurn: boolean;
  voices: SpeechSynthesisVoice[];
  page: number;
  sentence: string;
  message: string | null;
  set: (patch: Partial<Omit<SpeechState, 'set'>>) => void;
}

type Persisted = Pick<SpeechState, 'rate' | 'voiceURI' | 'autoTurn'>;
const saved = LocalStorageService.get<Persisted>('speech', { rate: 1, voiceURI: null, autoTurn: true });

export const useSpeechStore = create<SpeechState>((set, get) => ({
  supported: typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window,
  status: 'idle',
  voices: [],
  page: -1,
  sentence: '',
  message: null,
  ...saved,
  set: (patch) => {
    set(patch);
    if ('rate' in patch || 'voiceURI' in patch || 'autoTurn' in patch) {
      const { rate, voiceURI, autoTurn } = get();
      LocalStorageService.set<Persisted>('speech', { rate, voiceURI, autoTurn });
    }
  },
}));
