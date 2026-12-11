import type { ThemeVisuals } from './types';

/** A cloth-bound hardcover on a walnut desk under a warm reading lamp. */
export const RealisticTheme: ThemeVisuals = {
  id: 'realistic',
  label: 'Photorealistic',
  paper: { color: '#f6eedd', backTint: '#fbf6ec', roughness: 0.92, grain: 0.06, edge: '#e8dcc0', translucency: 0.32 },
  cover: { kind: 'cloth', roughness: 0.82, clearcoat: 0, sheen: 0.35, fallbackColor: '#5b2f2a', colorScale: 0.55, accent: '#d8b26a', artStyle: 'foil' },
  book: { coverThickness: 0.03, overhang: 0.035, radius: 0.012, maxBlock: 0.24 },
  scene: {
    background: '#17110d',
    cssBackground: null,
    fog: ['#17110d', 7, 16],
    exposure: 1.0,
    key: { color: '#ffe2bd', intensity: 2.6, position: [-2.6, 4.4, 2.2] },
    fill: { sky: '#fff1dc', ground: '#3a2416', intensity: 0.55 },
    ambient: 0.12,
    shadow: { intensity: 0.62, radius: 7 },
    envIntensity: 0.55,
  },
  camera: { fov: 34, polar: 0.5, azimuth: 0 },
  motion: { turnDuration: 0.95, openDuration: 1.5, rise: false },
};
