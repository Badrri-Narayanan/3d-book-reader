import type { ThemeId } from '../../types/settings';

export interface ThemeVisuals {
  id: ThemeId;
  label: string;
  paper: { color: string; backTint: string; roughness: number; grain: number; edge: string; translucency: number };
  cover: {
    kind: 'cloth' | 'leather' | 'lacquer';
    roughness: number;
    clearcoat: number;
    sheen: number;
    /** Used when the book has no cover colour of its own. */
    fallbackColor: string;
    /** Darken (<1) or lighten (>1) the colour sampled from the cover art. */
    colorScale: number;
    accent: string;
    artStyle: 'foil' | 'modern';
  };
  book: { coverThickness: number; overhang: number; radius: number; maxBlock: number };
  scene: {
    background: string;
    /** CSS background painted behind a transparent canvas (stylized) or null for an opaque scene. */
    cssBackground: string | null;
    fog: [string, number, number] | null;
    exposure: number;
    key: { color: string; intensity: number; position: [number, number, number] };
    fill: { sky: string; ground: string; intensity: number };
    ambient: number;
    /** Shadow darkness (0..1) and PCF blur radius in shadow-map texels. */
    shadow: { intensity: number; radius: number };
    envIntensity: number;
    rim?: { color: string; intensity: number; position: [number, number, number] };
  };
  camera: { fov: number; polar: number; azimuth: number };
  motion: { turnDuration: number; openDuration: number; rise: boolean };
}
