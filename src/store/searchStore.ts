import { create } from 'zustand';
import type { SearchMatch } from '../services/search/DocumentSearch';
import { useReaderStore } from './readerStore';

export interface SearchState {
  query: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  results: SearchMatch[];
  current: number;
  status: 'idle' | 'searching' | 'done' | 'unavailable';
  progress: number;
  setQuery: (query: string) => void;
  setOptions: (patch: Partial<Pick<SearchState, 'caseSensitive' | 'wholeWord'>>) => void;
  select: (index: number) => void;
  next: () => void;
  prev: () => void;
  reset: () => void;
}

const go = (m: SearchMatch | undefined) => {
  if (m) useReaderStore.getState().nav?.goToPage(m.page);
};

export const useSearchStore = create<SearchState>((set, get) => ({
  query: '',
  caseSensitive: false,
  wholeWord: false,
  results: [],
  current: -1,
  status: 'idle',
  progress: 0,
  setQuery: (query) => set({ query }),
  setOptions: (patch) => set(patch),
  select: (index) => {
    const m = get().results[index];
    if (!m) return;
    set({ current: index });
    go(m);
  },
  next: () => {
    const { results, current } = get();
    if (!results.length) return;
    get().select((current + 1) % results.length);
  },
  prev: () => {
    const { results, current } = get();
    if (!results.length) return;
    get().select((current - 1 + results.length) % results.length);
  },
  reset: () => set({ query: '', results: [], current: -1, status: 'idle', progress: 0 }),
}));
