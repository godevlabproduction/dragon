/**
 * Design tokens — Dragon coach dashboard (light, data-dense admin UI)
 *
 * These values are the single source of truth. They are mirrored as CSS
 * custom properties in `src/index.css` (same names, `--` prefixed) so both
 * TS-styled and CSS-styled components stay in sync. When you add a token
 * here, add the matching CSS variable there.
 */

export const colors = {
  // Brand — Dragon sky-blue
  primary: '#0284C7',
  primaryHover: '#0369A1',
  primaryActive: '#075985',
  primaryLight: '#38BDF8',
  primarySoft: '#E0F2FE', // tinted backgrounds (active nav, badges)
  primarySofter: '#F0F9FF',

  // Cool-biased neutrals
  bg: '#F4F6FA', // app background
  surface: '#FFFFFF', // cards, panels
  surfaceAlt: '#F8FAFC', // subtle zebra / headers
  border: '#E3E8EF',
  borderStrong: '#CBD5E1',

  text: '#0F172A', // primary text (slate-900)
  textMuted: '#475569', // secondary (slate-600)
  textSubtle: '#94A3B8', // tertiary / placeholders (slate-400)
  textInverse: '#FFFFFF',

  // Semantic
  success: '#059669',
  successSoft: '#D1FAE5',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  info: '#0284C7',
  infoSoft: '#E0F2FE',
} as const;

export const spacing = {
  xs: '4px',
  sm: '8px',
  md: '12px',
  lg: '16px',
  xl: '24px',
  '2xl': '32px',
  '3xl': '48px',
} as const;

export const radius = {
  sm: '6px',
  md: '10px',
  lg: '14px',
  full: '999px',
} as const;

export const shadow = {
  sm: '0 1px 2px rgba(15, 23, 42, 0.06)',
  md: '0 2px 8px rgba(15, 23, 42, 0.08)',
  lg: '0 8px 24px rgba(15, 23, 42, 0.10)',
} as const;

export const font = {
  heading: "'Montserrat', system-ui, sans-serif",
  body: "'Inter', system-ui, sans-serif",
  sizeXs: '12px',
  sizeSm: '13px',
  sizeMd: '14px',
  sizeLg: '16px',
  sizeXl: '20px',
  size2xl: '26px',
  weightRegular: 400,
  weightMedium: 500,
  weightSemibold: 600,
  weightBold: 700,
} as const;

export const layout = {
  sidebarWidth: '248px',
  topbarHeight: '64px',
  contentMaxWidth: '1360px',
} as const;

export const tokens = { colors, spacing, radius, shadow, font, layout } as const;
export type Tokens = typeof tokens;
export default tokens;
