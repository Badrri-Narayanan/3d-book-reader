import { useCallback, useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import gsap from 'gsap';
import type { BookDims } from '../book/BookDimensions';
import type { ThemeVisuals } from '../themes/types';
import type { EffectiveLayout, Side } from '../../store/readerStore';
import { useReaderStore } from '../../store/readerStore';
import { VIEWPOINTS, type ViewpointDef } from './viewpoints';

export interface FramingInput {
  dims: BookDims;
  layout: EffectiveLayout;
  focus: Side;
  open: boolean;
  aspect: number;
  fov: number;
  polar: number;
  /** Fraction of the viewport height covered by toolbars (keeps the book clear of them). */
  chrome: number;
  /** Book tilt towards the camera (in-hand pose), which cancels part of the foreshortening. */
  tilt?: number;
}

/**
 * Pure framing maths: where to look and how far away to stand so the whole book (or the
 * focused page in single-page layout) fits the viewport at the given viewing angle.
 */
export function computeFraming(f: FramingInput): { target: THREE.Vector3; distance: number } {
  const { dims } = f;
  const pageW = dims.W + dims.overhang;
  const depth = dims.H + 2 * dims.overhang;
  const width = !f.open ? pageW + dims.block : f.layout === 'double' ? pageW * 2 : pageW * 1.04;
  const tx = f.open && f.layout === 'single' ? (f.focus === 'left' ? -pageW / 2 : pageW / 2) : 0;
  const vHalf = THREE.MathUtils.degToRad(f.fov) / 2;
  const hHalf = Math.atan(Math.tan(vHalf) * f.aspect);
  // Seen at polar angle θ from vertical, the book's depth foreshortens by cos θ.
  const usable = 1 - f.chrome;
  const seen = Math.max(0, f.polar - (f.tilt ?? 0));
  const dV = (depth * Math.cos(seen)) / 2 / (Math.tan(vHalf) * usable);
  const dH = width / 2 / Math.tan(hHalf);
  const distance = Math.max(dV, dH) * 1.06 + (depth / 2) * Math.sin(f.polar);
  // In-hand framing aims a little lower so the hands holding the bottom corners stay in view.
  return { target: new THREE.Vector3(tx, f.tilt ? HAND_LIFT - 0.1 : 0, depth * 0.02 + (f.tilt ? 0.14 : 0)), distance };
}

/** How far the book is raised and tilted in the in-hand pose (shared with the Book). */
export const HAND_TILT = 0.62;
// Enough that the tilted near edge (H/2 · sin(tilt) ≈ 0.47) stays above the desk.
export const HAND_LIFT = 0.56;

const spherical = (distance: number, polar: number, azimuth: number) =>
  new THREE.Vector3(distance * Math.sin(polar) * Math.sin(azimuth), distance * Math.cos(polar), distance * Math.sin(polar) * Math.cos(azimuth));

interface Props {
  dims: BookDims;
  theme: ThemeVisuals;
  layout: EffectiveLayout;
  focus: Side;
  open: boolean;
  chrome: number;
  reducedMotion: boolean;
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
  onZoomFactor?: (zoom: number) => void;
  viewpoint?: ViewpointDef;
}

/**
 * Adaptive camera: recomputes framing on resize, orientation change, fullscreen, layout
 * and focus changes, and tweens smoothly to it. User orbit/zoom is kept as an offset
 * (angles + zoom ratio) so re-framing never throws away where the user was looking from.
 */
export function CameraController({ dims, theme, layout, focus, open, chrome, reducedMotion, controlsRef, onZoomFactor, viewpoint = VIEWPOINTS.reading }: Props) {
  const vpRef = useRef(viewpoint);
  vpRef.current = viewpoint;
  /** The viewpoint's own angle and zoom (theme default for 'reading'). */
  const preset = useCallback(
    () => ({ polar: vpRef.current.polar ?? theme.camera.polar, azimuth: vpRef.current.azimuth ?? theme.camera.azimuth, zoom: vpRef.current.zoom }),
    [theme.camera.polar, theme.camera.azimuth],
  );
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const user = useRef({ polar: viewpoint.polar ?? theme.camera.polar, azimuth: viewpoint.azimuth ?? theme.camera.azimuth, zoom: viewpoint.zoom });
  const fit = useRef(1);
  const tween = useRef<gsap.core.Timeline | null>(null);
  const initialised = useRef(false);
  const camCmd = useReaderStore((s) => s.camera);

  const apply = useCallback(
    (duration: number) => {
      const controls = controlsRef.current;
      if (!controls) return;
      const aspect = size.width / Math.max(1, size.height);
      // Narrow portrait screens get a wider field of view so the page can fill them.
      const fov = (vpRef.current.fov ?? theme.camera.fov) * (aspect < 0.8 ? 1.12 : 1);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      const vp = vpRef.current;
      const { target, distance } = computeFraming({
        dims,
        layout: vp.pageFocus ? 'single' : layout,
        focus,
        open,
        aspect,
        fov,
        polar: user.current.polar,
        chrome,
        tilt: vp.pose === 'hand' ? HAND_TILT : 0,
      });
      fit.current = distance;
      controls.minDistance = distance * 0.28;
      controls.maxDistance = distance * 3.2;
      const d = distance * user.current.zoom;
      const pos = target.clone().add(spherical(d, user.current.polar, user.current.azimuth));
      tween.current?.kill();
      if (duration <= 0 || reducedMotion) {
        controls.target.copy(target);
        camera.position.copy(pos);
        controls.update();
        invalidate();
        return;
      }
      const from = { tx: controls.target.x, ty: controls.target.y, tz: controls.target.z, px: camera.position.x, py: camera.position.y, pz: camera.position.z };
      tween.current = gsap.timeline().to(from, {
        tx: target.x,
        ty: target.y,
        tz: target.z,
        px: pos.x,
        py: pos.y,
        pz: pos.z,
        duration,
        ease: 'power3.inOut',
        onUpdate: () => {
          controls.target.set(from.tx, from.ty, from.tz);
          camera.position.set(from.px, from.py, from.pz);
          controls.update();
          invalidate();
        },
      });
    },
    [camera, chrome, controlsRef, dims, focus, invalidate, layout, open, reducedMotion, size.height, size.width, theme.camera.fov],
  );

  // First frame: start a little further back, then glide in.
  useEffect(() => {
    if (initialised.current) return;
    initialised.current = true;
    const z = user.current.zoom;
    user.current.zoom = z * 1.35;
    apply(0);
    user.current.zoom = z;
    apply(1.6);
  }, [apply]);

  // Theme change: adopt the theme's preferred viewing angle.
  const themeId = theme.id;
  useEffect(() => {
    if (vpRef.current.id !== 'reading') return;
    user.current = preset();
    apply(1.0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeId]);

  // Viewpoint change: glide to the preset's angle and distance.
  useEffect(() => {
    if (!initialised.current) return;
    user.current = preset();
    apply(reducedMotion ? 0 : 1.1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewpoint.id]);

  // Layout / focus / open / viewport changes.
  useEffect(() => {
    apply(0.75);
  }, [layout, focus, open, dims, apply]);

  // Toolbar commands.
  useEffect(() => {
    if (!camCmd.command) return;
    if (camCmd.command === 'zoomIn') user.current.zoom = Math.max(0.3, user.current.zoom * 0.8);
    if (camCmd.command === 'zoomOut') user.current.zoom = Math.min(3, user.current.zoom * 1.25);
    if (camCmd.command === 'reset') user.current = preset();
    onZoomFactor?.(user.current.zoom);
    apply(0.6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camCmd.nonce]);

  // Remember what the user did with the orbit controls.
  const onEnd = useCallback(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const offset = camera.position.clone().sub(controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    user.current = { polar: sph.phi, azimuth: sph.theta, zoom: sph.radius / fit.current };
    onZoomFactor?.(user.current.zoom);
  }, [camera, controlsRef, onZoomFactor]);

  // Keep the orbit target near the book so panning can't lose it.
  const onChange = useCallback(() => {
    const c = controlsRef.current;
    if (!c) return;
    const lim = dims.W * 1.2;
    const t = c.target;
    const clamped = THREE.MathUtils.clamp(t.x, -lim, lim) !== t.x || THREE.MathUtils.clamp(t.z, -dims.H, dims.H) !== t.z || Math.abs(t.y) > 0.6;
    if (clamped) {
      t.set(THREE.MathUtils.clamp(t.x, -lim, lim), THREE.MathUtils.clamp(t.y, -0.6, 0.6), THREE.MathUtils.clamp(t.z, -dims.H, dims.H));
    }
  }, [controlsRef, dims]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping={!reducedMotion}
      dampingFactor={0.12}
      rotateSpeed={0.6}
      zoomSpeed={0.8}
      panSpeed={0.7}
      minPolarAngle={viewpoint.limits.minPolar}
      maxPolarAngle={viewpoint.limits.maxPolar}
      minAzimuthAngle={viewpoint.limits.minAzimuth}
      maxAzimuthAngle={viewpoint.limits.maxAzimuth}
      enableZoom
      enablePan
      screenSpacePanning
      onEnd={onEnd}
      onChange={onChange}
      // One finger belongs to page turning (PageInteraction); two fingers pinch-zoom and rotate.
      touches={{ ONE: -1 as unknown as THREE.TOUCH, TWO: THREE.TOUCH.DOLLY_ROTATE }}
    />
  );
}
