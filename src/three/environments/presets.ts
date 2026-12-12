import type { MixLayer } from '../../services/audio/AmbientEngine';
import type { ReadingModeId } from '../themes/readingModes';
import type { TimeOfDay } from './types';

export interface FocusPreset {
  id: string;
  label: string;
  description: string;
  env: string;
  time: TimeOfDay;
  mix: MixLayer[];
  readingMode: ReadingModeId;
  brightness: number;
  animations: boolean;
  minimal?: boolean;
}

/** One-tap reading moods: environment, sound, light and reading mode together. */
export const PRESETS: FocusPreset[] = [
  { id: 'deep-focus', label: 'Deep Focus', description: 'Minimal visuals, soft brown noise, nothing moving.', env: 'clean', time: 'day', mix: [{ id: 'room', volume: 0.8 }, { id: 'rain', volume: 0.25 }], readingMode: 'day', brightness: 1, animations: false, minimal: true },
  { id: 'relaxation', label: 'Relaxation', description: 'Lakeside at sunset with water and birds.', env: 'lakeside', time: 'sunset', mix: [{ id: 'lake', volume: 0.7 }, { id: 'birds', volume: 0.35 }, { id: 'breeze', volume: 0.35 }], readingMode: 'day', brightness: 1, animations: true },
  { id: 'cozy', label: 'Cozy Reading', description: 'Fireplace, warm light and a little music.', env: 'fireplace', time: 'evening', mix: [{ id: 'fire', volume: 0.8 }, { id: 'rain', volume: 0.25 }, { id: 'music-box', volume: 0.3 }], readingMode: 'sepia', brightness: 1, animations: true },
  { id: 'study', label: 'Study Mode', description: 'Library hush, a ticking clock, neutral light.', env: 'library', time: 'day', mix: [{ id: 'library', volume: 0.7 }, { id: 'clock', volume: 0.35 }, { id: 'pages', volume: 0.3 }], readingMode: 'day', brightness: 1.05, animations: false },
  { id: 'sleep', label: 'Sleep Reading', description: 'A dark room, gentle rain, low volume.', env: 'rainy-window', time: 'night', mix: [{ id: 'rain-window', volume: 0.45 }, { id: 'thunder', volume: 0.15 }], readingMode: 'warm', brightness: 0.7, animations: true },
];
