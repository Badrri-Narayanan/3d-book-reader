import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Palette } from './types';

const ca = new THREE.Color();
const cb = new THREE.Color();
const mixColor = (a: string, b: string, t: number) => `#${ca.set(a).lerp(cb.set(b), t).getHexString()}`;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixVec = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Fog far enough away to be invisible, so "no fog" can blend with "some fog". */
const NO_FOG_NEAR = 200;
const NO_FOG_FAR = 400;

/** Interpolate two palettes (t = 0 → a, 1 → b). A missing sun fades by size; missing fog recedes. */
export function blendPalettes(a: Palette, b: Palette, t: number): Palette {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const sunA = a.sun ?? (b.sun && { ...b.sun, size: 0 });
  const sunB = b.sun ?? (a.sun && { ...a.sun, size: 0 });
  const fogA = a.fog ?? (b.fog && ([b.fog[0], NO_FOG_NEAR, NO_FOG_FAR] as [string, number, number]));
  const fogB = b.fog ?? (a.fog && ([a.fog[0], NO_FOG_NEAR, NO_FOG_FAR] as [string, number, number]));
  return {
    skyTop: mixColor(a.skyTop, b.skyTop, t),
    skyHorizon: mixColor(a.skyHorizon, b.skyHorizon, t),
    skyBottom: mixColor(a.skyBottom, b.skyBottom, t),
    sun: sunA && sunB ? { dir: mixVec(sunA.dir, sunB.dir, t), color: mixColor(sunA.color, sunB.color, t), size: mix(sunA.size, sunB.size, t) } : null,
    stars: mix(a.stars, b.stars, t),
    clouds: mix(a.clouds, b.clouds, t),
    key: { color: mixColor(a.key.color, b.key.color, t), intensity: mix(a.key.intensity, b.key.intensity, t), dir: mixVec(a.key.dir, b.key.dir, t) },
    fill: { sky: mixColor(a.fill.sky, b.fill.sky, t), ground: mixColor(a.fill.ground, b.fill.ground, t), intensity: mix(a.fill.intensity, b.fill.intensity, t) },
    ambient: mix(a.ambient, b.ambient, t),
    fog: fogA && fogB ? [mixColor(fogA[0], fogB[0], t), mix(fogA[1], fogB[1], t), mix(fogA[2], fogB[2], t)] : null,
    exposure: mix(a.exposure, b.exposure, t),
    practical: mix(a.practical, b.practical, t),
  };
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * The palette to draw: when `target` changes and `fade` is on, it eases from what was on
 * screen to the new palette over `seconds`; otherwise it switches at once. Pass a `scope`
 * (e.g. the environment id) so a change of scene switches instantly instead of fading.
 */
export function useBlendedPalette(target: Palette, { fade, seconds = 4, scope }: { fade: boolean; seconds?: number; scope: string }): Palette {
  const [shown, setShown] = useState(target);
  const shownRef = useRef(target);
  const scopeRef = useRef(scope);

  useEffect(() => {
    const from = shownRef.current;
    const sameScope = scopeRef.current === scope;
    scopeRef.current = scope;
    const show = (p: Palette) => {
      shownRef.current = p;
      setShown(p);
    };
    if (!fade || !sameScope || from === target) {
      show(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / (seconds * 1000));
      show(blendPalettes(from, target, smooth(t)));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, fade, seconds, scope]);

  // Never draw a stale palette for a new scene, even for one render.
  return scopeRef.current === scope ? shown : target;
}
