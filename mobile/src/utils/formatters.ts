/**
 * Formatting Utilities
 *
 * Date, number, and text formatting functions
 */

import { format, formatDistanceToNow, parseISO, isToday, isYesterday } from 'date-fns';
import { mk } from 'date-fns/locale';

/**
 * Format date as "Jan 15, 2026"
 */
export const formatDate = (date: string | Date): string => {
  const d = typeof date === 'string' ? parseISO(date) : date;
  return format(d, 'MMM d, yyyy');
};

/**
 * Format date in Macedonian
 */
export const formatDateMK = (date: string | Date): string => {
  const d = typeof date === 'string' ? parseISO(date) : date;
  return format(d, 'd MMMM yyyy', { locale: mk });
};

/**
 * Format time as "2:30 PM"
 */
export const formatTime = (date: string | Date): string => {
  const d = typeof date === 'string' ? parseISO(date) : date;
  return format(d, 'h:mm a');
};

/**
 * Format date for chat messages (Today, Yesterday, or date)
 */
export const formatChatDate = (date: string | Date): string => {
  const d = typeof date === 'string' ? parseISO(date) : date;

  if (isToday(d)) return 'Денес';
  if (isYesterday(d)) return 'Вчера';

  return format(d, 'd MMM', { locale: mk });
};

/**
 * Format relative time ("2 hours ago")
 */
export const formatRelativeTime = (date: string | Date): string => {
  const d = typeof date === 'string' ? parseISO(date) : date;
  return formatDistanceToNow(d, { addSuffix: true, locale: mk });
};

/**
 * Format weight in Macedonian · comma decimal + "кг" (U39). The single
 * app-wide weight formatter; do not re-implement per screen.
 */
export const formatKgMK = (kg: number): string => {
  const rounded = Math.round(kg * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
  return `${text} кг`;
};

/** Short Macedonian date, e.g. "15 јан" (U39). */
export const formatDateShortMK = (date: string | Date): string => {
  const d = typeof date === 'string' ? parseISO(date) : date;
  return format(d, 'd MMM', { locale: mk });
};

/**
 * Macedonian number formatting WITHOUT Intl. Hermes' `toLocaleString('mk-MK')`
 * depends on the device's ICU data · on Android builds without the mk locale
 * it silently falls back to en-US shapes. This is deterministic everywhere:
 * "." thousands grouping, "," decimal (e.g. 1.234,5). `maxFractionDigits`
 * mirrors toLocaleString's default (up to 3, trailing zeros trimmed).
 */
export const formatNumberMK = (n: number, maxFractionDigits: number = 3): string => {
  if (!Number.isFinite(n)) return String(n);
  const fixed = Math.abs(n).toFixed(maxFractionDigits);
  const [intPart, fracPart = ''] = fixed.split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const frac = fracPart.replace(/0+$/, '');
  return `${n < 0 ? '-' : ''}${grouped}${frac ? `,${frac}` : ''}`;
};

/** Short Macedonian weekday, e.g. "пон." (date-fns mk · no device ICU). */
export const formatWeekdayShortMK = (date: string | Date): string => {
  const d = typeof date === 'string' ? parseISO(date) : date;
  return format(d, 'EEE', { locale: mk });
};

/** @deprecated Latin output · use formatKgMK. */
export const formatWeight = (kg: number): string => {
  return `${kg.toFixed(1)} kg`;
};

/**
 * Format BMI
 */
export const formatBMI = (bmi: number): string => {
  return bmi.toFixed(1);
};

/**
 * Format measurement (e.g., "92 cm")
 */
export const formatMeasurement = (cm: number): string => {
  return `${cm.toFixed(0)} см`;
};

/**
 * Format price in EUR
 */
export const formatPrice = (amount: number, currency: string = '€'): string => {
  return `${amount.toFixed(2)} ${currency}`;
};

/**
 * Format duration in minutes to "45 мин" or "1ч 15мин"
 */
export const formatDuration = (minutes: number): string => {
  if (minutes < 60) {
    return `${minutes} мин`;
  }

  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;

  if (mins === 0) {
    return `${hours}ч`;
  }

  return `${hours}ч ${mins}мин`;
};

/**
 * Format rest time (e.g., "1:30")
 */
export const formatRestTime = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

/**
 * Format sets/reps (e.g., "3 x 12")
 */
export const formatSetsReps = (sets: number, reps: string): string => {
  return `${sets} x ${reps}`;
};

/**
 * Format workout count (e.g., "5 вежби")
 */
export const formatExerciseCount = (count: number): string => {
  if (count === 1) return '1 вежба';
  if (count === 2) return '2 вежби';
  return `${count} вежби`;
};

/**
 * Format percentage
 */
export const formatPercentage = (value: number): string => {
  return `${Math.round(value)}%`;
};

/**
 * Format change with sign (+2.5 or -1.0)
 */
export const formatChange = (value: number, unit: string = ''): string => {
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(1)}${unit}`;
};

/**
 * Truncate text with ellipsis
 */
export const truncateText = (text: string, maxLength: number): string => {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
};

/**
 * Capitalize first letter
 */
export const capitalize = (text: string): string => {
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/**
 * Format a Date as YYYY-MM-DD using LOCAL date parts (not UTC).
 * Use this instead of `date.toISOString().split('T')[0]` for any
 * "today" computation · toISOString is UTC-based and produces the
 * wrong calendar day for users east of UTC after local midnight
 * (e.g. Macedonia, UTC+2, between 00:00–02:00 local).
 */
export const localDateString = (d: Date = new Date()): string => {
  const year = d.getFullYear();
  const month = (d.getMonth() + 1).toString().padStart(2, '0');
  const day = d.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Format days until expiration
 */
export const formatDaysUntil = (date: string): string => {
  const target = parseISO(date);
  const now = new Date();
  const diffTime = target.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return 'Истечено';
  if (diffDays === 0) return 'Денес';
  if (diffDays === 1) return 'Утре';
  return `${diffDays} дена`;
};
