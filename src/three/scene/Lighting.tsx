import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { ThemeVisuals } from '../themes/types';
import type { QualitySettings } from '../../utils/quality';

/**
 * Static lighting: one shadow-casting key light, a hemisphere fill and (stylized) a cool
 * rim light. Nothing animates, so with demand rendering lighting costs nothing when idle.
 */
export function Lighting({ theme, quality, dim = 1 }: { theme: ThemeVisuals; quality: QualitySettings; dim?: number }) {
  const key = useRef<THREE.DirectionalLight>(null);
  const invalidate = useThree((s) => s.invalidate);
  const s = theme.scene;

  useEffect(() => {
    const light = key.current;
    if (!light) return;
    light.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    light.shadow.map?.dispose();
    light.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    const cam = light.shadow.camera;
    cam.left = -3;
    cam.right = 3;
    cam.top = 3;
    cam.bottom = -3;
    cam.near = 0.5;
    cam.far = 14;
    cam.updateProjectionMatrix();
    light.shadow.bias = -0.0004;
    light.shadow.normalBias = 0.012;
    invalidate();
  }, [quality.shadowMapSize, invalidate]);

  // Softer, lighter shadows: a page casts a diffuse shade on paper, not an ink-dark silhouette.
  useEffect(() => {
    const light = key.current;
    if (!light) return;
    light.shadow.intensity = s.shadow.intensity;
    // Scale the blur with map resolution so softness looks the same at every quality level.
    light.shadow.radius = s.shadow.radius * (quality.shadowMapSize / 2048);
    invalidate();
  }, [s.shadow.intensity, s.shadow.radius, quality.shadowMapSize, invalidate]);

  return (
    <>
      <hemisphereLight args={[s.fill.sky, s.fill.ground, s.fill.intensity * dim]} />
      <ambientLight intensity={s.ambient * dim} />
      <directionalLight ref={key} color={s.key.color} intensity={s.key.intensity * dim} position={s.key.position} castShadow={quality.shadows} />
      {s.rim && <directionalLight color={s.rim.color} intensity={s.rim.intensity * dim} position={s.rim.position} />}
    </>
  );
}
