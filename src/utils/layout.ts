import type { LayoutPreference } from '../types/settings';

/**
 * Single page or two-page spread? Decided from the space actually available, not a
 * device class: a spread is used only when each page would still be at least ~280 CSS
 * px wide (comfortably legible) and the screen isn't portrait.
 */
export function decideLayout(pref: LayoutPreference, vw: number, vh: number, pageAspect: number): 'single' | 'double' {
  if (pref === 'single' || pref === 'double') return pref;
  if (vw < vh * 0.95) return 'single';
  const pageH = Math.min(vh * 0.8, (vw * 0.92) / (2 * pageAspect));
  // Landscape documents (slides) need more width per page before a spread is worthwhile.
  const minWidth = 280 * Math.max(1, pageAspect * 0.85);
  return pageH * pageAspect >= minWidth ? 'double' : 'single';
}
