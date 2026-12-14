/**
 * App Constants
 *
 * Colors, fonts, sizing, and configuration
 */

export const COLORS = {
  // Dragon identity · deep dark + gym wall green glass
  background: '#0C0E08',      // deep black base (AmbientBackground draws over it)
  // Translucent surfaces: cards read as panels over the ambient gradient
  // instead of flat gray boxes. Keep alphas low · they stack.
  surface: 'rgba(255,255,255,0.05)',
  surfaceHigh: 'rgba(255,255,255,0.10)',
  surfaceHighest: 'rgba(255,255,255,0.15)',
  surfaceOpaque: '#171A12',   // for sheets/modals that must not show through
  border: 'rgba(255,255,255,0.09)',
  primary: '#5AA242',         // gym wall green · primary actions ONLY
  onPrimary: '#090909',       // text on primary
  text: '#FFFFFF',
  textSecondary: '#E5E2E1',   // on-surface
  textMuted: '#B5B9BC',       // on-surface-variant, captions/labels (neutral gray)
  success: '#5AA242',
  error: '#FF4B4B',
  warning: '#F59E0B',
  info: '#3B82F6',

  // Legacy aliases (keep old references compiling; map to new palette)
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
};

export const FONTS = {
  heading: 'Montserrat_700Bold',
  headingBold: 'Montserrat_800ExtraBold',
  headingMedium: 'Montserrat_600SemiBold',
  // Inter for body: full Cyrillic coverage and the closest Google font to
  // SF Pro · Roboto Condensed read as default-Android.
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
  // Legacy aliases
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  bold: 'Montserrat_700Bold',
  light: 'Inter_400Regular',
  sizes: { xxs: 10, xs: 12, sm: 14, md: 16, lg: 18, xl: 20, xxl: 24, display: 26, stat: 30, xxxl: 32, hero: 40 },
  weights: { light: '300', regular: '400', medium: '500', semibold: '600', bold: '700' },
};

export const FONT_SIZES = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const BORDER_RADIUS = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  card: 20,
  xxl: 24,
  sheet: 28,
  full: 9999,
};

/** Single disabled treatment for every pressable (U30). */
export const DISABLED_OPACITY = 0.5;

// Shadow Presets
export const SHADOWS = {
  card: {
    shadowOpacity: 0,
    elevation: 0,
  },
  button: {
    shadowOpacity: 0,
    elevation: 0,
  },
  small: {
    shadowOpacity: 0,
    elevation: 0,
  },
  floating: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 8,
  },
};

export const SCREEN_PADDING = SPACING.md;

export const FREE_TIER_LIMITS = {
  MAX_EXERCISES: 20,
  MAX_WEIGHT_ENTRIES_PER_DAY: 1,
  WORKOUT_HISTORY_DAYS: 7,
};

export const PRICING = {
  MONTHLY_EUR: 9.99,
  YEARLY_EUR: 89.99,
  YEARLY_DISCOUNT: 0.25, // 25% off
  CURRENCY: 'EUR',
  CURRENCY_SYMBOL: '€',
};

export const APP_CONFIG = {
  APP_NAME: 'Dragon',
  SUPPORT_EMAIL: 'coachdragonn@gmail.com',
  TERMS_URL: '',
  PRIVACY_URL: 'https://www.draganjovanov.com/privacy',
};

export const YOUTUBE_REGEX = /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/;

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Latin AND Cyrillic (Ѐ-ӿ covers Macedonian) — the app's own UI is
// entirely Cyrillic, so a Latin-only pattern rejected exactly the usernames
// real users would naturally type (e.g. "Бети"), despite the error message
// itself just saying "letters", not "Latin letters".
export const USERNAME_REGEX = /^[a-zA-Z0-9_Ѐ-ӿ]{3,20}$/;

export const WORKOUT_REST_DEFAULT = 60; // seconds
export const WORKOUT_TIMER_INTERVAL = 1000; // ms

export const CACHE_DURATION = {
  SHORT: 5 * 60 * 1000, // 5 minutes
  MEDIUM: 30 * 60 * 1000, // 30 minutes
  LONG: 24 * 60 * 60 * 1000, // 24 hours
};

export const API_TIMEOUTS = {
  SHORT: 5000, // 5 seconds
  MEDIUM: 15000, // 15 seconds
  LONG: 30000, // 30 seconds
};

export const NOTIFICATION_TYPES = {
  NEW_MESSAGE: 'new_message',
  NEW_PLAN: 'new_plan',
  WORKOUT_REMINDER: 'workout_reminder',
  PROGRESS_REMINDER: 'progress_reminder',
} as const;

export const PHOTO_TYPES = {
  FRONT: 'front',
  SIDE: 'side',
  BACK: 'back',
} as const;

export const PHOTO_TYPE_LABELS_MK: Record<string, string> = {
  front: 'Спреди',
  side: 'Странично',
  back: 'Отзади',
};

export const MUSCLE_GROUPS_MK = [
  'Сите',
  'Гради',
  'Раце',
  'Рамена',
  'Грб',
  'Нозе',
  'Стомак',
  'Глутеус',
  'Кардио',
];

export const DIFFICULTY_LEVELS_MK = ['Почетник', 'Среден', 'Напреден'];

export const DAYS_OF_WEEK_MK = [
  'Понеделник',
  'Вторник',
  'Среда',
  'Четврток',
  'Петок',
  'Сабота',
  'Недела',
];

export const DAYS_OF_WEEK_SHORT_MK = ['Пон', 'Вто', 'Сре', 'Чет', 'Пет', 'Саб', 'Нед'];

export const HYDRATION_GOAL_ML = 2500;
