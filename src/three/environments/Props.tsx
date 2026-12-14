import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PropKind, TimeOfDay } from './types';
import { CM, FLOOR_Y, M, envTime } from './shared';
import { groundTexture, hazardTexture } from './envTextures';
import { hash01 } from '../../utils/math';

/**
 * Environment props, built procedurally at real-world scale around the book (which sits
 * at the origin on a table top at y = 0). Everything stays behind and around the book so
 * it remains the visual focus; distant pieces dissolve into the scene fog.
 */

export interface PropContext {
  time: TimeOfDay;
  animate: boolean;
  /** Intensity multiplier for warm local lights (fire, candles, lamps). */
  practical: number;
  shadows: boolean;
  wall: string;
  /** Sky colour at the horizon, for atmospheric distance tinting. */
  horizon: string;
}

const BACK_Z = -1.6 * M;
const LEFT_X = -2.6 * M;
const WALL_TOP = FLOOR_Y + 2.9 * M;

const std = (color: string, roughness = 0.8, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

function useDisposable<T extends { dispose: () => void }>(make: () => T, deps: unknown[]): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const v = useMemo(make, deps);
  useEffect(() => () => v.dispose(), [v]);
  return v;
}

/** Warm light that flickers gently (fire, candles) when animation is on. */
function PracticalLight({ position, color, intensity, distance, flicker, animate }: { position: [number, number, number]; color: string; intensity: number; distance: number; flicker: number; animate: boolean }) {
  const ref = useRef<THREE.PointLight>(null);
  useFrame(() => {
    if (!ref.current) return;
    const t = envTime.value;
    const f = animate && flicker > 0 ? 1 + flicker * (Math.sin(t * 13.1) * 0.35 + Math.sin(t * 7.3 + 1.7) * 0.4 + Math.sin(t * 23.7) * 0.25) : 1;
    ref.current.intensity = intensity * f;
  });
  return <pointLight ref={ref} position={position} color={color} intensity={intensity} distance={distance} decay={1.6} />;
}

// ---------------------------------------------------------------- shaders

const flameMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: envTime, uAnimate: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform float uTime, uAnimate; varying vec2 vUv;
      float n(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      float sn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(n(i),n(i+vec2(1,0)),f.x),mix(n(i+vec2(0,1)),n(i+vec2(1,1)),f.x),f.y); }
      void main(){
        float t = uTime * uAnimate;
        vec2 uv = vUv; uv.x += (sn(vec2(uv.y*3.0 - t*2.0, t)) - 0.5) * 0.25 * uv.y;
        float w = 1.0 - smoothstep(0.0, 0.5 - 0.35*uv.y, abs(uv.x - 0.5));
        float turbulence = sn(vec2(uv.x*6.0, uv.y*4.0 - t*3.5));
        float body = w * smoothstep(1.0, 0.1, uv.y) * (0.65 + 0.6 * turbulence);
        vec3 col = mix(vec3(1.0,0.35,0.05), vec3(1.0,0.85,0.45), body);
        gl_FragColor = vec4(col * body * 1.6, body);
      }`,
  });

const glassMaterial = (kind: 'rain' | 'snow' | 'night' | 'day', time: TimeOfDay) => {
  const night = time === 'night' || time === 'evening' || kind === 'night';
  const outside = night ? ['#0b1326', '#1c2742'] : kind === 'snow' ? ['#c9d3e2', '#e9eef5'] : kind === 'rain' ? ['#5d6b82', '#8794aa'] : ['#9cc3e8', '#e3eef7'];
  return new THREE.ShaderMaterial({
    uniforms: { uTime: envTime, uA: { value: new THREE.Color(outside[0]) }, uB: { value: new THREE.Color(outside[1]) }, uKind: { value: { rain: 0, snow: 1, night: 2, day: 3 }[kind] } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform float uTime, uKind; uniform vec3 uA, uB; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5453); }
      void main(){
        vec3 col = mix(uA, uB, vUv.y);
        if (uKind < 0.5) {
          // Rivulets: columns of drops sliding down at different speeds, plus static beads.
          float cols = 46.0; float cx = floor(vUv.x * cols); float s = h(vec2(cx, 1.0));
          float y = fract(vUv.y + uTime * (0.05 + s * 0.12) + s);
          float streak = smoothstep(0.45, 0.5, 1.0 - abs(fract(vUv.x*cols) - 0.5)*2.0) * smoothstep(0.0, 0.25, y) * smoothstep(0.35, 0.25, y);
          float beads = step(0.985, h(floor(vUv * vec2(90.0, 120.0))));
          col += vec3(0.55, 0.62, 0.72) * (streak * 0.6 + beads * 0.35);
        } else if (uKind < 1.5) {
          float flake = step(0.992, h(floor((vUv + vec2(sin(uTime*0.3)*0.02, uTime * 0.03)) * vec2(70.0, 90.0))));
          col += flake * 0.6;
        } else if (uKind < 2.5) {
          col += step(0.996, h(floor(vUv * 160.0))) * 0.8;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
};

const waterMaterial = (deep: string, shallow: string, sky: string, waves: number) =>
  new THREE.ShaderMaterial({
    transparent: false,
    fog: true,
    uniforms: { ...THREE.UniformsLib.fog, uTime: envTime, uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) }, uSky: { value: new THREE.Color(sky) }, uWaves: { value: waves } },
    vertexShader: `
      uniform float uTime, uWaves; varying vec3 vPos; varying float vH;
      #include <fog_pars_vertex>
      void main(){
        vec3 p = position;
        float h = (sin(p.x*0.35 + uTime*0.9) * 0.5 + sin(p.y*0.5 - uTime*1.3 + p.x*0.2) * 0.35 + sin((p.x+p.y)*1.3 + uTime*2.1) * 0.12) * uWaves;
        p.z += h; vH = h; vPos = (modelMatrix * vec4(p,1.0)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uDeep, uShallow, uSky; uniform float uTime, uWaves; varying vec3 vPos; varying float vH;
      #include <fog_pars_fragment>
      void main(){
        vec3 v = normalize(cameraPosition - vPos);
        float fres = pow(1.0 - clamp(v.y, 0.0, 1.0), 3.0);
        vec3 col = mix(uDeep, uShallow, clamp(0.5 + vH * 1.2, 0.0, 1.0));
        col = mix(col, uSky, fres * 0.75);
        float sparkle = pow(max(0.0, sin(vPos.x*3.1 + uTime*1.7) * sin(vPos.z*2.3 - uTime*1.1)), 24.0) * uWaves;
        col += sparkle * 0.6;
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
        #include <colorspace_fragment>
      }`,
  });

// ---------------------------------------------------------------- pieces

function Room({ ctx, logs }: { ctx: PropContext; logs?: boolean }) {
  const wall = useDisposable(() => std(ctx.wall, 0.95), [ctx.wall]);
  const trim = useDisposable(() => std('#3a2618', 0.6), []);
  const log = useDisposable(() => std('#8a5a34', 0.85, 0, { map: groundTexture('wood', 256) }), []);
  if (logs) {
    return (
      <group>
        {Array.from({ length: 14 }, (_, i) => (
          <mesh key={i} material={log} position={[0, FLOOR_Y + i * 0.22 * M + 0.1 * M, BACK_Z]} rotation-z={Math.PI / 2} receiveShadow>
            <cylinderGeometry args={[0.11 * M, 0.11 * M, 6 * M, 10]} />
          </mesh>
        ))}
        {Array.from({ length: 14 }, (_, i) => (
          <mesh key={`l${i}`} material={log} position={[LEFT_X, FLOOR_Y + i * 0.22 * M + 0.1 * M, 0]} rotation-x={Math.PI / 2} receiveShadow>
            <cylinderGeometry args={[0.11 * M, 0.11 * M, 6 * M, 10]} />
          </mesh>
        ))}
      </group>
    );
  }
  return (
    <group>
      <mesh material={wall} position={[0, (FLOOR_Y + WALL_TOP) / 2, BACK_Z]} receiveShadow>
        <planeGeometry args={[7 * M, WALL_TOP - FLOOR_Y]} />
      </mesh>
      <mesh material={wall} position={[LEFT_X, (FLOOR_Y + WALL_TOP) / 2, 0]} rotation-y={Math.PI / 2} receiveShadow>
        <planeGeometry args={[6 * M, WALL_TOP - FLOOR_Y]} />
      </mesh>
      <mesh material={trim} position={[0, FLOOR_Y + 0.06 * M, BACK_Z + 0.01 * M]}>
        <boxGeometry args={[7 * M, 0.12 * M, 0.02 * M]} />
      </mesh>
    </group>
  );
}

function Shelves({ variant, ctx }: { variant: 'traditional' | 'modern' | 'magic'; ctx: PropContext }) {
  const frame = useDisposable(() => (variant === 'modern' ? std('#f3f1ec', 0.6) : variant === 'magic' ? std('#3a2440', 0.6) : std('#4a2c1a', 0.6, 0, { map: groundTexture('wood', 256) })), [variant]);
  const bookMat = useDisposable(() => new THREE.MeshStandardMaterial({ roughness: 0.7, vertexColors: false }), []);
  const glowMat = useDisposable(() => new THREE.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffb84a', emissiveIntensity: 1.4, roughness: 0.4 }), []);
  const { books, glowing } = useMemo(() => {
    const palette = variant === 'modern' ? ['#e8e2d6', '#c9b79a', '#8a9aa6', '#d9cbb3', '#5a6a72', '#f0ece4'] : variant === 'magic' ? ['#3a1e5a', '#1e3a5a', '#5a1e3a', '#2a5a4a', '#6a4a1e'] : ['#5a1e1a', '#1e3a2a', '#6a4a1e', '#2a2a4a', '#7a5a3a', '#3a1a10'];
    const dummy = new THREE.Object3D();
    const width = 5.2 * M;
    const rows = 6;
    const list: THREE.Matrix4[] = [];
    const colors: THREE.Color[] = [];
    const glow: THREE.Matrix4[] = [];
    for (let r = 0; r < rows; r++) {
      let x = -width / 2;
      const y = FLOOR_Y + 0.12 * M + r * 0.42 * M;
      let i = 0;
      while (x < width / 2) {
        const w = (2.2 + hash01(r * 97 + i * 13) * 3) * CM;
        const h = (24 + hash01(r * 31 + i * 7) * 12) * CM;
        const lean = hash01(r * 11 + i * 3) < 0.06 ? 0.12 : 0;
        if (hash01(r * 51 + i) < 0.04) {
          x += 10 * CM;
          i++;
          continue;
        }
        dummy.position.set(x + w / 2, y + h / 2, BACK_Z + 0.14 * M);
        dummy.rotation.set(0, 0, lean);
        dummy.scale.set(w, h, (18 + hash01(i * 5 + r) * 6) * CM);
        dummy.updateMatrix();
        if (variant === 'magic' && hash01(r * 13 + i * 29) < 0.12) glow.push(dummy.matrix.clone());
        else {
          list.push(dummy.matrix.clone());
          colors.push(new THREE.Color(palette[Math.floor(hash01(r * 7 + i * 17) * palette.length)]).multiplyScalar(0.75 + hash01(i * 3 + r) * 0.5));
        }
        x += w + 0.3 * CM;
        i++;
      }
    }
    return { books: { list, colors }, glowing: glow };
  }, [variant]);
  const inst = useRef<THREE.InstancedMesh>(null);
  const instGlow = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    books.list.forEach((m, i) => {
      inst.current?.setMatrixAt(i, m);
      inst.current?.setColorAt(i, books.colors[i]);
    });
    glowing.forEach((m, i) => instGlow.current?.setMatrixAt(i, m));
    if (inst.current) {
      inst.current.instanceMatrix.needsUpdate = true;
      if (inst.current.instanceColor) inst.current.instanceColor.needsUpdate = true;
    }
    if (instGlow.current) instGlow.current.instanceMatrix.needsUpdate = true;
  }, [books, glowing]);
  return (
    <group>
      {Array.from({ length: 7 }, (_, r) => (
        <mesh key={r} material={frame} position={[0, FLOOR_Y + 0.1 * M + r * 0.42 * M, BACK_Z + 0.16 * M]} receiveShadow>
          <boxGeometry args={[5.4 * M, 0.03 * M, 0.34 * M]} />
        </mesh>
      ))}
      {[-2.7, -0.9, 0.9, 2.7].map((x) => (
        <mesh key={x} material={frame} position={[x * M, FLOOR_Y + 1.35 * M, BACK_Z + 0.16 * M]}>
          <boxGeometry args={[0.04 * M, 2.7 * M, 0.34 * M]} />
        </mesh>
      ))}
      <instancedMesh ref={inst} args={[undefined, undefined, books.list.length]} material={bookMat} castShadow={ctx.shadows} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      {glowing.length > 0 && (
        <instancedMesh ref={instGlow} args={[undefined, undefined, glowing.length]} material={glowMat}>
          <boxGeometry args={[1, 1, 1]} />
        </instancedMesh>
      )}
    </group>
  );
}

function Window({ kind, ctx }: { kind: 'rain' | 'snow' | 'night' | 'day'; ctx: PropContext }) {
  const glass = useDisposable(() => glassMaterial(kind, ctx.time), [kind, ctx.time]);
  const frame = useDisposable(() => std('#efe9df', 0.5), []);
  const w = 1.4 * M;
  const h = 1.5 * M;
  const cx = 0.9 * M;
  const cy = FLOOR_Y + 1.6 * M;
  const z = BACK_Z + 0.02 * M;
  return (
    <group>
      <mesh material={glass} position={[cx, cy, z]}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {[
        [cx, cy + h / 2, w + 0.1 * M, 0.08 * M],
        [cx, cy - h / 2, w + 0.1 * M, 0.08 * M],
        [cx, cy, w, 0.05 * M],
      ].map(([x, y, ww, hh], i) => (
        <mesh key={i} material={frame} position={[x, y, z + 0.03 * M]}>
          <boxGeometry args={[ww, hh, 0.08 * M]} />
        </mesh>
      ))}
      {[cx - w / 2, cx, cx + w / 2].map((x, i) => (
        <mesh key={`v${i}`} material={frame} position={[x, cy, z + 0.03 * M]}>
          <boxGeometry args={[0.06 * M, h, 0.08 * M]} />
        </mesh>
      ))}
    </group>
  );
}

function Fireplace({ ctx }: { ctx: PropContext }) {
  const stone = useDisposable(() => std('#7a7068', 0.9, 0, { map: groundTexture('stone', 256) }), []);
  const soot = useDisposable(() => std('#120c0a', 1), []);
  const flame = useDisposable(flameMaterial, []);
  useEffect(() => void (flame.uniforms.uAnimate.value = ctx.animate ? 1 : 0), [flame, ctx.animate]);
  // Back-left, inside the usual field of view.
  const x = -0.95 * M;
  const z = -1.38 * M;
  return (
    <group position={[x, FLOOR_Y, z]}>
      <mesh material={stone} position={[0, 0.55 * M, 0]} castShadow={ctx.shadows} receiveShadow>
        <boxGeometry args={[1.5 * M, 1.1 * M, 0.5 * M]} />
      </mesh>
      <mesh material={soot} position={[0, 0.38 * M, 0.2 * M]}>
        <boxGeometry args={[0.9 * M, 0.62 * M, 0.2 * M]} />
      </mesh>
      <mesh material={stone} position={[0, 1.15 * M, 0.05 * M]}>
        <boxGeometry args={[1.8 * M, 0.08 * M, 0.62 * M]} />
      </mesh>
      {[-0.18, 0, 0.17].map((dx, i) => (
        <mesh key={i} material={flame} position={[dx * M, 0.3 * M, 0.31 * M + i * 0.01]} rotation-y={i * 0.4 - 0.4}>
          <planeGeometry args={[0.36 * M, 0.5 * M]} />
        </mesh>
      ))}
      <PracticalLight position={[0, 0.45 * M, 0.7 * M]} color="#ff9b45" intensity={60 * ctx.practical} distance={9 * M} flicker={0.35} animate={ctx.animate} />
    </group>
  );
}

function Candles({ ctx, positions }: { ctx: PropContext; positions: [number, number, number][] }) {
  const wax = useDisposable(() => std('#f3e6cf', 0.6, 0, { emissive: '#ffcf8a', emissiveIntensity: 0.15 }), []);
  const flame = useDisposable(flameMaterial, []);
  useEffect(() => void (flame.uniforms.uAnimate.value = ctx.animate ? 1 : 0), [flame, ctx.animate]);
  return (
    <group>
      {positions.map(([x, y, z], i) => {
        const h = (8 + hash01(i * 7) * 8) * CM;
        return (
          <group key={i} position={[x, y, z]}>
            <mesh material={wax} position={[0, h / 2, 0]} castShadow={ctx.shadows}>
              <cylinderGeometry args={[1.1 * CM, 1.2 * CM, h, 16]} />
            </mesh>
            <mesh material={flame} position={[0, h + 1.6 * CM, 0]}>
              <planeGeometry args={[1.6 * CM, 3.6 * CM]} />
            </mesh>
            <mesh material={flame} position={[0, h + 1.6 * CM, 0]} rotation-y={Math.PI / 2}>
              <planeGeometry args={[1.6 * CM, 3.6 * CM]} />
            </mesh>
          </group>
        );
      })}
      <PracticalLight position={[positions[0][0], positions[0][1] + 0.3, positions[0][2]]} color="#ffb060" intensity={6 * ctx.practical} distance={4 * M} flicker={0.25} animate={ctx.animate} />
    </group>
  );
}

function Lamp({ ctx }: { ctx: PropContext }) {
  const metal = useDisposable(() => std('#2b2a28', 0.35, 0.8), []);
  const shade = useDisposable(() => std('#e8d9b8', 0.8, 0, { side: THREE.DoubleSide, emissive: '#ffcc80', emissiveIntensity: 0.35 }), []);
  const p: [number, number, number] = [-0.42 * M, 0, -0.32 * M];
  return (
    <group position={p}>
      <mesh material={metal} position={[0, 0.8 * CM, 0]} castShadow={ctx.shadows}>
        <cylinderGeometry args={[8 * CM, 9 * CM, 1.6 * CM, 24]} />
      </mesh>
      <mesh material={metal} position={[0, 22 * CM, 0]}>
        <cylinderGeometry args={[0.8 * CM, 0.8 * CM, 42 * CM, 10]} />
      </mesh>
      <mesh material={shade} position={[0, 44 * CM, 0]} castShadow={ctx.shadows}>
        <cylinderGeometry args={[7 * CM, 14 * CM, 16 * CM, 28, 1, true]} />
      </mesh>
      <PracticalLight position={[0, 38 * CM, 0]} color="#ffcf8a" intensity={22 * ctx.practical} distance={3.5 * M} flicker={0} animate={false} />
    </group>
  );
}

function Forest({ ctx }: { ctx: PropContext }) {
  const night = ctx.time === 'night' || ctx.time === 'evening';
  const leaf = useDisposable(() => std(night ? '#16241a' : '#2c5228', 0.9, 0, { flatShading: true }), [night]);
  const bark = useDisposable(() => std(night ? '#1c140f' : '#3b2a1f', 0.95), [night]);
  const bush = useDisposable(() => std(night ? '#142018' : '#3a6a30', 0.9, 0, { flatShading: true }), [night]);
  const trees = useMemo(() => {
    const out: { x: number; z: number; s: number }[] = [];
    for (let i = 0; i < 110; i++) {
      const a = hash01(i * 3.7) * Math.PI * 2;
      const r = (1.4 + hash01(i * 9.1) * 6) * M;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r - 0.4 * M;
      if (z > 0.2 * M && Math.abs(x) < 1.8 * M) continue; // keep the camera side open
      out.push({ x, z, s: 0.75 + hash01(i * 1.3) * 0.6 });
    }
    return out;
  }, []);
  const bushes = useMemo(() => Array.from({ length: 40 }, (_, i) => {
    const a = hash01(i * 5.3) * Math.PI * 2;
    const r = (1.2 + hash01(i * 2.9) * 2.6) * M;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r - 0.5 * M, s: 0.1 + hash01(i * 7.7) * 0.14 };
  }).filter((b) => !(b.z > 0 && Math.abs(b.x) < 1.2 * M)), []);
  const foliage = useRef<THREE.InstancedMesh>(null);
  const trunks = useRef<THREE.InstancedMesh>(null);
  const shrubs = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const d = new THREE.Object3D();
    trees.forEach((t, i) => {
      d.rotation.set(0, i, 0);
      d.scale.set(t.s, t.s, t.s);
      d.position.set(t.x, (3.2 + 1.6) * M * t.s, t.z);
      d.updateMatrix();
      foliage.current?.setMatrixAt(i, d.matrix);
      d.position.set(t.x, 1.7 * M * t.s, t.z);
      d.updateMatrix();
      trunks.current?.setMatrixAt(i, d.matrix);
    });
    bushes.forEach((b, i) => {
      d.rotation.set(0, i, 0);
      d.scale.set(b.s * M, b.s * 0.7 * M, b.s * M);
      d.position.set(b.x, b.s * 0.25 * M, b.z);
      d.updateMatrix();
      shrubs.current?.setMatrixAt(i, d.matrix);
    });
    [foliage, trunks, shrubs].forEach((r) => r.current && (r.current.instanceMatrix.needsUpdate = true));
  }, [trees, bushes]);
  return (
    <group>
      <instancedMesh ref={foliage} args={[undefined, undefined, trees.length]} material={leaf}>
        <coneGeometry args={[1.2 * M, 3.2 * M, 8]} />
      </instancedMesh>
      <instancedMesh ref={trunks} args={[undefined, undefined, trees.length]} material={bark}>
        <cylinderGeometry args={[0.1 * M, 0.16 * M, 3.4 * M, 8]} />
      </instancedMesh>
      <instancedMesh ref={shrubs} args={[undefined, undefined, bushes.length]} material={bush} castShadow={ctx.shadows}>
        <icosahedronGeometry args={[1, 1]} />
      </instancedMesh>
    </group>
  );
}

function Mountains({ ctx }: { ctx: PropContext }) {
  // Distant ranges ignore fog and are tinted towards the horizon instead (aerial perspective).
  const rock = useDisposable(() => std(new THREE.Color(ctx.time === 'night' ? '#1a1f2e' : '#4a5468').lerp(new THREE.Color(ctx.horizon), 0.62).getStyle(), 1, 0, { flatShading: true, fog: false }), [ctx.time, ctx.horizon]);
  const snow = useDisposable(() => std(new THREE.Color('#eef2f8').lerp(new THREE.Color(ctx.horizon), 0.25).getStyle(), 0.8, 0, { flatShading: true, fog: false }), [ctx.horizon]);
  // A range across the far side of the scene (never behind the camera).
  const peaks = useMemo(() => Array.from({ length: 11 }, (_, i) => ({ a: -1.35 + i * 0.27 + hash01(i) * 0.1, r: 37 + hash01(i * 2) * 3, h: 3 + hash01(i * 5) * 4.5, w: 4 + hash01(i * 7) * 3 })), []);
  return (
    <group>
      {peaks.map((p, i) => (
        <group key={i} position={[Math.sin(p.a) * p.r, -1, -Math.cos(p.a) * p.r]}>
          <mesh material={rock} position={[0, p.h / 2, 0]}>
            <coneGeometry args={[p.w, p.h, 5]} />
          </mesh>
          <mesh material={snow} position={[0, p.h * 0.83, 0]}>
            <coneGeometry args={[p.w * 0.34, p.h * 0.34, 5]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const WATER = {
  ocean: { deep: '#0f4a6a', shallow: '#2f8fa8', waves: 0.55, segments: 140 },
  lake: { deep: '#1f4a52', shallow: '#4f8a88', waves: 0.12, segments: 40 },
  lagoon: { deep: '#0b6f8c', shallow: '#3fd6cc', waves: 0.3, segments: 100 },
};

function Water({ kind, ctx }: { kind: keyof typeof WATER; ctx: PropContext }) {
  const night = ctx.time === 'night' || ctx.time === 'evening';
  const sunset = ctx.time === 'sunset';
  const w = WATER[kind];
  const mat = useDisposable(() => waterMaterial(night ? '#06101f' : w.deep, night ? '#14284a' : w.shallow, night ? '#1c2a4a' : sunset ? '#ffb07a' : '#cfe1f2', w.waves), [w, night, sunset]);
  return (
    <mesh material={mat} rotation-x={-Math.PI / 2} position={[0, -0.05, -42]}>
      <planeGeometry args={[120, 72, w.segments, 80]} />
    </mesh>
  );
}

function Cafe({ ctx }: { ctx: PropContext }) {
  const counter = useDisposable(() => std('#3a2618', 0.5, 0, { map: groundTexture('wood', 256) }), []);
  const steel = useDisposable(() => std('#c9ccd0', 0.25, 0.9), []);
  const bulb = useDisposable(() => std('#fff1d0', 0.3, 0, { emissive: '#ffcf8a', emissiveIntensity: 2.5 }), []);
  return (
    <group>
      <mesh material={counter} position={[0.6 * M, FLOOR_Y + 0.55 * M, BACK_Z + 0.5 * M]} castShadow={ctx.shadows} receiveShadow>
        <boxGeometry args={[3.4 * M, 1.1 * M, 0.6 * M]} />
      </mesh>
      <group position={[1.2 * M, FLOOR_Y + 1.1 * M, BACK_Z + 0.45 * M]}>
        <mesh material={steel} position={[0, 0.22 * M, 0]}>
          <boxGeometry args={[0.6 * M, 0.44 * M, 0.42 * M]} />
        </mesh>
        {[-0.15, 0.15].map((dx) => (
          <mesh key={dx} material={steel} position={[dx * M, 0.08 * M, 0.24 * M]}>
            <cylinderGeometry args={[0.03 * M, 0.03 * M, 0.08 * M, 12]} />
          </mesh>
        ))}
      </group>
      {[-0.6, 0.6, 1.8].map((x, i) => (
        <group key={i} position={[x * M, FLOOR_Y + 2.1 * M, BACK_Z + 0.9 * M]}>
          <mesh material={steel} position={[0, 0.4 * M, 0]}>
            <cylinderGeometry args={[0.005 * M, 0.005 * M, 0.8 * M, 4]} />
          </mesh>
          <mesh material={bulb}>
            <sphereGeometry args={[0.07 * M, 16, 12]} />
          </mesh>
        </group>
      ))}
      <PracticalLight position={[0.6 * M, FLOOR_Y + 2 * M, BACK_Z + 1 * M]} color="#ffcf8a" intensity={45 * ctx.practical} distance={6 * M} flicker={0} animate={false} />
    </group>
  );
}

function Gothic({ ctx }: { ctx: PropContext }) {
  const stone = useDisposable(() => std('#5a544e', 0.95, 0, { map: groundTexture('stone', 256) }), []);
  const glass = useDisposable(() => std('#1a2440', 0.4, 0, { emissive: ctx.time === 'night' ? '#2a3a6a' : '#6a7ab0', emissiveIntensity: 0.6 }), [ctx.time]);
  const arches = [-2.2, -0.8, 0.8, 2.2];
  return (
    <group>
      <mesh material={stone} position={[0, (FLOOR_Y + WALL_TOP + M) / 2, BACK_Z - 0.05 * M]} receiveShadow>
        <planeGeometry args={[8 * M, WALL_TOP - FLOOR_Y + M]} />
      </mesh>
      {arches.map((x) => (
        <group key={x} position={[x * M, FLOOR_Y, BACK_Z + 0.1 * M]}>
          <mesh material={stone} position={[-0.55 * M, 1.4 * M, 0]}>
            <boxGeometry args={[0.18 * M, 2.8 * M, 0.25 * M]} />
          </mesh>
          <mesh material={stone} position={[0.55 * M, 1.4 * M, 0]}>
            <boxGeometry args={[0.18 * M, 2.8 * M, 0.25 * M]} />
          </mesh>
          <mesh material={stone} position={[0, 2.8 * M, 0]}>
            <torusGeometry args={[0.55 * M, 0.09 * M, 8, 20, Math.PI]} />
          </mesh>
          <mesh material={glass} position={[0, 2.1 * M, -0.05 * M]}>
            <planeGeometry args={[0.7 * M, 1.4 * M]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Station({ ctx }: { ctx: PropContext }) {
  const panel = useDisposable(() => std('#2a3240', 0.45, 0.6, { map: groundTexture('metal', 256) }), []);
  const strip = useDisposable(() => std('#7ae0ff', 0.3, 0, { emissive: '#3ac3ff', emissiveIntensity: 2 }), []);
  const planet = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: envTime },
        vertexShader: 'varying vec3 vN; varying vec2 vUv; void main(){ vN = normalize(normalMatrix*normal); vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform float uTime; varying vec3 vN; varying vec2 vUv;
          void main(){ float b = sin(vUv.y*40.0 + sin(vUv.x*12.0 + uTime*0.05)*2.0)*0.5+0.5;
            vec3 c = mix(vec3(0.12,0.25,0.55), vec3(0.45,0.7,0.95), b*0.6);
            float light = clamp(dot(vN, normalize(vec3(0.6,0.3,0.7))), 0.0, 1.0);
            float rim = pow(1.0 - abs(vN.z), 3.0);
            gl_FragColor = vec4(c*(0.15+light) + vec3(0.3,0.6,1.0)*rim*0.8, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  const planetRef = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (planetRef.current && ctx.animate) planetRef.current.rotation.y = envTime.value * 0.01;
  });
  return (
    <group>
      <mesh ref={planetRef} material={planet} position={[14, 4, -30]}>
        <sphereGeometry args={[9, 48, 32]} />
      </mesh>
      {/* Viewport frame: four struts around a huge window. */}
      {[
        [0, WALL_TOP, 8 * M, 0.3 * M],
        [0, FLOOR_Y + 0.4 * M, 8 * M, 0.8 * M],
      ].map(([x, y, w, h], i) => (
        <mesh key={i} material={panel} position={[x, y, BACK_Z]}>
          <boxGeometry args={[w, h, 0.4 * M]} />
        </mesh>
      ))}
      {[-3, -1, 1, 3].map((x) => (
        <mesh key={x} material={panel} position={[x * M, (FLOOR_Y + WALL_TOP) / 2, BACK_Z]}>
          <boxGeometry args={[0.15 * M, WALL_TOP - FLOOR_Y, 0.3 * M]} />
        </mesh>
      ))}
      <mesh material={strip} position={[0, FLOOR_Y + 0.82 * M, BACK_Z + 0.21 * M]}>
        <boxGeometry args={[8 * M, 0.02 * M, 0.02 * M]} />
      </mesh>
      <mesh material={panel} position={[LEFT_X, (FLOOR_Y + WALL_TOP) / 2, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[6 * M, WALL_TOP - FLOOR_Y]} />
      </mesh>
      <PracticalLight position={[0, FLOOR_Y + 2.2 * M, 0]} color="#9fd8ff" intensity={30 * ctx.practical} distance={8 * M} flicker={0} animate={false} />
    </group>
  );
}

function Zen({ ctx }: { ctx: PropContext }) {
  const rock = useDisposable(() => std('#6f6a62', 0.95, 0, { flatShading: true }), []);
  const bamboo = useDisposable(() => std(ctx.time === 'evening' ? '#3a5a2a' : '#6f9a3a', 0.6), [ctx.time]);
  const lantern = useDisposable(() => std('#8f8a80', 0.95), []);
  const glow = useDisposable(() => std('#fff0c8', 0.5, 0, { emissive: '#ffcf8a', emissiveIntensity: ctx.time === 'day' ? 0.2 : 2 }), [ctx.time]);
  const stalks = useMemo(() => Array.from({ length: 60 }, (_, i) => ({ x: (-3.5 + hash01(i * 3.1) * 7) * M, z: (-2.4 - hash01(i * 7.7) * 1.6) * M, h: (2.5 + hash01(i * 1.9) * 2) * M })), []);
  const inst = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const d = new THREE.Object3D();
    stalks.forEach((s, i) => {
      d.position.set(s.x, s.h / 2, s.z);
      d.scale.set(1, s.h / M, 1);
      d.rotation.set((hash01(i) - 0.5) * 0.08, 0, (hash01(i * 3) - 0.5) * 0.08);
      d.updateMatrix();
      inst.current?.setMatrixAt(i, d.matrix);
    });
    if (inst.current) inst.current.instanceMatrix.needsUpdate = true;
  }, [stalks]);
  return (
    <group>
      {[
        [-1.4, -0.9, 0.35],
        [1.6, -1.2, 0.5],
        [1.1, 0.9, 0.25],
        [-1.9, 0.6, 0.3],
      ].map(([x, z, s], i) => (
        <mesh key={i} material={rock} position={[x * M, s * 0.3 * M, z * M]} scale={[s * M, s * 0.6 * M, s * 0.8 * M]} castShadow={ctx.shadows} receiveShadow>
          <icosahedronGeometry args={[1, 0]} />
        </mesh>
      ))}
      <instancedMesh ref={inst} args={[undefined, undefined, stalks.length]} material={bamboo}>
        <cylinderGeometry args={[0.035 * M, 0.04 * M, M, 7]} />
      </instancedMesh>
      <group position={[-1.6 * M, 0, -1.6 * M]}>
        <mesh material={lantern} position={[0, 0.3 * M, 0]}>
          <boxGeometry args={[0.18 * M, 0.6 * M, 0.18 * M]} />
        </mesh>
        <mesh material={glow} position={[0, 0.7 * M, 0]}>
          <boxGeometry args={[0.28 * M, 0.22 * M, 0.28 * M]} />
        </mesh>
        <mesh material={lantern} position={[0, 0.87 * M, 0]}>
          <coneGeometry args={[0.3 * M, 0.16 * M, 4]} />
        </mesh>
      </group>
    </group>
  );
}

function Mug({ ctx }: { ctx: PropContext }) {
  const ceramic = useDisposable(() => std('#f1ebe1', 0.3), []);
  const coffee = useDisposable(() => std('#3a1e0e', 0.2), []);
  const steam = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: envTime, uAnimate: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform float uTime, uAnimate; varying vec2 vUv;
          void main(){ float t = uTime*uAnimate; float x = vUv.x - 0.5 + sin(vUv.y*8.0 - t*1.5)*0.12*vUv.y;
            float a = smoothstep(0.25, 0.0, abs(x)) * smoothstep(1.0, 0.2, vUv.y) * smoothstep(0.0, 0.15, vUv.y) * 0.22;
            gl_FragColor = vec4(vec3(1.0), a); }`,
      }),
    [],
  );
  useEffect(() => void (steam.uniforms.uAnimate.value = ctx.animate ? 1 : 0), [steam, ctx.animate]);
  return (
    <group position={[0.3 * M, 0, -0.1 * M]}>
      <mesh material={ceramic} position={[0, 5 * CM, 0]} castShadow={ctx.shadows}>
        <cylinderGeometry args={[4.2 * CM, 3.8 * CM, 10 * CM, 28]} />
      </mesh>
      <mesh material={ceramic} position={[4.6 * CM, 5 * CM, 0]} rotation-z={Math.PI / 2}>
        <torusGeometry args={[2.4 * CM, 0.7 * CM, 10, 20]} />
      </mesh>
      <mesh material={coffee} position={[0, 9.4 * CM, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[3.9 * CM, 28]} />
      </mesh>
      <mesh material={steam} position={[0, 20 * CM, 0]}>
        <planeGeometry args={[8 * CM, 20 * CM]} />
      </mesh>
    </group>
  );
}

