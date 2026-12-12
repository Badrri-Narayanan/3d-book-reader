import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { ContactShadows, Environment as DreiEnvironment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import type { ThemeVisuals } from '../themes/types';
import type { QualitySettings } from '../../utils/quality';
import { woodTexture } from '../materials/proceduralTextures';

const blobShadowTexture = (() => {
  let t: THREE.CanvasTexture | null = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
    g.addColorStop(0, 'rgba(40,20,60,0.42)');
    g.addColorStop(0.6, 'rgba(40,20,60,0.14)');
    g.addColorStop(1, 'rgba(40,20,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    t = new THREE.CanvasTexture(c);
    return t;
  };
})();

/**
 * Backdrop and image-based lighting. Reflections come from procedural light-formers
 * rendered once into an environment map — no HDR downloads, works offline.
 */
/** The three original surroundings: walnut desk, pastel studio and a clean backdrop. */
export function SceneEnvironment({ theme, kind, quality, footprint }: { theme: ThemeVisuals; kind: 'desk' | 'studio' | 'clean'; quality: QualitySettings; footprint: [number, number] }) {
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const desk = kind === 'desk';
  const realistic = theme.id === 'realistic';

  useEffect(() => {
    scene.background = desk ? new THREE.Color(theme.scene.background) : null;
    scene.fog = desk && theme.scene.fog ? new THREE.Fog(theme.scene.fog[0], theme.scene.fog[1], theme.scene.fog[2]) : null;
    scene.environmentIntensity = theme.scene.envIntensity;
    invalidate();
  }, [scene, desk, theme, invalidate]);

  const wood = useMemo(() => {
    const t = woodTexture(quality.deskTexture).clone();
    t.repeat.set(3, 3);
    t.needsUpdate = true;
    return t;
  }, [quality.deskTexture]);
  useEffect(() => () => wood.dispose(), [wood]);

  return (
    <>
      {quality.environment && (
        <DreiEnvironment resolution={128} frames={1}>
          {realistic ? (
            <>
              <Lightformer form="rect" intensity={2.2} color="#ffd9a8" position={[-3, 4, 2]} scale={[4, 2, 1]} />
              <Lightformer form="rect" intensity={0.8} color="#ffe9d0" position={[3, 2, -2]} scale={[3, 3, 1]} />
              <Lightformer form="ring" intensity={0.6} color="#fff" position={[0, 6, 0]} scale={2} />
            </>
          ) : (
            <>
              <Lightformer form="rect" intensity={2.4} color="#ffffff" position={[2, 4, 3]} scale={[5, 3, 1]} />
              <Lightformer form="rect" intensity={1.6} color="#c9b8ff" position={[-4, 2, -2]} scale={[4, 4, 1]} />
              <Lightformer form="rect" intensity={1.2} color="#ffd1c4" position={[4, 1, -3]} scale={[3, 3, 1]} />
            </>
          )}
        </DreiEnvironment>
      )}

      {desk && (
        <mesh rotation-x={-Math.PI / 2} position-y={-0.002} receiveShadow={quality.shadows}>
          <planeGeometry args={[14, 14]} />
          <meshStandardMaterial map={wood} roughness={0.58} metalness={0} color="#c9b29a" />
        </mesh>
      )}

      {/* Clean realistic background: a shadow catcher keeps the book grounded. */}
      {kind === 'clean' && quality.shadows && (
        <mesh rotation-x={-Math.PI / 2} position-y={-0.002} receiveShadow>
          <planeGeometry args={[10, 10]} />
          <shadowMaterial opacity={0.38} />
        </mesh>
      )}

      {kind === 'studio' && quality.contactShadows && (
        <ContactShadows position={[0, -0.005, 0]} scale={[footprint[0] * 1.6, footprint[1] * 1.6]} far={1.2} blur={2.6} opacity={0.42} resolution={512} color="#3b2a66" frames={Infinity} />
      )}
      {((kind === 'studio' && !quality.contactShadows) || (kind === 'clean' && !quality.shadows)) && (
        <mesh rotation-x={-Math.PI / 2} position-y={-0.004}>
          <planeGeometry args={[footprint[0] * 1.5, footprint[1] * 1.5]} />
          <meshBasicMaterial map={blobShadowTexture()} transparent depthWrite={false} />
        </mesh>
      )}
    </>
  );
}
