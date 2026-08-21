/**
 * Theme palettes · dark (the original Dragon look) and a light counterpart
 * with identical keys, so any component can theme by swapping the object.
 * `COLORS` in utils/constants.ts stays = darkColors for back-compat while
 * screens migrate to useTheme().colors.
 */

export const darkColors = {
  background: '#131313',
  surface: 'rgba(255,255,255,0.05)',
  surfaceHigh: 'rgba(255,255,255,0.10)',
  surfaceHighest: 'rgba(255,255,255,0.15)',
  surfaceOpaque: '#1C1B1B',
  border: 'rgba(255,255,255,0.09)',
  primary: '#38BDF8',
  onPrimary: '#090909',
  text: '#FFFFFF',
  textSecondary: '#E5E2E1',
  textMuted: '#A3AEBD',
  success: '#27C96D',
  error: '#FF4B4B',
  warning: '#F59E0B',
  info: '#3B82F6',
  primaryDark: '#0EA5E9',
  primaryLight: '#7DD3FC',
  secondary: '#38BDF8',
  secondaryLight: '#7DD3FC',
  accent: '#38BDF8',
  black: '#090909',
  darkGray: '#2A2A2A',
  gray: '#8A8782',
  lightGray: '#B5B2AD',
  white: '#FFFFFF',
  card: 'rgba(255,255,255,0.05)',
  textLight: '#E5E2E1',
  premium: '#38BDF8',
  premiumDark: '#0EA5E9',
  free: '#8A8782',
  locked: '#2A2A2A',
  // Semantic tints · translucent accent surfaces that adapt per theme.
  // Use these instead of hardcoded rgba(56,189,248,…) literals.
  primaryTint: 'rgba(56, 189, 248, 0.16)',
  primaryTintStrong: 'rgba(56, 189, 248, 0.24)',
  primaryTintBorder: 'rgba(56, 189, 248, 0.40)',
  primaryBright: '#7DD3FC',
  successTint: 'rgba(39, 201, 109, 0.16)',
  warningTint: 'rgba(245, 158, 11, 0.16)',
  errorTint: 'rgba(255, 75, 75, 0.14)',
  scrim: 'rgba(0, 0, 0, 0.60)',
};

export type AppColors = typeof darkColors;

export const lightColors: AppColors = {
  background: '#EAEEF4',
  // Translucent DARK-on-light surfaces · mirror the dark theme's translucency
  // so glass/panels read as subtle tints over the light ambient ground.
  // Deepened for card definition on the light ground.
  surface: 'rgba(15,25,45,0.07)',
  surfaceHigh: 'rgba(15,25,45,0.11)',
  surfaceHighest: 'rgba(15,25,45,0.15)',
  surfaceOpaque: '#FFFFFF',
  border: 'rgba(15,25,45,0.15)',
  primary: '#0284C7',       // deeper sky so actions/text pass contrast on light
  onPrimary: '#FFFFFF',
  text: '#0F1A2E',
  textSecondary: '#33415C',
  textMuted: '#5B6b82',
  success: '#16A34A',
  error: '#DC2626',
  warning: '#D97706',
  info: '#2563EB',
  primaryDark: '#0369A1',
  primaryLight: '#0369A1',  // chip/accent text on light: a readable deep sky
  secondary: '#0284C7',
  secondaryLight: '#0369A1',
  accent: '#0284C7',
  black: '#090909',
  darkGray: '#2A2A2A',
  gray: '#8A8782',
  lightGray: '#B5B2AD',
  white: '#FFFFFF',
  card: 'rgba(15,25,45,0.07)',
  textLight: '#33415C',
  premium: '#0284C7',
  premiumDark: '#0369A1',
  free: '#8A8782',
  locked: '#CBD5E1',
  primaryTint: 'rgba(2, 132, 199, 0.12)',
  primaryTintStrong: 'rgba(2, 132, 199, 0.18)',
  primaryTintBorder: 'rgba(2, 132, 199, 0.35)',
  primaryBright: '#0369A1',
  successTint: 'rgba(22, 163, 74, 0.14)',
  warningTint: 'rgba(217, 119, 6, 0.14)',
  errorTint: 'rgba(220, 38, 38, 0.12)',
  scrim: 'rgba(15, 25, 45, 0.45)',
};