function Plants({ ctx }: { ctx: PropContext }) {
  const pot = useDisposable(() => std('#b5653f', 0.8), []);
  const leaf = useDisposable(() => std('#3f6a32', 0.7, 0, { flatShading: true }), []);
  return (
    <group position={[2.0 * M, FLOOR_Y, BACK_Z + 0.5 * M]}>
      <mesh material={pot} position={[0, 0.22 * M, 0]} castShadow={ctx.shadows}>
        <cylinderGeometry args={[0.24 * M, 0.18 * M, 0.44 * M, 16]} />
      </mesh>
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} material={leaf} position={[Math.cos(i * 2.1) * 0.18 * M, (0.6 + hash01(i) * 0.6) * M, Math.sin(i * 2.1) * 0.18 * M]} scale={[0.18 * M, 0.42 * M, 0.08 * M]} rotation={[0.3 * Math.sin(i), i * 0.7, 0.4 * Math.cos(i)]}>
          <sphereGeometry args={[1, 8, 6]} />
        </mesh>
      ))}
    </group>
  );
}

function Clock(_: { ctx: PropContext }) {
  const face = useDisposable(() => std('#f4efe4', 0.6), []);
  const dark = useDisposable(() => std('#2a1e16', 0.5), []);
  const hour = useRef<THREE.Mesh>(null);
  const minute = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const now = new Date();
    const m = now.getMinutes() + now.getSeconds() / 60;
    const h = (now.getHours() % 12) + m / 60;
    if (minute.current) minute.current.rotation.z = -(m / 60) * Math.PI * 2;
    if (hour.current) hour.current.rotation.z = -(h / 12) * Math.PI * 2;
  });
  return (
    <group position={[-1.2 * M, FLOOR_Y + 2.2 * M, BACK_Z + 0.03 * M]}>
      <mesh material={dark}>
        <cylinderGeometry args={[0.2 * M, 0.2 * M, 0.04 * M, 32]} />
      </mesh>
      <mesh material={face} position={[0, 0, 0.021 * M]} rotation-x={Math.PI / 2}>
        <circleGeometry args={[0.18 * M, 32]} />
      </mesh>
      <group position={[0, 0, 0.03 * M]} rotation-x={0}>
        <mesh ref={hour} material={dark}>
          <boxGeometry args={[0.012 * M, 0.2 * M, 0.005 * M]} />
        </mesh>
        <mesh ref={minute} material={dark}>
          <boxGeometry args={[0.008 * M, 0.3 * M, 0.005 * M]} />
        </mesh>
      </group>
    </group>
  );
}

