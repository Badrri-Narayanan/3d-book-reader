export type ViewpointId = 'reading' | 'classic' | 'top' | 'desk' | 'hand' | 'closeup' | 'side' | 'scene';

export interface ViewpointDef {
  id: ViewpointId;
  label: string;
  hint: string;
  /** Camera angle from vertical (0 = straight down) and around the book; null = theme default. */
  polar: number | null;
  azimuth: number | null;
  /** Distance relative to the fitted framing distance. */
  zoom: number;
  /** Optional field of view override (a longer lens flattens perspective). */
  fov?: number;
  /** Frame only the current page. */
  pageFocus?: boolean;
  /** How the book itself is posed. */
  pose: 'flat' | 'hand';
  limits: { minPolar: number; maxPolar: number; minAzimuth: number; maxAzimuth: number };
}

const READING_LIMITS = { minPolar: 0, maxPolar: 1.28, minAzimuth: -1.1, maxAzimuth: 1.1 };
const FREE_LIMITS = { minPolar: 0, maxPolar: 1.48, minAzimuth: -Math.PI, maxAzimuth: Math.PI };

export const VIEWPOINTS: Record<ViewpointId, ViewpointDef> = {
  reading: { id: 'reading', label: 'Reading', hint: 'The theme’s comfortable default angle', polar: null, azimuth: null, zoom: 1, pose: 'flat', limits: READING_LIMITS },
  classic: { id: 'classic', label: 'Classic', hint: 'Front-on, almost no perspective', polar: 0.14, azimuth: 0, zoom: 1, fov: 20, pose: 'flat', limits: READING_LIMITS },
  top: { id: 'top', label: 'Top', hint: 'Looking straight down at the spread', polar: 0.001, azimuth: 0, zoom: 1, pose: 'flat', limits: READING_LIMITS },
  desk: { id: 'desk', label: 'Desk', hint: 'Resting on the desk, seen from your chair — shows the surroundings', polar: 1.0, azimuth: 0.38, zoom: 1.85, pose: 'flat', limits: FREE_LIMITS },
  hand: { id: 'hand', label: 'In hand', hint: 'Held up in your hands', polar: 0.55, azimuth: 0, zoom: 0.96, pose: 'hand', limits: READING_LIMITS },
  closeup: { id: 'closeup', label: 'Close-up', hint: 'The current page and its paper', polar: 0.3, azimuth: 0, zoom: 0.62, pageFocus: true, pose: 'flat', limits: READING_LIMITS },
  scene: { id: 'scene', label: 'Scene', hint: 'Step back and take in the environment', polar: 1.3, azimuth: 0.22, zoom: 2.7, pose: 'flat', limits: FREE_LIMITS },
  side: { id: 'side', label: 'Side', hint: 'Thickness, spine and page stack', polar: 1.24, azimuth: 1.05, zoom: 0.9, pose: 'flat', limits: FREE_LIMITS },
};

export const VIEWPOINT_ORDER: ViewpointId[] = ['reading', 'classic', 'top', 'desk', 'hand', 'closeup', 'side', 'scene'];
