/**
 * Design tokens · Dragon coach dashboard (light, data-dense admin UI)
 *
 * These values are the single source of truth. They are mirrored as CSS
 * custom properties in `src/index.css` (same names, `--` prefixed) so both
 * TS-styled and CSS-styled components stay in sync. When you add a token
 * here, add the matching CSS variable there.
 */

export const colors = {
  // Brand · Dragon gym wall green
  primary: '#2F7D1F',
  primaryHover: '#286B1A',
  primaryActive: '#1F5414',
  primaryLight: '#5AA242',
  primarySoft: '#E4F2DF', // tinted backgrounds (active nav, badges)
  primarySofter: '#F3F9F1',

  // Green-biased neutrals
  bg: '#F4F6F2', // app background
  surface: '#FFFFFF', // cards, panels
  surfaceAlt: '#F9FAF7', // subtle zebra / headers
  border: '#E2E7DD',
  borderStrong: '#C9D1C2',

  text: '#151A12', // primary text
  textMuted: '#4B5546', // secondary
  textSubtle: '#929C8B', // tertiary / placeholders
  textInverse: '#FFFFFF',

  // Semantic
  success: '#059669',
  successSoft: '#D1FAE5',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  info: '#2F7D1F',
  infoSoft: '#E4F2DF',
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
