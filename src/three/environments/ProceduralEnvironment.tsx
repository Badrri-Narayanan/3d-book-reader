import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment as DreiEnvironment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import type { EnvironmentDef, TimeOfDay } from './types';
import type { QualitySettings } from '../../utils/quality';
import { Sky } from './Sky';
import { Ground } from './Ground';
import { Props } from './Props';
import { Particles } from './Particles';
import { envTime } from './shared';
import { useBlendedPalette } from './paletteBlend';

interface Props {
  env: EnvironmentDef;
  time: TimeOfDay;
  quality: QualitySettings;
  brightness: number;
  animations: boolean;
  minimal: boolean;
  /** Reading-mode dimming (dark modes lower the surroundings). */
  dim: number;
  /** Crossfade sky and light when the time of day changes (off for reduced motion). */
  fade?: boolean;
}

/** Continuous frames only while something in the scene actually moves (capped at 30 fps). */
function AnimationTicker({ active }: { active: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!active) return;
    let id = 0;
    const tick = () => {
      if (document.visibilityState === 'visible') invalidate();
    };
    id = window.setInterval(tick, 1000 / 30);
    return () => window.clearInterval(id);
  }, [active, invalidate]);
  return null;
}

export function ProceduralEnvironment({ env, time, quality, brightness, animations, minimal, dim, fade = false }: Props) {
  const target = useMemo(() => env.palette(time), [env, time]);
  // Sky and lights ease between times of day; materials and props switch with the target.
  const palette = useBlendedPalette(target, { fade, scope: env.id });
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const key = useRef<THREE.DirectionalLight>(null);
  const animate = animations && !minimal;
  const light = brightness * dim;
  const low = quality.level === 'performance' || minimal;

  useFrame((state) => {
    envTime.value = state.clock.elapsedTime;
  });

  useEffect(() => {
    scene.background = new THREE.Color(palette.skyBottom);
    scene.fog = palette.fog ? new THREE.Fog(palette.fog[0], palette.fog[1], palette.fog[2]) : null;
    scene.environmentIntensity = 0.55 * light;
    gl.toneMappingExposure = palette.exposure;
    invalidate();
    return () => {
      scene.fog = null;
      scene.background = null;
      scene.environmentIntensity = 1;
    };
  }, [scene, gl, palette, light, invalidate]);

  useEffect(() => {
    const k = key.current;
    if (!k) return;
    k.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    k.shadow.map?.dispose();
    k.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    const cam = k.shadow.camera;
    cam.left = cam.bottom = -3;
    cam.right = cam.top = 3;
    cam.near = 0.5;
    cam.far = 16;
    cam.updateProjectionMatrix();
    k.shadow.bias = -0.0004;
    k.shadow.normalBias = 0.012;
    k.shadow.radius = 6 * (quality.shadowMapSize / 2048);
    k.shadow.intensity = 0.6;
    invalidate();
  }, [quality.shadowMapSize, invalidate]);

  const ctx = useMemo(
    () => ({ time, animate, practical: palette.practical * light, shadows: quality.shadows, horizon: target.skyHorizon, wall: env.wall ?? '#4a3a30' }),
    [time, animate, palette.practical, target.skyHorizon, light, quality.shadows, env.wall],
  );

  const keyDir = new THREE.Vector3(...palette.key.dir).normalize().multiplyScalar(6);

  return (
    <>
      <AnimationTicker active={animate && env.animated} />
      <hemisphereLight args={[palette.fill.sky, palette.fill.ground, palette.fill.intensity * light]} />
      <ambientLight intensity={palette.ambient * light} />
      <directionalLight ref={key} color={palette.key.color} intensity={palette.key.intensity * light} position={keyDir} castShadow={quality.shadows} />

      {quality.environment && !low && (
        <DreiEnvironment key={`${env.id}-${time}`} resolution={64} frames={1}>
          {/* Captured once per time of day, so it uses the target palette rather than a frame of the fade. */}
          <Lightformer form="rect" intensity={1.6} color={target.key.color} position={new THREE.Vector3(...target.key.dir).normalize().multiplyScalar(6).toArray()} scale={[4, 3, 1]} />
          <Lightformer form="rect" intensity={0.9} color={target.skyHorizon} position={[0, 2, -6]} scale={[10, 3, 1]} />
          <Lightformer form="rect" intensity={0.5} color={target.skyTop} position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
        </DreiEnvironment>
      )}

      <Sky palette={palette} animate={animate} />
      <Ground env={env} shadows={quality.shadows} detail={low ? 256 : quality.deskTexture} />
      {!minimal && <Props kinds={env.props} ctx={ctx} />}
      {!minimal && animate && <Particles kinds={env.particles(time)} animate={animate} density={low ? 0.4 : quality.level === 'balanced' ? 0.7 : 1} />}
    </>
  );
}
