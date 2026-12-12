import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { BookDims } from './BookDimensions';

/**
 * Procedural hands for the in-hand viewpoint. Proportions are life-size relative to the
 * book (1.6 units ≈ a 24 cm page), built from capsules and ellipsoids with a soft skin
 * material. Thumbs rest in the outer bottom margin so they never cover the text block;
 * fingers and palms sit under the boards, visible only from low angles.
 */

const CM = 1.6 / 24; // world units per centimetre

function capsule(a: THREE.Vector3, b: THREE.Vector3, radius: number): THREE.BufferGeometry {
  const dir = b.clone().sub(a);
  const len = Math.max(0.001, dir.length() - radius * 2);
  const g = new THREE.CapsuleGeometry(radius, len, 6, 14);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

function ellipsoid(c: THREE.Vector3, r: [number, number, number]): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 20, 14);
  g.scale(...r);
  g.translate(c.x, c.y, c.z);
  return g;
}

/**
 * One right hand, in book space, holding the outer bottom corner. Book +z points down the
 * screen and towards the reader once the book is tilted up, so the forearm runs along +z
 * out of frame. Thumb geometry is relative to the page top (y = 0) so it rides the stack.
 */
function buildHand(d: BookDims) {
  const edge = d.W + d.overhang;
  const zb = d.H / 2; // bottom edge of the pages
  const under = [
    // Forearm rising from below the frame into the wrist.
    capsule(new THREE.Vector3(edge + 5.5 * CM, -4.5 * CM, zb + 30 * CM), new THREE.Vector3(edge + 0.4 * CM, -2.4 * CM, zb + 2.8 * CM), 2.7 * CM),
    // Palm cupping the corner from below; overlaps the wrist so the forms read as one.
    ellipsoid(new THREE.Vector3(edge - 1.2 * CM, -2.0 * CM, zb - 0.6 * CM), [3.9 * CM, 1.5 * CM, 4.4 * CM]),
    // Fingers spread behind the back board (seen only from low angles).
    ...[0, 1, 2, 3].map((i) =>
      capsule(new THREE.Vector3(edge - 2.5 * CM, -1.4 * CM, zb - 2.5 * CM - i * 1.9 * CM), new THREE.Vector3(edge - 9 * CM, -1.0 * CM, zb - 3.5 * CM - i * 2.3 * CM), 0.85 * CM),
    ),
  ];
  // Thumb: the pad wraps the fore-edge and the thumb lies diagonally in the bottom margin.
  const base = new THREE.Vector3(edge + 1.0 * CM, -1.2 * CM, zb - 0.2 * CM);
  const knuckle = new THREE.Vector3(edge - 0.1 * CM, 0.95 * CM, zb - 0.55 * CM);
  const tip = new THREE.Vector3(edge - 2.3 * CM, 0.75 * CM, zb - 1.35 * CM);
  const thumb = [
    ellipsoid(new THREE.Vector3(edge + 0.9 * CM, -1.3 * CM, zb + 0.4 * CM), [2.0 * CM, 2.0 * CM, 2.6 * CM]), // thenar pad
    capsule(base, knuckle, 1.1 * CM),
    capsule(knuckle, tip, 0.98 * CM),
  ];
  const nail = ellipsoid(tip.clone().add(new THREE.Vector3(0.35 * CM, 0.6 * CM, 0.1 * CM)), [0.7 * CM, 0.18 * CM, 0.55 * CM]);
  return { under, thumb, nail };
}

const merge = (list: THREE.BufferGeometry[]) => {
  // Small hand-rolled merge (non-indexed) to keep each hand to a couple of draw calls.
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const count = parts.reduce((n, g) => n + g.getAttribute('position').count, 0);
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  let o = 0;
  for (const g of parts) {
    g.computeVertexNormals();
    pos.set(g.getAttribute('position').array as Float32Array, o * 3);
    nor.set(g.getAttribute('normal').array as Float32Array, o * 3);
    o += g.getAttribute('position').count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  list.forEach((g) => g.dispose());
  return out;
};

interface Props {
  dims: BookDims;
  visible: boolean;
  /** Current page-stack heights so thumbs ride on top of the pages. */
  heights: { left: number; right: number };
  shadows: boolean;
}

export function Hands({ dims, visible, heights, shadows }: Props) {
  const geo = useMemo(() => {
    const h = buildHand(dims);
    return { under: merge(h.under), thumb: merge(h.thumb), nail: merge([h.nail]) };
  }, [dims]);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);

  const skin = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#c99377',
        roughness: 0.55,
        sheen: 0.5,
        sheenColor: new THREE.Color('#ffc9a8'),
        sheenRoughness: 0.5,
        // A touch of warm self-light stands in for subsurface scattering in skin.
        emissive: new THREE.Color('#5a2a1a'),
        emissiveIntensity: 0.1,
      }),
    [],
  );
  const nailMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#f1cdbd', roughness: 0.25, clearcoat: 0.6 }), []);
  useEffect(
    () => () => {
      skin.dispose();
      nailMat.dispose();
    },
    [skin, nailMat],
  );

  const rightThumb = useRef<THREE.Group>(null);
  const leftThumb = useRef<THREE.Group>(null);
  useFrame(() => {
    if (rightThumb.current) rightThumb.current.position.y = dims.coverT + heights.right;
    if (leftThumb.current) leftThumb.current.position.y = dims.coverT + heights.left;
  });

  const hand = (side: 1 | -1, thumbRef: React.RefObject<THREE.Group | null>) => (
    <group scale-x={side}>
      <mesh geometry={geo.under} material={skin} castShadow={shadows} receiveShadow={shadows} />
      <group ref={thumbRef}>
        <mesh geometry={geo.thumb} material={skin} castShadow={shadows} receiveShadow={shadows} />
        <mesh geometry={geo.nail} material={nailMat} />
      </group>
    </group>
  );

  return (
    <group visible={visible}>
      {hand(1, rightThumb)}
      {hand(-1, leftThumb)}
    </group>
  );
}