/** A city skyline behind glass: two layers of towers whose windows light up after dark. */
const skylineMaterial = (time: TimeOfDay) => {
  const sky = { day: ['#e3eef7', '#8fb8e0'], sunset: ['#ff9b62', '#3a3f7a'], evening: ['#3c3560', '#141b3a'], night: ['#141b33', '#03050d'] }[time];
  const towers = { day: ['#8a98ab', '#5d6878'], sunset: ['#5a4058', '#2e2436'], evening: ['#1c2036', '#0e111c'], night: ['#10131f', '#07090f'] }[time];
  return new THREE.ShaderMaterial({
    uniforms: {
      uHorizon: { value: new THREE.Color(sky[0]) },
      uTop: { value: new THREE.Color(sky[1]) },
      uFar: { value: new THREE.Color(towers[0]) },
      uNear: { value: new THREE.Color(towers[1]) },
      uLit: { value: { day: 0, sunset: 0.4, evening: 0.85, night: 1 }[time] },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 uHorizon, uTop, uFar, uNear; uniform float uLit; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      vec3 windows(vec2 uv, float cols, float rows, float seed, vec3 base){
        vec2 c = floor(uv * vec2(cols, rows)); vec2 f = fract(uv * vec2(cols, rows));
        float pane = step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.75);
        float on = step(1.0 - 0.45 * uLit, h(c + seed));
        vec3 warm = mix(vec3(1.0, 0.8, 0.5), vec3(0.75, 0.85, 1.0), step(0.7, h(c + seed + 3.1)));
        return base + pane * (on * warm * uLit * 0.9 + (1.0 - uLit) * vec3(0.12, 0.15, 0.18));
      }
      void main(){
        vec2 uv = vUv;
        vec3 col = mix(uHorizon, uTop, pow(uv.y, 0.8));
        float fx = floor(uv.x * 26.0);
        if (uv.y < 0.25 + h(vec2(fx, 1.0)) * 0.35) col = windows(uv, 26.0 * 9.0, 120.0, 7.0, uFar) * 0.9 + col * 0.1;
        float nx = floor(uv.x * 11.0 + 0.4);
        if (uv.y < 0.1 + h(vec2(nx, 9.0)) * 0.3) col = windows(uv, 11.0 * 12.0, 70.0, 19.0, uNear);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
};

function Office({ ctx }: { ctx: PropContext }) {
  const glass = useDisposable(() => skylineMaterial(ctx.time), [ctx.time]);
  const alu = useDisposable(() => std('#3a3f46', 0.4, 0.7), []);
  const plastic = useDisposable(() => std('#1c1e22', 0.5), []);
  const cabinet = useDisposable(() => std('#8a9098', 0.45, 0.5), []);
  const screen = useDisposable(() => std('#0e1420', 0.3, 0, { emissive: '#4a6a9a', emissiveIntensity: ctx.time === 'day' ? 0.3 : 0.5 }), [ctx.time]);
  const w = 4.6 * M;
  const h = 1.7 * M;
  const cy = FLOOR_Y + 1.75 * M;
  const z = BACK_Z + 0.015 * M;
  return (
    <group>
      {/* Floor-to-ceiling glass along the back wall. */}
      <mesh material={glass} position={[0.2 * M, cy, z]}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {[cy - h / 2, cy + h / 2].map((y) => (
        <mesh key={y} material={alu} position={[0.2 * M, y, z + 0.03 * M]}>
          <boxGeometry args={[w + 0.1 * M, 0.07 * M, 0.08 * M]} />
        </mesh>
      ))}
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} material={alu} position={[0.2 * M - w / 2 + (i * w) / 4, cy, z + 0.03 * M]}>
          <boxGeometry args={[0.05 * M, h, 0.07 * M]} />
        </mesh>
      ))}
      {/* Monitor on the desk, angled towards the reader. */}
      <group position={[0.44 * M, 0, -0.33 * M]} rotation-y={-0.35}>
        <mesh material={plastic} position={[0, 0.8 * CM, 0]} castShadow={ctx.shadows}>
          <boxGeometry args={[22 * CM, 1.6 * CM, 16 * CM]} />
        </mesh>
        <mesh material={plastic} position={[0, 12 * CM, -2 * CM]}>
          <boxGeometry args={[4 * CM, 22 * CM, 2 * CM]} />
        </mesh>
        <mesh material={plastic} position={[0, 33 * CM, 0]} castShadow={ctx.shadows}>
          <boxGeometry args={[60 * CM, 36 * CM, 2.4 * CM]} />
        </mesh>
        <mesh material={screen} position={[0, 33.5 * CM, 1.25 * CM]}>
          <planeGeometry args={[57 * CM, 32 * CM]} />
        </mesh>
      </group>
      {/* Filing cabinet against the side wall. */}
      <group position={[LEFT_X + 0.35 * M, FLOOR_Y, BACK_Z + 0.9 * M]}>
        <mesh material={cabinet} position={[0, 0.66 * M, 0]} castShadow={ctx.shadows} receiveShadow>
          <boxGeometry args={[0.5 * M, 1.32 * M, 0.62 * M]} />
        </mesh>
        {[0.3, 0.72, 1.12].map((y) => (
          <mesh key={y} material={alu} position={[0.26 * M, y * M, 0]}>
            <boxGeometry args={[0.02 * M, 0.03 * M, 0.16 * M]} />
          </mesh>
        ))}
      </group>
      <PracticalLight position={[0, FLOOR_Y + 2.6 * M, 0.2 * M]} color="#eef3ff" intensity={30 * ctx.practical} distance={7 * M} flicker={0} animate={false} />
      <PracticalLight position={[0.44 * M, 0.35 * M, 0]} color="#bcd2f0" intensity={3 * ctx.practical} distance={1.6 * M} flicker={0} animate={false} />
    </group>
  );
}

