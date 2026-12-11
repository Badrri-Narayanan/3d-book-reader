import * as THREE from 'three';
import type { ThemeVisuals } from '../themes/types';
import { clothNormalMap, leatherNormalMap } from './proceduralTextures';

/** Binding colour derived from the cover art, scaled per theme (darker cloth, brighter lacquer). */
export function bindingColor(theme: ThemeVisuals, coverColor?: string): THREE.Color {
  const c = new THREE.Color(coverColor ?? theme.cover.fallbackColor);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (theme.cover.kind === 'lacquer') {
    // Stylized: keep the hue but move to an elegant mid-tone pastel.
    c.setHSL(hsl.h, Math.min(0.6, Math.max(0.42, hsl.s)), 0.56);
  } else {
    c.setHSL(hsl.h, Math.min(0.5, hsl.s * 0.9 + 0.08), Math.max(0.12, Math.min(0.32, hsl.l * theme.cover.colorScale)));
  }
  return c;
}

/** Board material: woven cloth, pebbled leather, or a soft lacquer, all PBR. */
export function updateCoverMaterial(m: THREE.MeshPhysicalMaterial, theme: ThemeVisuals, color: THREE.Color): void {
  m.color.copy(color);
  m.roughness = theme.cover.roughness;
  m.metalness = 0;
  m.clearcoat = theme.cover.clearcoat;
  m.clearcoatRoughness = 0.35;
  m.sheen = theme.cover.sheen;
  m.sheenColor = color.clone().lerp(new THREE.Color('#ffffff'), 0.35);
  m.sheenRoughness = 0.6;
  const normal = theme.cover.kind === 'cloth' ? clothNormalMap() : theme.cover.kind === 'leather' ? leatherNormalMap() : null;
  if (normal) {
    normal.repeat.set(6, 6);
    m.normalScale = new THREE.Vector2(0.35, 0.35);
  }
  if (m.normalMap !== normal) {
    m.normalMap = normal;
    m.needsUpdate = true;
  }
}
