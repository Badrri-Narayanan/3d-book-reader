import * as THREE from 'three';

let WHITE: THREE.DataTexture | null = null;
/** 1×1 white texture: keeps USE_MAP defined so the shader variant never recompiles. */
export const whiteTexture = (): THREE.DataTexture => {
  if (!WHITE) {
    WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    WHITE.colorSpace = THREE.SRGBColorSpace;
    WHITE.needsUpdate = true;
  }
  return WHITE;
};

export interface PaperUniforms {
  uBackMap: { value: THREE.Texture };
  uGrain: { value: number };
  uGutter: { value: number };
  uBackTint: { value: THREE.Color };
  /** Light reaching a lifted leaf by bounce and through the thin sheet (0 when lying flat). */
  uTranslucent: { value: number };
}

/**
 * Double-sided paper: the front face samples `map` (recto), the back face samples
 * `uBackMap` mirrored horizontally (verso) — one mesh, one draw call per leaf.
 * Adds paper grain and a soft darkening into the gutter where paper curves away from light.
 */
export class PaperMaterial extends THREE.MeshStandardMaterial {
  readonly paper: PaperUniforms;

  constructor(params: { color: THREE.ColorRepresentation; roughness: number; grain: number; gutter: number }) {
    super({ color: params.color, roughness: params.roughness, metalness: 0, side: THREE.DoubleSide, map: whiteTexture() });
    this.paper = {
      uBackMap: { value: whiteTexture() },
      uGrain: { value: params.grain },
      uGutter: { value: params.gutter },
      uBackTint: { value: new THREE.Color(1, 1, 1) },
      uTranslucent: { value: 0 },
    };
    this.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.paper);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform sampler2D uBackMap;
uniform float uGrain;
uniform float uGutter;
uniform vec3 uBackTint;
uniform float uTranslucent;
float paperHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float paperNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  float a = paperHash(i), b = paperHash(i + vec2(1.0, 0.0)), c = paperHash(i + vec2(0.0, 1.0)), d = paperHash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}`,
        )
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
  vec4 pageTexel = gl_FrontFacing ? texture2D(map, vMapUv) : texture2D(uBackMap, vec2(1.0 - vMapUv.x, vMapUv.y));
  diffuseColor *= pageTexel;
  if (!gl_FrontFacing) diffuseColor.rgb *= uBackTint;
  // Fibre-like grain (two octaves of value noise) — subtle, multiplies only the paper.
  float grain = paperNoise(vMapUv * vec2(220.0, 300.0)) * 0.6 + paperNoise(vMapUv * vec2(40.0, 55.0)) * 0.4;
  diffuseColor.rgb *= 1.0 - uGrain * (grain - 0.5);
  // Gutter shading: pages darken as they curve into the binding.
  float gut = smoothstep(0.0, uGutter, vMapUv.x);
  diffuseColor.rgb *= mix(0.62, 1.0, gut);
#endif`,
        )
        // Scaled by the page's own colour (after the texture), so ink stays dark while paper glows.
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * uTranslucent;');
    };
    // Variants with the same chunks can share a program.
    this.customProgramCacheKey = () => 'paper-v2';
  }

  setPages(front: THREE.Texture | null, back: THREE.Texture | null) {
    const f = front ?? whiteTexture();
    if (this.map !== f) this.map = f;
    this.paper.uBackMap.value = back ?? whiteTexture();
  }
}