interface Palm {
  x: number;
  z: number;
  y?: number;
  height: number;
  /** Direction (radians) the trunk leans towards. */
  lean: number;
}

/** Palms, plus a small islet with its own palms far out in the lagoon. */
function Palms({ ctx }: { ctx: PropContext }) {
  const night = ctx.time === 'night' || ctx.time === 'evening';
  const trunkMat = useDisposable(() => std(night ? '#2e241c' : '#8a6a4a', 0.95), [night]);
  const frondMat = useDisposable(() => std(night ? '#13261a' : '#3d8a3a', 0.75, 0, { flatShading: true, side: THREE.DoubleSide }), [night]);
  const nutMat = useDisposable(() => std('#4a3018', 0.7), []);
  const sandMat = useDisposable(() => std(new THREE.Color('#e9d6a8').lerp(new THREE.Color(ctx.horizon), 0.45).getStyle(), 1, 0, { flatShading: true }), [ctx.horizon]);
  const frondGeo = useDisposable(() => new THREE.SphereGeometry(1, 8, 4).translate(1, 0, 0), []);
  const palms = useMemo<Palm[]>(
    () => [
      { x: -0.95 * M, z: -0.84 * M, height: 3.4 * M, lean: Math.PI + 0.35 },
      { x: 0.95 * M, z: -0.86 * M, height: 4 * M, lean: -0.3 },
      { x: -2.3 * M, z: -0.6 * M, height: 5.2 * M, lean: 0.4 },
      { x: -3.4 * M, z: 0.5 * M, height: 6.4 * M, lean: 0.1 },
      { x: 2.5 * M, z: -0.7 * M, height: 5.6 * M, lean: Math.PI - 0.5 },
      { x: 3.6 * M, z: 0.7 * M, height: 6.8 * M, lean: Math.PI - 0.2 },
      { x: -5.2 * M, z: -0.3 * M, height: 5.8 * M, lean: 0.6 },
      { x: 5.4 * M, z: -0.2 * M, height: 6 * M, lean: Math.PI - 0.6 },
      { x: -14.4, y: 0.9, z: -34, height: 2.4, lean: 0.3 },
      { x: -12.6, y: 1.1, z: -33.5, height: 2.8, lean: Math.PI - 0.4 },
    ],
    [],
  );
  const { trunks, fronds, nuts } = useMemo(() => {
    const d = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const trunks: THREE.Matrix4[] = [];
    const fronds: THREE.Matrix4[] = [];
    const nuts: THREE.Matrix4[] = [];
    palms.forEach((p, pi) => {
      const segs = 8;
      const r = Math.min(p.height * 0.028, 0.065 * M);
      const at = (t: number) => new THREE.Vector3(p.x + Math.cos(p.lean) * t * t * p.height * 0.32, (p.y ?? 0) + t * p.height, p.z + Math.sin(p.lean) * t * t * p.height * 0.32);
      for (let i = 0; i < segs; i++) {
        const a = at(i / segs);
        const b = at((i + 1) / segs);
        const dir = b.clone().sub(a);
        d.position.copy(a).add(b).multiplyScalar(0.5);
        d.quaternion.setFromUnitVectors(up, dir.clone().normalize());
        const taper = 1 - (i / segs) * 0.35;
        d.scale.set(r * taper, dir.length() * 1.05, r * taper);
        d.updateMatrix();
        trunks.push(d.matrix.clone());
      }
      const top = at(1);
      const n = 9;
      for (let i = 0; i < n; i++) {
        const len = p.height * (0.24 + hash01(pi * 31 + i) * 0.08);
        d.position.copy(top);
        d.rotation.set(0, (i / n) * Math.PI * 2 + hash01(pi + i * 7) * 0.4, -(0.35 + hash01(pi * 3 + i) * 0.45), 'YZX');
        d.scale.set(len / 2, p.height * 0.006, p.height * 0.045);
        d.updateMatrix();
        fronds.push(d.matrix.clone());
      }
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + pi;
        d.position.set(top.x + Math.cos(a) * r * 1.6, top.y - r * 1.8, top.z + Math.sin(a) * r * 1.6);
        d.rotation.set(0, 0, 0);
        d.scale.setScalar(r * 1.3);
        d.updateMatrix();
        nuts.push(d.matrix.clone());
      }
    });
    return { trunks, fronds, nuts };
  }, [palms]);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const frondRef = useRef<THREE.InstancedMesh>(null);
  const nutRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    trunks.forEach((m, i) => trunkRef.current?.setMatrixAt(i, m));
    fronds.forEach((m, i) => frondRef.current?.setMatrixAt(i, m));
    nuts.forEach((m, i) => nutRef.current?.setMatrixAt(i, m));
    [trunkRef, frondRef, nutRef].forEach((r) => r.current && (r.current.instanceMatrix.needsUpdate = true));
  }, [trunks, fronds, nuts]);
  return (
    <group>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, trunks.length]} material={trunkMat} castShadow={ctx.shadows}>
        <cylinderGeometry args={[0.85, 1, 1, 8]} />
      </instancedMesh>
      <instancedMesh ref={frondRef} args={[frondGeo, undefined, fronds.length]} material={frondMat} castShadow={ctx.shadows} />
      <instancedMesh ref={nutRef} args={[undefined, undefined, nuts.length]} material={nutMat}>
        <sphereGeometry args={[1, 10, 8]} />
      </instancedMesh>
      <mesh material={sandMat} position={[-13.5, -0.4, -34]} scale={[5, 1.4, 2.6]}>
        <sphereGeometry args={[1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
    </group>
  );
}

