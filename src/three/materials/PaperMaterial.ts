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

/** Highlight rectangles per page face (search hits, the sentence being read aloud). */
export const MAX_HIGHLIGHTS = 24;

/** Highlight kinds → colour index in the shader. */
export const HIGHLIGHT_KIND = { match: 0, current: 1, speech: 2 } as const;
export type HighlightKind = keyof typeof HIGHLIGHT_KIND;

export interface Highlight {
  /** Normalised page-image rectangle (0..1), top-left origin. */
  rect: [number, number, number, number];
  kind: HighlightKind;
}

export interface PaperUniforms {
  uBackMap: { value: THREE.Texture };
  uGrain: { value: number };
  uGutter: { value: number };
  uBackTint: { value: THREE.Color };
  /** Light reaching a lifted leaf by bounce and through the thin sheet (0 when lying flat). */
  uTranslucent: { value: number };
  /** 1 for right-to-left books: the whole book is mirrored, so page images are flipped back. */
  uMirror: { value: number };
  uHlFront: { value: THREE.Vector4[] };
  uHlFrontKind: { value: number[] };
  uHlFrontCount: { value: number };
  uHlBack: { value: THREE.Vector4[] };
  uHlBackKind: { value: number[] };
  uHlBackCount: { value: number };
  /** Reading mode: remap page luminance between ink and paper colours (0 = original). */
  uRemap: { value: number };
  uInk: { value: THREE.Color };
  uPaperTone: { value: THREE.Color };
  /** Self-illumination for dark reading modes (like a backlit screen) so text stays legible. */
  uGlow: { value: number };
}

const vec4s = () => Array.from({ length: MAX_HIGHLIGHTS }, () => new THREE.Vector4());
const kinds = () => new Array<number>(MAX_HIGHLIGHTS).fill(0);

/**
 * Double-sided paper: the front face samples `map` (recto), the back face samples
 * `uBackMap` mirrored horizontally (verso) — one mesh, one draw call per leaf.
 * Adds paper grain, gutter shading, reading-mode colour remapping and highlight
 * rectangles, so search hits and read-aloud never require re-rendering a page.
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
      uMirror: { value: 0 },
      uHlFront: { value: vec4s() },
      uHlFrontKind: { value: kinds() },
      uHlFrontCount: { value: 0 },
      uHlBack: { value: vec4s() },
      uHlBackKind: { value: kinds() },
      uHlBackCount: { value: 0 },
      uRemap: { value: 0 },
      uInk: { value: new THREE.Color('#1c1916') },
      uPaperTone: { value: new THREE.Color('#ffffff') },
      uGlow: { value: 0 },
    };
    this.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.paper);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
#define MAX_HL ${MAX_HIGHLIGHTS}
uniform sampler2D uBackMap;
uniform float uGrain;
uniform float uGutter;
uniform vec3 uBackTint;
uniform float uTranslucent;
uniform float uMirror;
uniform vec4 uHlFront[MAX_HL];
uniform float uHlFrontKind[MAX_HL];
uniform int uHlFrontCount;
uniform vec4 uHlBack[MAX_HL];
uniform float uHlBackKind[MAX_HL];
uniform int uHlBackCount;
uniform float uRemap;
uniform vec3 uInk;
uniform vec3 uPaperTone;
uniform float uGlow;
float paperHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float paperNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  float a = paperHash(i), b = paperHash(i + vec2(1.0, 0.0)), c = paperHash(i + vec2(0.0, 1.0)), d = paperHash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
vec3 hlColor(float k) {
  if (k < 0.5) return vec3(1.0, 0.86, 0.35);   // search match: highlighter yellow
  if (k < 1.5) return vec3(1.0, 0.62, 0.22);   // current match: orange
  return vec3(0.62, 0.78, 1.0);                // spoken sentence: soft blue
}
vec3 applyHighlights(vec3 c, vec2 p, bool front) {
  for (int i = 0; i < MAX_HL; i++) {
    if (i >= (front ? uHlFrontCount : uHlBackCount)) break;
    vec4 r = front ? uHlFront[i] : uHlBack[i];
    if (p.x >= r.x && p.x <= r.x + r.z && p.y >= r.y && p.y <= r.y + r.w) {
      c *= mix(vec3(1.0), hlColor(front ? uHlFrontKind[i] : uHlBackKind[i]), 0.75);
    }
  }
  return c;
}`,
        )
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
  // Page-image coordinates: x across the printed page, y from its top edge.
  float faceU = gl_FrontFacing ? vMapUv.x : 1.0 - vMapUv.x;
  vec2 pageUv = vec2(uMirror > 0.5 ? 1.0 - faceU : faceU, vMapUv.y);
  vec4 pageTexel = gl_FrontFacing ? texture2D(map, pageUv) : texture2D(uBackMap, pageUv);
  // Reading modes remap luminance (ink ↔ paper) and keep some colour for illustrations.
  if (uRemap > 0.0) {
    float lum = dot(pageTexel.rgb, vec3(0.299, 0.587, 0.114));
    vec3 remapped = mix(uInk, uPaperTone, lum) + (pageTexel.rgb - vec3(lum)) * 0.55;
    pageTexel.rgb = mix(pageTexel.rgb, clamp(remapped, 0.0, 1.0), uRemap);
  }
  pageTexel.rgb = applyHighlights(pageTexel.rgb, vec2(pageUv.x, 1.0 - pageUv.y), gl_FrontFacing);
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
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * (uTranslucent + uGlow);');
    };
    // Variants with the same chunks can share a program.
    this.customProgramCacheKey = () => 'paper-v3';
  }

  setPages(front: THREE.Texture | null, back: THREE.Texture | null) {
    const f = front ?? whiteTexture();
    if (this.map !== f) this.map = f;
    this.paper.uBackMap.value = back ?? whiteTexture();
  }

  /** Set the highlight rectangles of one face; returns true if anything changed. */
  setHighlights(face: 'front' | 'back', list: Highlight[]): boolean {
    const rects = face === 'front' ? this.paper.uHlFront : this.paper.uHlBack;
    const kindsU = face === 'front' ? this.paper.uHlFrontKind : this.paper.uHlBackKind;
    const count = face === 'front' ? this.paper.uHlFrontCount : this.paper.uHlBackCount;
    const n = Math.min(MAX_HIGHLIGHTS, list.length);
    let changed = count.value !== n;
    for (let i = 0; i < n; i++) {
      const [x, y, w, h] = list[i].rect;
      const v = rects.value[i];
      const k = HIGHLIGHT_KIND[list[i].kind];
      if (v.x !== x || v.y !== y || v.z !== w || v.w !== h || kindsU.value[i] !== k) changed = true;
      v.set(x, y, w, h);
      kindsU.value[i] = k;
    }
    count.value = n;
    return changed;
  }
}
