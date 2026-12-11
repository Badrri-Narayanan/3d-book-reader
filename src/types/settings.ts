export type ThemeId = 'realistic' | 'stylized';
export type QualityLevel = 'high' | 'balanced' | 'performance';
export type QualityPreference = QualityLevel | 'auto';
export type LayoutPreference = 'auto' | 'single' | 'double';
export type EnvironmentId = 'desk' | 'clean';

export interface Typography {
  fontFamily: 'serif' | 'sans' | 'dyslexic';
  /** Base font size in CSS px at the reference page width (see EpubTypesetter). */
  fontSize: number;
  lineHeight: number;
  margin: number;
  justify: boolean;
}

export const DEFAULT_TYPOGRAPHY: Typography = {
  fontFamily: 'serif',
  fontSize: 22,
  lineHeight: 1.5,
  margin: 1,
  justify: true,
};
