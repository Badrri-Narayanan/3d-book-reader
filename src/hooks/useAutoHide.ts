import { useEffect } from 'react';

/** Hides reading chrome after a period without interaction; any input brings it back. */
export function useAutoHide(enabled: boolean, setVisible: (v: boolean) => void, delay = 3200) {
  useEffect(() => {
    if (!enabled) {
      setVisible(true);
      return;
    }
    let timer = 0;
    const wake = () => {
      setVisible(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setVisible(false), delay);
    };
    wake();
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, wake));
    };
  }, [enabled, setVisible, delay]);
}
