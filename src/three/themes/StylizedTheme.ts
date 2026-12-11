import type { ThemeVisuals } from './types';

/** A softly lacquered book floating in a gradient studio. */
export const StylizedTheme: ThemeVisuals = {
  id: 'stylized',
  label: 'Stylized',
  paper: { color: '#fffdf9', backTint: '#fbf8ff', roughness: 0.7, grain: 0.015, edge: '#f1ecf7', translucency: 0.22 },
  cover: { kind: 'lacquer', roughness: 0.32, clearcoat: 0.8, sheen: 0, fallbackColor: '#6f5cf0', colorScale: 1.05, accent: '#ff9a8b', artStyle: 'modern' },
  book: { coverThickness: 0.045, overhang: 0.05, radius: 0.03, maxBlock: 0.2 },
  scene: {
    background: '#efe9ff',
    cssBackground: 'radial-gradient(120% 90% at 20% 10%, #fff5ec 0%, #f3e9ff 45%, #dfe8ff 100%)',
    fog: null,
    exposure: 1.05,
    key: { color: '#ffffff', intensity: 2.0, position: [2.5, 5, 3] },
    fill: { sky: '#f4ecff', ground: '#ffe9dc', intensity: 1.0 },
    ambient: 0.3,
    shadow: { intensity: 0.4, radius: 9 },
    envIntensity: 0.9,
    rim: { color: '#9db7ff', intensity: 1.4, position: [-3, 2, -3] },
  },
  camera: { fov: 32, polar: 0.62, azimuth: 0.12 },
  motion: { turnDuration: 0.8, openDuration: 1.25, rise: true },
};
