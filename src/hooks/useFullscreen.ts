import { useCallback, useEffect, useState } from 'react';

type FsDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void; webkitFullscreenEnabled?: boolean };
type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

/**
 * Fullscreen API with a graceful fallback: where fullscreen is unavailable or refused
 * (iPhone Safari, iframes, permission policy), we switch to a distraction-free mode that
 * hides all chrome instead.
 */
export function useFullscreen() {
  const doc = document as FsDocument;
  const supported = Boolean(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
  const [focusMode, setFocusMode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, [doc]);

  const enter = useCallback(async () => {
    setError(null);
    const el = document.documentElement as FsElement;
    try {
      if (!supported) throw new Error('unsupported');
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      else await el.webkitRequestFullscreen?.();
    } catch {
      setFocusMode(true);
      setError(supported ? 'Fullscreen was blocked by the browser — using focus mode instead.' : null);
    }
  }, [supported]);

  const exit = useCallback(async () => {
    setFocusMode(false);
    try {
      if (doc.fullscreenElement) await document.exitFullscreen();
      else if (doc.webkitFullscreenElement) await doc.webkitExitFullscreen?.();
    } catch {
      /* already exited */
    }
  }, [doc]);

  const toggle = useCallback(() => (isFullscreen || focusMode ? exit() : enter()), [isFullscreen, focusMode, enter, exit]);

  return { supported, isFullscreen, focusMode, immersive: isFullscreen || focusMode, enter, exit, toggle, error, setFocusMode };
}
