import type { ZoomMode } from '../../store/settingsStore';

/** CSS width of "actual size": A4 at 96 dpi is 794 px wide; other books use their natural 600 px width. */
export function actualWidth(frameAspect: number, isA4: boolean): number {
  if (isA4) return frameAspect > 1 ? 1123 : 794;
  return 600;
}

export interface FitInput {
  zoomMode: ZoomMode;
  zoom: number;
  availW: number;
  availH: number;
  frameAspect: number;
  isA4: boolean;
  /** Pages shown side by side. */
  columns: 1 | 2;
  gap: number;
}

/** Width (CSS px) of one page frame for the chosen zoom mode. */
export function frameWidth(f: FitInput): number {
  const perCol = (f.availW - f.gap * (f.columns - 1)) / f.columns;
  switch (f.zoomMode) {
    case 'width':
      return Math.max(120, perCol);
    case 'actual':
      return actualWidth(f.frameAspect, f.isA4);
    case 'custom':
      return actualWidth(f.frameAspect, f.isA4) * f.zoom;
    case 'page':
    default:
      return Math.max(120, Math.min(perCol, f.availH * f.frameAspect));
  }
}

export const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];

export function stepZoom(current: number, dir: 1 | -1): number {
  if (dir > 0) return ZOOM_STEPS.find((z) => z > current + 0.001) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
  return [...ZOOM_STEPS].reverse().find((z) => z < current - 0.001) ?? ZOOM_STEPS[0];
}