/** Green phosphor terminal: rows of text, scanlines and a blinking cursor. */
const terminalMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: envTime, uAnimate: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform float uTime, uAnimate; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5453); }
      void main(){
        vec2 uv = vUv;
        float rows = 12.0; float row = floor((1.0 - uv.y) * rows); float fy = fract((1.0 - uv.y) * rows);
        float last = 9.0;
        float len = row < last ? 0.25 + h(vec2(row, 3.0)) * 0.6 : 0.18;
        float ch = floor(uv.x * 34.0);
        float glyph = step(0.3, h(vec2(ch, row))) * step(uv.x, len) * step(0.08, uv.x) * step(0.25, fy) * step(fy, 0.75) * step(row, last);
        float cursor = step(abs(row - last), 0.1) * step(len, uv.x) * step(uv.x, len + 0.03) * step(0.2, fy) * step(fy, 0.8) * step(0.5, fract(uTime * uAnimate * 0.9 + 0.25));
        vec3 col = vec3(0.01, 0.05, 0.025) + vec3(0.2, 0.9, 0.45) * (glyph * 0.7 + cursor * 0.9);
        col *= 0.82 + 0.18 * sin(uv.y * 420.0);
        col *= 1.0 - length(uv - 0.5) * 0.6;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });

/** Bare bulb in a wire cage that stutters now and then. */
function BunkerBulb({ ctx, y }: { ctx: PropContext; y: number }) {
  const bulb = useDisposable(() => std('#fff2c8', 0.3, 0, { emissive: '#ffd27a', emissiveIntensity: 3 }), []);
  const wire = useDisposable(() => std('#1a1a18', 0.6, 0.6), []);
  const light = useRef<THREE.PointLight>(null);
  const intensity = 45 * ctx.practical;
  useFrame(() => {
    if (!light.current) return;
    const t = envTime.value;
    // Mostly steady, with a short brown-out every few seconds.
    const dip = ctx.animate && Math.sin(t * 0.9) > 0.96 ? 0.35 + 0.35 * Math.sin(t * 60) : 1;
    light.current.intensity = intensity * dip;
    bulb.emissiveIntensity = 3 * dip;
  });
  return (
    <group position={[0, y, -0.1 * M]}>
      <mesh material={wire} position={[0, (WALL_TOP - y) / 2, 0]}>
        <cylinderGeometry args={[0.004 * M, 0.004 * M, WALL_TOP - y, 4]} />
      </mesh>
      <mesh material={bulb}>
        <sphereGeometry args={[0.045 * M, 16, 12]} />
      </mesh>
      {[0, Math.PI / 3, (2 * Math.PI) / 3].map((r) => (
        <mesh key={r} material={wire} rotation-y={r}>
          <torusGeometry args={[0.07 * M, 0.003 * M, 4, 20]} />
        </mesh>
      ))}
      <pointLight ref={light} color="#ffd890" intensity={intensity} distance={10 * M} decay={1.4} />
    </group>
  );
}

