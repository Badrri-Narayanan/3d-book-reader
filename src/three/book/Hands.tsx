import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { BookDims } from './BookDimensions';
import { buildRightHand, mergeGeometries } from './handGeometry';

/**
 * Procedural hands for the in-hand viewpoint, life-size relative to the book
 * (1.6 units ≈ a 24 cm page). Each hand is lofted anatomy — forearm flowing into a
 * flattened palm, four fingers curled behind the back board, and a tapered, jointed thumb
 * with a nail that wraps the fore-edge and rests in the outer bottom margin, so it never
 * covers the text. Geometry is rebuilt only when the page stack under a thumb changes.
 */

const CM = 1.6 / 24;
/** Rebuild granularity for the thumb height (cm). */
const STEP = 0.25;

interface Props {
  dims: BookDims;
  visible: boolean;
  /** Current page-stack heights (world units) so thumbs ride on top of the pages. */
  heights: { left: number; right: number };
  shadows: boolean;
}

function useHandGeometry(topCm: number) {
  const geo = useMemo(() => {
    const parts = buildRightHand(topCm);
    return { skin: mergeGeometries(parts.skin, true), nails: mergeGeometries(parts.nails, false) };
  }, [topCm]);
  useEffect(
    () => () => {
      geo.skin.dispose();
      geo.nails.dispose();
    },
    [geo],
  );
  return geo;
}

const quantise = (worldHeight: number, coverT: number) => Math.round((worldHeight + coverT) / CM / STEP) * STEP;

export function Hands({ dims, visible, heights, shadows }: Props) {
  const [tops, setTops] = useState(() => ({ left: quantise(heights.left, dims.coverT), right: quantise(heights.right, dims.coverT) }));
  useFrame(() => {
    if (!visible) return;
    const left = quantise(heights.left, dims.coverT);
    const right = quantise(heights.right, dims.coverT);
    if (left !== tops.left || right !== tops.right) setTops({ left, right });
  });
  const right = useHandGeometry(tops.right);
  const left = useHandGeometry(tops.left);

  const skin = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.52,
        sheen: 0.6,
        sheenColor: new THREE.Color('#ffd2b8'),
        sheenRoughness: 0.45,
        clearcoat: 0.08,
        clearcoatRoughness: 0.6,
        // A little warm self-light stands in for light scattering under the skin.
        emissive: new THREE.Color('#6a2a1c'),
        emissiveIntensity: 0.08,
      }),
    [],
  );
  const nailMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#e7b7a6', roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25 }), []);
  useEffect(
    () => () => {
      skin.dispose();
      nailMat.dispose();
    },
    [skin, nailMat],
  );

  const corner: [number, number, number] = [dims.W + dims.overhang * 0.4, 0, dims.H / 2];
  const hand = (side: 1 | -1, g: { skin: THREE.BufferGeometry; nails: THREE.BufferGeometry }) => (
    // The left hand is the right hand mirrored across the spine.
    <group scale={[side, 1, 1]}>
      <group position={corner} scale={CM}>
        <mesh geometry={g.skin} material={skin} castShadow={shadows} receiveShadow={shadows} />
        <mesh geometry={g.nails} material={nailMat} />
      </group>
    </group>
  );

  return (
    <group visible={visible}>
      {hand(1, right)}
      {hand(-1, left)}
    </group>
  );
}
