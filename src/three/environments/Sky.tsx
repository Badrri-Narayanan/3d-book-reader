import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Palette } from './types';
import { envTime } from './shared';

/**
 * Gradient sky dome with sun/moon glow, twinkling stars and drifting clouds — one
 * shader on a back-faced sphere, so a whole sky costs a single draw call.
 */
export function Sky({ palette, animate }: { palette: Palette; animate: boolean }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new THREE.Color() },
          uHorizon: { value: new THREE.Color() },
          uBottom: { value: new THREE.Color() },
          uSunDir: { value: new THREE.Vector3(0, 1, 0) },
          uSunColor: { value: new THREE.Color() },
          uSunSize: { value: 0 },
          uStars: { value: 0 },
          uClouds: { value: 0 },
          uTime: envTime,
          uAnimate: { value: 1 },
        },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          uniform vec3 uTop, uHorizon, uBottom, uSunDir, uSunColor; uniform float uSunSize, uStars, uClouds, uTime, uAnimate;
          varying vec3 vDir;
          float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
          float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
            float a=fract(sin(dot(i,vec2(12.9,78.2)))*43758.5), b=fract(sin(dot(i+vec2(1,0),vec2(12.9,78.2)))*43758.5),
                  c=fract(sin(dot(i+vec2(0,1),vec2(12.9,78.2)))*43758.5), d=fract(sin(dot(i+vec2(1,1),vec2(12.9,78.2)))*43758.5);
            return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
          float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*n2(p); p*=2.03; a*=.5; } return v; }
          void main(){
            vec3 d = normalize(vDir);
            float y = d.y;
            vec3 col = y > 0. ? mix(uHorizon, uTop, pow(clamp(y,0.,1.), .55)) : mix(uHorizon, uBottom, pow(clamp(-y*3.,0.,1.), .7));
            // Sun / moon: tight disc plus a wide glow.
            if (uSunSize > 0.) {
              float c = dot(d, normalize(uSunDir));
              col += uSunColor * (smoothstep(1. - uSunSize*.02, 1. - uSunSize*.012, c) * 2.5 + pow(max(c,0.), 24.) * .45 + pow(max(c,0.), 3.) * .12);
            }
            // Stars: hashed cells, twinkling, fading towards the horizon.
            if (uStars > 0. && y > 0.) {
              vec3 cell = floor(d * 260.);
              float s = h(cell);
              float tw = .6 + .4 * sin(uTime * uAnimate * (1. + s * 3.) + s * 40.);
              col += vec3(.9,.95,1.) * step(.9965, s) * tw * uStars * smoothstep(0., .25, y);
            }
            // Clouds drifting slowly in the upper sky.
            if (uClouds > 0. && y > 0.02) {
              vec2 uv = d.xz / (y + .25) * 1.4 + vec2(uTime * uAnimate * .006, 0.);
              float c = smoothstep(.5, .85, fbm(uv * 1.3));
              col = mix(col, mix(uHorizon, vec3(1.), .55), c * uClouds * smoothstep(.02, .3, y));
            }
            gl_FragColor = vec4(col, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => {
    const u = material.uniforms;
    u.uTop.value.set(palette.skyTop);
    u.uHorizon.value.set(palette.skyHorizon);
    u.uBottom.value.set(palette.skyBottom);
    u.uSunSize.value = palette.sun ? palette.sun.size * 100 : 0;
    if (palette.sun) {
      u.uSunDir.value.set(...palette.sun.dir);
      u.uSunColor.value.set(palette.sun.color);
    }
    u.uStars.value = palette.stars;
    u.uClouds.value = palette.clouds;
    u.uAnimate.value = animate ? 1 : 0;
  }, [palette, animate, material]);
  return (
    <mesh material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[42, 32, 16]} />
    </mesh>
  );
}
