import { useEffect } from 'react';
import { nextBoundary, timeOfDayAt } from '../three/environments/clock';
import { useEnvironmentStore } from '../store/environmentStore';

/**
 * Keeps the environment store's clockTime in step with the local clock. One timer waits
 * for the next band boundary; timers stall in background tabs and across sleep, so the
 * time is also recomputed whenever the page becomes visible or focused. No polling.
 */
export function useClockTime(): void {
  useEffect(() => {
    let timer = 0;
    const update = () => {
      window.clearTimeout(timer);
      const now = new Date();
      const clockTime = timeOfDayAt(now);
      if (useEnvironmentStore.getState().clockTime !== clockTime) useEnvironmentStore.setState({ clockTime });
      // A second of slack so the timer never fires just before the boundary.
      timer = window.setTimeout(update, nextBoundary(now).getTime() - now.getTime() + 1000);
    };
    const onVisible = () => document.visibilityState === 'visible' && update();
    update();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', update);
    };
  }, []);
}
