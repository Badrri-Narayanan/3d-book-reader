import { useEffect, useMemo } from 'react';
import type { PageText } from '../readers/interfaces/BookReaderAdapter';
import { ReadAloud } from '../services/speech/ReadAloud';
import { useSpeechStore } from '../store/speechStore';

/** One read-aloud controller per open book; voices load asynchronously in most browsers. */
export function useReadAloud(getPageText: (i: number) => Promise<PageText | null>) {
  const ctrl = useMemo(() => new ReadAloud(getPageText), [getPageText]);
  useEffect(() => () => ctrl.dispose(), [ctrl]);

  useEffect(() => {
    const s = useSpeechStore.getState();
    if (!s.supported) return;
    const load = () => s.set({ voices: window.speechSynthesis.getVoices() });
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load);
  }, []);

  return ctrl;
}
