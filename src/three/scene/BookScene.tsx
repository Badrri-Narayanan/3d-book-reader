import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { Book } from '../book/Book';
import { PageInteraction } from '../book/PageInteraction';
import { computeBookDims, openBookExtent } from '../book/BookDimensions';
import type { BookSession } from '../book/BookSession';
import { Lighting } from './Lighting';
import { SceneEnvironment } from './Environment';
import { CameraController } from './CameraController';
import { THEMES } from '../themes';
import { useThemeStore } from '../../store/themeStore';
import { effectiveQuality, prefersReducedMotion, useSettingsStore } from '../../store/settingsStore';
import { QUALITY_PRESETS } from '../../utils/quality';
import { useReaderStore } from '../../store/readerStore';

interface Props {
  session: BookSession;
  chrome: number;
}

/** Keeps tone-mapping exposure in step with the theme without re-creating the renderer. */
function RendererTuning({ exposure }: { exposure: number }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    gl.toneMappingExposure = exposure;
    invalidate();
  }, [gl, exposure, invalidate]);
  return null;
}

/** Measures frame time during animations and steps quality down once if it's poor. */
function FrameBudget({ session }: { session: BookSession }) {
  const samples = useRef<number[]>([]);
  const setRuntimeDowngrade = useSettingsStore((s) => s.setRuntimeDowngrade);
  const quality = useSettingsStore((s) => s.quality);
  useFrame((_, dt) => {
    if (quality !== 'auto' || !session.controller.isBusy || dt > 0.5) return;
    const s = samples.current;
    s.push(dt);
    if (s.length >= 90) {
      const avg = s.reduce((a, b) => a + b, 0) / s.length;
      s.length = 0;
      if (avg > 1 / 30) {
        console.info('[Bookscape] Low frame rate detected during page turns; lowering render quality.');
        setRuntimeDowngrade(true);
      }
    }
  });
  return null;
}

/** Resolution boost for page textures when zoomed in close. */
function useZoomResolution(session: BookSession, base: number) {
  const max = useRef(4096);
  return useCallback(
    (zoom: number) => {
      const boost = zoom < 0.55 ? 1.6 : zoom < 0.8 ? 1.25 : 1;
      session.textures.setResolution(Math.min(max.current, Math.round(base * boost)));
    },
    [session, base],
  );
}

export function BookScene({ session, chrome }: Props) {
  const themeId = useThemeStore((s) => s.theme);
  const environment = useThemeStore((s) => s.environment);
  const theme = THEMES[themeId];
  const qualityLevel = useSettingsStore(effectiveQuality);
  const quality = QUALITY_PRESETS[qualityLevel];
  const wheelZoom = useSettingsStore((s) => s.wheelZoom);
  const motionPref = useSettingsStore((s) => s.motion);
  const reducedMotion = prefersReducedMotion(motionPref);
  const layout = useReaderStore((s) => s.layout);
  const focus = useReaderStore((s) => s.focus);
  const isOpen = useReaderStore((s) => s.isOpen);
  const nav = useReaderStore((s) => s.nav);
  const cameraCommand = useReaderStore((s) => s.cameraCommand);

  const dims = useMemo(() => computeBookDims(session.aspect, session.pageCount, theme), [session.aspect, session.pageCount, theme]);
  const extent = openBookExtent(dims);
  const container = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const onZoomFactor = useZoomResolution(session, quality.pageTexture);
  const onResetCamera = useCallback(() => cameraCommand('reset'), [cameraCommand]);

  // Quality changes resize the texture cache without reloading the document.
  useEffect(() => {
    session.textures.setMaxEntries(quality.textureCache);
    session.textures.setResolution(quality.pageTexture);
  }, [session, quality.textureCache, quality.pageTexture]);

  useEffect(() => {
    session.controller.turnDuration = reducedMotion ? 0.2 : theme.motion.turnDuration;
  }, [session, reducedMotion, theme.motion.turnDuration]);

  const cssBackground = theme.scene.cssBackground ?? (environment === 'clean' ? 'radial-gradient(120% 100% at 50% 0%, #3a2c22 0%, #1a1410 55%, #0e0b09 100%)' : theme.scene.background);

  return (
    <div
      ref={container}
      className="absolute inset-0 touch-none select-none transition-[background] duration-700"
      style={{ background: cssBackground }}
      data-testid="book-scene"
      aria-label="3D book. Click or drag the right page to turn forward, the left page to turn back."
      role="application"
    >
      <Canvas
        key={`${quality.antialias}`}
        shadows={quality.shadows ? { type: THREE.PCFSoftShadowMap } : false}
        dpr={quality.dpr}
        frameloop="demand"
        gl={{ antialias: quality.antialias, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
        camera={{ fov: theme.camera.fov, near: 0.05, far: 60, position: [0, 4, 4] }}
        onCreated={({ gl }) => {
          // Always clear to transparent: the desk scene paints its own background colour,
          // the stylized/clean themes show the CSS gradient behind the canvas.
          gl.setClearColor(0x000000, 0);
          gl.toneMapping = THREE.ACESFilmicToneMapping;
        }}
      >
        <RendererTuning exposure={theme.scene.exposure} />
        <Lighting theme={theme} quality={quality} />
        <SceneEnvironment theme={theme} environment={environment} quality={quality} footprint={[extent.width, extent.depth]} />
        <Book session={session} dims={dims} theme={theme} quality={quality} />
        <CameraController dims={dims} theme={theme} layout={layout} focus={focus} open={isOpen} chrome={chrome} reducedMotion={reducedMotion} controlsRef={controlsRef} onZoomFactor={onZoomFactor} />
        <PageInteraction session={session} dims={dims} container={container} controlsRef={controlsRef} nav={nav} wheelZoom={wheelZoom} onResetCamera={onResetCamera} />
        <FrameBudget session={session} />
      </Canvas>
    </div>
  );
}
