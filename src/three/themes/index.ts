import type { ThemeId } from '../../types/settings';
import { RealisticTheme } from './RealisticTheme';
import { StylizedTheme } from './StylizedTheme';
import type { ThemeVisuals } from './types';

export const THEMES: Record<ThemeId, ThemeVisuals> = { realistic: RealisticTheme, stylized: StylizedTheme };
export type { ThemeVisuals };
