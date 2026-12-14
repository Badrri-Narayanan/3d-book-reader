import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { EnvironmentDef, PropKind } from './types';
import { fabricTexture, groundTexture, SURFACE } from './envTextures';
import { FLOOR_Y, M } from './shared';

/** Props that enclose the scene in walls, so the book sits on a table above a floor. */
const INDOOR_PROPS = new Set<PropKind>(['room', 'cabin', 'gothic', 'station', 'bunker']);

/** Floor/terrain plus, where the scene calls for it, a table top or blanket under the book. */
export function Ground({ env, shadows, detail }: { env: EnvironmentDef; shadows: boolean; detail: number }) {
  const indoor = env.props.some((p) => INDOOR_PROPS.has(p));
  const surface = env.surface === 'none' ? null : SURFACE[env.surface];
  // Outdoors the book rests on a blanket/slab on the ground; indoors on a table above the floor.
  const groundY = indoor && surface ? FLOOR_Y : -0.012;

  const groundMat = useMemo(() => {
    const tex = groundTexture(env.ground, detail).clone();
    const size = indoor ? 7 * M : 60;
    tex.repeat.set(size / (indoor ? 1.5 * M : 6), size / (indoor ? 1.5 * M : 6));
    tex.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: tex, color: env.groundColor ?? '#ffffff', roughness: env.ground === 'metal' ? 0.4 : env.ground === 'marble' ? 0.3 : 0.92, metalness: env.ground === 'metal' ? 0.6 : 0 });
  }, [env.ground, env.groundColor, indoor, detail]);
  const surfaceMat = useMemo(() => {
    if (!surface) return null;
    const blanket = env.surface === 'blanket';
    const tex = blanket ? fabricTexture(env.ground === 'sand' ? 'stripes' : 'plaid').clone() : surface.texture ? groundTexture(surface.texture, detail).clone() : null;
    if (tex) {
      tex.repeat.set(blanket ? 1 : 2, blanket ? 1 : 1.4);
      tex.needsUpdate = true;
    }
    return new THREE.MeshStandardMaterial({ map: tex, color: blanket ? '#ffffff' : surface.color, roughness: surface.roughness, metalness: surface.metalness });
  }, [surface, detail, env.surface, env.ground]);
  useEffect(
    () => () => {
      groundMat.map?.dispose();
      groundMat.dispose();
      surfaceMat?.map?.dispose();
      surfaceMat?.dispose();
    },
    [groundMat, surfaceMat],
  );

  const legs = indoor && surface;
  // Shorelines: the land stops a little way behind the book and water takes over.
  const shore = env.props.includes('ocean') || env.props.includes('lake') || env.props.includes('lagoon');
  const top = { w: 1.4 * M, d: 0.9 * M, t: 0.04 * M };
  return (
    <group>
      <mesh material={groundMat} rotation-x={-Math.PI / 2} position={[0, groundY, shore ? 27 : 0]} receiveShadow={shadows}>
        <planeGeometry args={indoor ? [7 * M, 6 * M] : shore ? [120, 66] : [120, 120]} />
      </mesh>
      {surface && surfaceMat && (
        <group>
          {env.surface === 'blanket' ? (
            <mesh material={surfaceMat} rotation-x={-Math.PI / 2} position-y={-0.006} receiveShadow={shadows}>
              <planeGeometry args={[0.62 * M, 0.42 * M]} />
            </mesh>
          ) : (
            <mesh material={surfaceMat} position-y={-top.t / 2 - 0.004} receiveShadow={shadows} castShadow={shadows}>
              <boxGeometry args={env.surface === 'slab' ? [0.9 * M, top.t, 0.65 * M] : [top.w, top.t, top.d]} />
            </mesh>
          )}
          {legs &&
            [
              [-1, -1],
              [1, -1],
              [-1, 1],
              [1, 1],
            ].map(([sx, sz], i) => (
              <mesh key={i} material={surfaceMat} position={[sx * (top.w / 2 - 0.06 * M), (FLOOR_Y - top.t) / 2, sz * (top.d / 2 - 0.06 * M)]}>
                <boxGeometry args={[0.05 * M, -FLOOR_Y - top.t, 0.05 * M]} />
              </mesh>
            ))}
        </group>
      )}
    </group>
  );
}
