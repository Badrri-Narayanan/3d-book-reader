import { useEffect, useState } from 'react';

export interface Viewport {
  width: number;
  height: number;
  orientation: 'portrait' | 'landscape';
  coarsePointer: boolean;
}

const read = (): Viewport => {
  const vv = window.visualViewport;
  // The layout viewport (innerWidth/Height) is what the fixed-position app fills; the visual
  // viewport shrinks with the on-screen keyboard and browser toolbars on mobile.
  const width = Math.round(vv?.width ?? window.innerWidth);
  const height = Math.round(Math.min(window.innerHeight, vv?.height ?? window.innerHeight));
  return {
    width,
    height,
    orientation: width >= height ? 'landscape' : 'portrait',
    coarsePointer: typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
  };
};

/** Tracks the real available viewport: resize, orientation, fullscreen, toolbars, keyboard. */
export function useViewport(): Viewport {
  const [vp, setVp] = useState<Viewport>(read);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const next = read();
        setVp((prev) => (prev.width === next.width && prev.height === next.height && prev.coarsePointer === next.coarsePointer ? prev : next));
      });
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(document.documentElement);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    document.addEventListener('fullscreenchange', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      document.removeEventListener('fullscreenchange', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);
  return vp;
}
