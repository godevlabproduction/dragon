/**
 * Theme palettes · dark (the original Dragon look) and a light counterpart
 * with identical keys, so any component can theme by swapping the object.
 * `COLORS` in utils/constants.ts stays = darkColors for back-compat while
 * screens migrate to useTheme().colors.
 */

export const darkColors = {
  background: '#0C0E08',
  surface: 'rgba(255,255,255,0.05)',
  surfaceHigh: 'rgba(255,255,255,0.10)',
  surfaceHighest: 'rgba(255,255,255,0.15)',
  surfaceOpaque: '#171A12',
  border: 'rgba(255,255,255,0.09)',
  primary: '#5AA242',
  onPrimary: '#090909',
  text: '#FFFFFF',
  textSecondary: '#E5E2E1',
  textMuted: '#B5B9BC',
  success: '#5AA242',
  error: '#FF4B4B',
  warning: '#F59E0B',
  info: '#3B82F6',
  primaryDark: '#3E7A2C',
  primaryLight: '#8CCB75',
  secondary: '#5AA242',
  secondaryLight: '#8CCB75',
  accent: '#5AA242',
  black: '#090909',
  darkGray: '#2A2A2A',
  gray: '#8A8782',
  lightGray: '#B5B2AD',
  white: '#FFFFFF',
  card: 'rgba(255,255,255,0.05)',
  textLight: '#E5E2E1',
  premium: '#5AA242',
  premiumDark: '#3E7A2C',
  free: '#8A8782',
  locked: '#2A2A2A',
  // Semantic tints · translucent accent surfaces that adapt per theme.
  // Use these instead of hardcoded rgba(90,162,66,…) literals.
  primaryTint: 'rgba(90, 162, 66, 0.16)',
  primaryTintStrong: 'rgba(90, 162, 66, 0.24)',
  primaryTintBorder: 'rgba(90, 162, 66, 0.40)',
  primaryBright: '#8CCB75',
  successTint: 'rgba(90, 162, 66, 0.16)',
  warningTint: 'rgba(245, 158, 11, 0.16)',
  errorTint: 'rgba(255, 75, 75, 0.14)',
  scrim: 'rgba(0, 0, 0, 0.60)',
};

export type AppColors = typeof darkColors;

export const lightColors: AppColors = {
  background: '#EFF1EA',
  // Translucent DARK-on-light surfaces · mirror the dark theme's translucency
  // so glass/panels read as subtle tints over the light ambient ground.
  // Deepened for card definition on the light ground.
  surface: 'rgba(24,30,12,0.07)',
  surfaceHigh: 'rgba(24,30,12,0.11)',
  surfaceHighest: 'rgba(24,30,12,0.15)',
  surfaceOpaque: '#FFFFFF',
  border: 'rgba(24,30,12,0.15)',
  primary: '#2F6B1F',       // deeper green so actions/text pass contrast on light
  onPrimary: '#FFFFFF',
  text: '#151A0B',
  textSecondary: '#3A4230',
  textMuted: '#5D6553',
  success: '#2F6B1F',
  error: '#DC2626',
  warning: '#D97706',
  info: '#2563EB',
  primaryDark: '#275A19',
  primaryLight: '#275A19',  // chip/accent text on light: a readable deep green
  secondary: '#2F6B1F',
  secondaryLight: '#275A19',
  accent: '#2F6B1F',
  black: '#090909',
  darkGray: '#2A2A2A',
  gray: '#8A8782',
  lightGray: '#B5B2AD',
  white: '#FFFFFF',
  card: 'rgba(24,30,12,0.07)',
  textLight: '#3A4230',
  premium: '#2F6B1F',
  premiumDark: '#275A19',
  free: '#8A8782',
  locked: '#CBD5E1',
  primaryTint: 'rgba(47, 107, 31, 0.12)',
  primaryTintStrong: 'rgba(47, 107, 31, 0.18)',
  primaryTintBorder: 'rgba(47, 107, 31, 0.35)',
  primaryBright: '#275A19',
  successTint: 'rgba(47, 107, 31, 0.14)',
  warningTint: 'rgba(217, 119, 6, 0.14)',
  errorTint: 'rgba(220, 38, 38, 0.12)',
  scrim: 'rgba(24, 30, 12, 0.45)',
};
