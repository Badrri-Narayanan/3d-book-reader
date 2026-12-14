import type { MixLayer } from '../../services/audio/AmbientEngine';

export type TimeOfDay = 'day' | 'sunset' | 'evening' | 'night';
export type EnvCategory = 'Classic' | 'Nature & Outdoors' | 'Indoor & Cozy' | 'Fantasy & Creative';
export type GroundKind = 'wood' | 'sand' | 'grass' | 'moss' | 'stone' | 'marble' | 'metal' | 'zen' | 'carpet' | 'snow' | 'tile';
export type SurfaceKind = 'none' | 'oak' | 'walnut' | 'white' | 'blanket' | 'slab' | 'metal';
export type ParticleKind = 'rain' | 'snow' | 'fireflies' | 'dust' | 'magic' | 'leaves' | 'embers' | 'petals';
export type PropKind =
  | 'room' | 'shelves-traditional' | 'shelves-modern' | 'shelves-magic' | 'window-rain' | 'window-snow' | 'window-night' | 'window-day'
  | 'fireplace' | 'candles' | 'lamp' | 'forest' | 'mountains' | 'ocean' | 'lake' | 'cafe' | 'gothic' | 'station' | 'zen' | 'mug' | 'plants' | 'clock' | 'cabin'
  | 'office' | 'palms' | 'lagoon' | 'bunker';

export interface Palette {
  skyTop: string;
  skyHorizon: string;
  skyBottom: string;
  /** Sun/moon direction (world), colour and size of its disc/glow; null hides it. */
  sun: { dir: [number, number, number]; color: string; size: number } | null;
  stars: number;
  clouds: number;
  key: { color: string; intensity: number; dir: [number, number, number] };
  fill: { sky: string; ground: string; intensity: number };
  ambient: number;
  fog: [string, number, number] | null;
  exposure: number;
  /** Warm local light (fire, candles, lamp) intensity. */
  practical: number;
}

export interface EnvironmentDef {
  id: string;
  name: string;
  category: EnvCategory;
  blurb: string;
  times: TimeOfDay[];
  defaultTime: TimeOfDay;
  palette: (t: TimeOfDay) => Palette;
  ground: GroundKind;
  groundColor?: string;
  surface: SurfaceKind;
  /** Wall colour for scenes built on the plain 'room' walls. */
  wall?: string;
  props: PropKind[];
  particles: (t: TimeOfDay) => ParticleKind[];
  /** Default soundscape; users can remix it. */
  sounds: MixLayer[];
  /** Has moving parts (water, flames, particles) that need continuous frames. */
  animated: boolean;
  /** Gallery card art (CSS gradient). */
  preview: string;
  /** Legacy scenes keep their original rendering path. */
  legacy?: 'desk' | 'studio' | 'clean';
}