function Bunker({ ctx }: { ctx: PropContext }) {
  const concrete = useDisposable(() => std('#7c7a72', 0.95, 0, { map: groundTexture('snow', 256) }), []);
  const steel = useDisposable(() => std('#8a908a', 0.55, 0.35, { map: groundTexture('metal', 256) }), []);
  const dark = useDisposable(() => std('#3a3d38', 0.5, 0.35), []);
  const pipe = useDisposable(() => std('#4d5a4c', 0.5, 0.6), []);
  const hazard = useDisposable(() => {
    const tex = hazardTexture().clone();
    tex.repeat.set(28, 1);
    tex.needsUpdate = true;
    return std('#ffffff', 0.7, 0, { map: tex });
  }, []);
  const sign = useDisposable(() => std('#e8b818', 0.6), []);
  const ink = useDisposable(() => std('#141410', 0.7), []);
  const casing = useDisposable(() => std('#b8b09a', 0.6), []);
  const screen = useDisposable(terminalMaterial, []);
  const alarm = useDisposable(() => std('#ff3a2a', 0.4, 0, { emissive: '#ff2a1a', emissiveIntensity: 1.6 }), []);
  const crate = useDisposable(() => std('#4a5434', 0.85), []);
  useEffect(() => void (screen.uniforms.uAnimate.value = ctx.animate ? 1 : 0), [screen, ctx.animate]);
  useEffect(() => () => hazard.map?.dispose(), [hazard]);
  const wallH = WALL_TOP - FLOOR_Y;
  const door = { x: -1.1 * M, y: FLOOR_Y + 1.15 * M, r: 0.95 * M };
  return (
    <group>
      {/* Concrete shell. */}
      <mesh material={concrete} position={[0, (FLOOR_Y + WALL_TOP) / 2, BACK_Z]} receiveShadow>
        <planeGeometry args={[8 * M, wallH]} />
      </mesh>
      <mesh material={concrete} position={[LEFT_X, (FLOOR_Y + WALL_TOP) / 2, 0]} rotation-y={Math.PI / 2} receiveShadow>
        <planeGeometry args={[6 * M, wallH]} />
      </mesh>
      <mesh material={concrete} position={[0, WALL_TOP, 0]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[8 * M, 6 * M]} />
      </mesh>
      <mesh material={hazard} position={[0, FLOOR_Y + 0.12 * M, BACK_Z + 0.012 * M]}>
        <planeGeometry args={[8 * M, 0.24 * M]} />
      </mesh>
      {/* Vault door with its locking wheel. */}
      <group position={[door.x, door.y, BACK_Z + 0.1 * M]}>
        <mesh material={dark} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[door.r * 1.12, door.r * 1.12, 0.12 * M, 48]} />
        </mesh>
        <mesh material={steel} position-z={0.08 * M} rotation-x={Math.PI / 2} castShadow={ctx.shadows}>
          <cylinderGeometry args={[door.r, door.r, 0.14 * M, 48]} />
        </mesh>
        {[0.62, 0.86].map((k) => (
          <mesh key={k} material={dark} position-z={0.16 * M}>
            <torusGeometry args={[door.r * k, 0.02 * M, 8, 48]} />
          </mesh>
        ))}
        <group position-z={0.3 * M}>
          <mesh material={dark}>
            <torusGeometry args={[0.32 * M, 0.035 * M, 10, 32]} />
          </mesh>
          {[0, Math.PI / 3, (2 * Math.PI) / 3].map((r) => (
            <mesh key={r} material={dark} rotation-z={r}>
              <boxGeometry args={[0.64 * M, 0.04 * M, 0.04 * M]} />
            </mesh>
          ))}
          <mesh material={dark} position-z={-0.07 * M} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.06 * M, 0.06 * M, 0.16 * M, 16]} />
          </mesh>
        </group>
        <mesh material={alarm} position={[door.r * 1.25, door.r * 0.9, 0.06 * M]}>
          <sphereGeometry args={[0.06 * M, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      </group>
      {/* Radiation warning sign. */}
      <group position={[1.1 * M, FLOOR_Y + 1.9 * M, BACK_Z + 0.015 * M]}>
        <mesh material={sign}>
          <circleGeometry args={[0.3 * M, 40]} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} material={ink} position-z={0.002 * M}>
            <ringGeometry args={[0.075 * M, 0.25 * M, 16, 1, Math.PI / 2 - Math.PI / 6 + (i * 2 * Math.PI) / 3, Math.PI / 3]} />
          </mesh>
        ))}
        <mesh material={ink} position-z={0.002 * M}>
          <circleGeometry args={[0.05 * M, 20]} />
        </mesh>
      </group>
      {/* Ventilation pipes along the walls. */}
      {[2.45, 2.62].map((y, i) => (
        <mesh key={y} material={pipe} position={[0, FLOOR_Y + y * M, BACK_Z + (0.12 + i * 0.05) * M]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[(0.07 - i * 0.025) * M, (0.07 - i * 0.025) * M, 8 * M, 14]} />
        </mesh>
      ))}
      <mesh material={pipe} position={[LEFT_X + 0.12 * M, FLOOR_Y + 2.45 * M, 0]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.07 * M, 0.07 * M, 6 * M, 14]} />
      </mesh>
      {/* Supply crates stacked in the corner. */}
      {[
        [2.1, 0, 0.55],
        [2.75, 0, 0.5],
        [2.4, 0.55, 0.45],
      ].map(([x, y, s], i) => (
        <mesh key={i} material={crate} position={[x * M, FLOOR_Y + (y + s / 2) * M, BACK_Z + 0.45 * M]} rotation-y={(hash01(i) - 0.5) * 0.3} castShadow={ctx.shadows} receiveShadow>
          <boxGeometry args={[s * M, s * M, s * M]} />
        </mesh>
      ))}
      {/* Terminal on the table. */}
      <group position={[0.46 * M, 0, -0.3 * M]} rotation-y={-0.4}>
        <mesh material={casing} position={[0, 17 * CM, -4 * CM]} castShadow={ctx.shadows}>
          <boxGeometry args={[40 * CM, 34 * CM, 36 * CM]} />
        </mesh>
        <mesh material={screen} position={[0, 18 * CM, 14.1 * CM]}>
          <planeGeometry args={[30 * CM, 23 * CM]} />
        </mesh>
        <pointLight position={[0, 18 * CM, 30 * CM]} color="#6aff9a" intensity={2.5 * ctx.practical} distance={1.4 * M} decay={1.6} />
      </group>
      <BunkerBulb ctx={ctx} y={FLOOR_Y + 1.95 * M} />
    </group>
  );
}

