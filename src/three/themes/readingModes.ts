export type ReadingModeId = 'day' | 'sepia' | 'night' | 'warm';

export interface ReadingModeDef {
  id: ReadingModeId;
  label: string;
  /** 0 = the page as printed; 1 = fully remapped to ink/paper below. */
  remap: number;
  ink: string;
  paper: string;
  /** Backlight-like self illumination so dark pages stay legible in dim scenes. */
  glow: number;
  /** Multiplier for scene lighting/exposure (dark modes dim the surroundings). */
  sceneLight: number;
  /** Swatch for the picker. */
  swatch: [string, string];
}

export const READING_MODES: Record<ReadingModeId, ReadingModeDef> = {
  day: { id: 'day', label: 'Day', remap: 0, ink: '#1c1916', paper: '#ffffff', glow: 0, sceneLight: 1, swatch: ['#fbf7ef', '#1c1916'] },
  sepia: { id: 'sepia', label: 'Sepia', remap: 1, ink: '#3b2a1a', paper: '#f1e2c4', glow: 0.04, sceneLight: 0.92, swatch: ['#f1e2c4', '#3b2a1a'] },
  night: { id: 'night', label: 'Night', remap: 1, ink: '#d9d4cb', paper: '#1d1c1a', glow: 0.6, sceneLight: 0.42, swatch: ['#1d1c1a', '#d9d4cb'] },
  warm: { id: 'warm', label: 'Warm Night', remap: 1, ink: '#f3cf9c', paper: '#24180e', glow: 0.55, sceneLight: 0.38, swatch: ['#24180e', '#f3cf9c'] },
};
