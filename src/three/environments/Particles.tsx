import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ParticleKind } from './types';
import { envTime, M } from './shared';

interface Spec {
  count: number;
  box: [number, number, number, number, number, number]; // x0,x1,y0,y1,z0,z1
  size: number;
  color: string;
  additive: boolean;
  /** GLSL that computes `p` (vec3) from `start`, `seed` (0..1) and `t`. */
  motion: string;
  alpha: string;
}

const AROUND: Spec['box'] = [-2.4 * M, 2.4 * M, -0.6 * M, 2.6 * M, -3.2 * M, 1.4 * M];

const SPECS: Record<ParticleKind, Spec> = {
  rain: { count: 1800, box: AROUND, size: 7, color: '#b8c8e8', additive: false, motion: 'p = start; p.y = box.z + mod(start.y - box.z - t * (9.0 + seed * 3.0) * 1.0, box.w - box.z); p.x += t * 0.4;', alpha: '0.5' },
  snow: { count: 1400, box: AROUND, size: 9, color: '#ffffff', additive: false, motion: 'p = start; p.y = box.z + mod(start.y - box.z - t * (0.35 + seed * 0.4), box.w - box.z); p.x += sin(t * 0.7 + seed * 20.0) * 0.25; p.z += cos(t * 0.5 + seed * 13.0) * 0.2;', alpha: '0.85' },
  fireflies: { count: 70, box: [-1.6 * M, 1.6 * M, 0.02 * M, 0.9 * M, -2.4 * M, 0.6 * M], size: 16, color: '#d9ff7a', additive: true, motion: 'p = start + vec3(sin(t*0.4+seed*30.0), sin(t*0.3+seed*17.0)*0.5, cos(t*0.35+seed*11.0)) * 0.6;', alpha: 'pow(0.5 + 0.5 * sin(t * (1.0 + seed * 2.0) + seed * 50.0), 3.0)' },
  dust: { count: 260, box: [-0.8 * M, 0.8 * M, 0.02 * M, 0.9 * M, -1.0 * M, 0.5 * M], size: 3, color: '#fff2d0', additive: true, motion: 'p = start + vec3(sin(t*0.07+seed*30.0), sin(t*0.05+seed*17.0)*0.6, cos(t*0.06+seed*11.0)) * 0.5;', alpha: '0.35 + 0.25 * sin(t + seed * 30.0)' },
  magic: { count: 320, box: [-1.6 * M, 1.6 * M, -0.2 * M, 1.6 * M, -2.6 * M, 0.8 * M], size: 11, color: '#c9a8ff', additive: true, motion: 'float a = t * (0.2 + seed * 0.3) + seed * 6.28; p = start; p.y = box.z + mod(start.y - box.z + t * (0.15 + seed * 0.25), box.w - box.z); p.x += cos(a) * 0.6; p.z += sin(a) * 0.6;', alpha: '0.4 + 0.6 * pow(0.5 + 0.5 * sin(t * 2.0 + seed * 40.0), 4.0)' },
  leaves: { count: 90, box: AROUND, size: 14, color: '#c98a3a', additive: false, motion: 'p = start; p.y = box.z + mod(start.y - box.z - t * (0.35 + seed * 0.3), box.w - box.z); p.x += sin(t * 0.9 + seed * 20.0) * 0.8 + t * 0.15; p.z += cos(t * 0.6 + seed * 9.0) * 0.4;', alpha: '0.9' },
  petals: { count: 110, box: AROUND, size: 10, color: '#ffc4d6', additive: false, motion: 'p = start; p.y = box.z + mod(start.y - box.z - t * (0.25 + seed * 0.2), box.w - box.z); p.x += sin(t * 0.8 + seed * 20.0) * 0.7 + t * 0.2; p.z += cos(t * 0.5 + seed * 9.0) * 0.5;', alpha: '0.9' },
  embers: { count: 120, box: [-2.2 * M, -1.0 * M, -0.7 * M, 0.9 * M, -2.2 * M, -1.2 * M], size: 6, color: '#ffa03a', additive: true, motion: 'p = start; p.y = box.z + mod(start.y - box.z + t * (0.6 + seed * 0.8), box.w - box.z); p.x += sin(t * 2.0 + seed * 20.0) * 0.15;', alpha: '(1.0 - (p.y - box.z) / (box.w - box.z)) * (0.6 + 0.4 * sin(t * 9.0 + seed * 30.0))' },
};

function ParticleField({ kind, animate, density }: { kind: ParticleKind; animate: boolean; density: number }) {
  const spec = SPECS[kind];
  const { geometry, material } = useMemo(() => {
    const n = Math.max(8, Math.round(spec.count * density));
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    const [x0, x1, y0, y1, z0, z1] = spec.box;
    for (let i = 0; i < n; i++) {
      pos[i * 3] = x0 + Math.random() * (x1 - x0);
      pos[i * 3 + 1] = y0 + Math.random() * (y1 - y0);
      pos[i * 3 + 2] = z0 + Math.random() * (z1 - z0);
      seed[i] = Math.random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 40);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: spec.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTime: envTime, uAnimate: { value: animate ? 1 : 0 }, uColor: { value: new THREE.Color(spec.color) }, box: { value: new THREE.Vector4(spec.box[0], spec.box[1], spec.box[2], spec.box[3]) }, uSize: { value: spec.size } },
      vertexShader: `
        attribute float seed; uniform float uTime, uAnimate, uSize; uniform vec4 box; varying float vA; varying float vSeed;
        void main(){
          float t = uTime * uAnimate; vec3 start = position; vec3 p;
          ${spec.motion}
          vA = ${spec.alpha}; vSeed = seed;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uSize * (0.6 + seed * 0.8) * (8.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor; varying float vA; varying float vSeed;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          ${kind === 'rain' ? 'float shape = smoothstep(0.08, 0.0, abs(c.x)) * smoothstep(0.5, 0.2, abs(c.y));' : kind === 'leaves' || kind === 'petals' ? 'float shape = smoothstep(0.5, 0.3, length(c * vec2(1.0, 1.8 + vSeed)));' : 'float shape = smoothstep(0.5, 0.0, length(c));'}
          float a = shape * clamp(vA, 0.0, 1.0);
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor * (0.85 + vSeed * 0.3), a);
          #include <colorspace_fragment>
        }`,
    });
    return { geometry, material };
  }, [spec, density, kind, animate]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

export function Particles({ kinds, animate, density }: { kinds: ParticleKind[]; animate: boolean; density: number }) {
  return (
    <>
      {kinds.map((k) => (
        <ParticleField key={k} kind={k} animate={animate} density={density} />
      ))}
    </>
  );
}