export function Props({ kinds, ctx }: { kinds: PropKind[]; ctx: PropContext }) {
  return (
    <>
      {kinds.map((k) => {
        switch (k) {
          case 'room':
            return <Room key={k} ctx={ctx} />;
          case 'cabin':
            return <Room key={k} ctx={ctx} logs />;
          case 'shelves-traditional':
            return <Shelves key={k} variant="traditional" ctx={ctx} />;
          case 'shelves-modern':
            return <Shelves key={k} variant="modern" ctx={ctx} />;
          case 'shelves-magic':
            return <Shelves key={k} variant="magic" ctx={ctx} />;
          case 'window-rain':
            return <Window key={k} kind="rain" ctx={ctx} />;
          case 'window-snow':
            return <Window key={k} kind="snow" ctx={ctx} />;
          case 'window-night':
            return <Window key={k} kind="night" ctx={ctx} />;
          case 'window-day':
            return <Window key={k} kind="day" ctx={ctx} />;
          case 'fireplace':
            return <Fireplace key={k} ctx={ctx} />;
          case 'candles':
            return (
              <Candles
                key={k}
                ctx={ctx}
                positions={[
                  [-0.3 * M, 0, -0.2 * M],
                  [-0.26 * M, 0, -0.26 * M],
                  [0.32 * M, 0, -0.24 * M],
                ]}
              />
            );
          case 'lamp':
            return <Lamp key={k} ctx={ctx} />;
          case 'forest':
            return <Forest key={k} ctx={ctx} />;
          case 'mountains':
            return <Mountains key={k} ctx={ctx} />;
          case 'ocean':
            return <Water key={k} kind="ocean" ctx={ctx} />;
          case 'lake':
            return <Water key={k} kind="lake" ctx={ctx} />;
          case 'cafe':
            return <Cafe key={k} ctx={ctx} />;
          case 'gothic':
            return <Gothic key={k} ctx={ctx} />;
          case 'station':
            return <Station key={k} ctx={ctx} />;
          case 'zen':
            return <Zen key={k} ctx={ctx} />;
          case 'office':
            return <Office key={k} ctx={ctx} />;
          case 'palms':
            return <Palms key={k} ctx={ctx} />;
          case 'lagoon':
            return <Water key={k} kind="lagoon" ctx={ctx} />;
          case 'bunker':
            return <Bunker key={k} ctx={ctx} />;
          case 'mug':
            return <Mug key={k} ctx={ctx} />;
          case 'plants':
            return <Plants key={k} ctx={ctx} />;
          case 'clock':
            return <Clock key={k} ctx={ctx} />;
          default:
            return null;
        }
      })}
    </>
  );
}
