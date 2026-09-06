/**
 * errors.ts · map raw Supabase / PostgREST / Auth errors to copy that is
 * safe to render. Mirrors web/src/lib/errors.ts. The raw message (RLS
 * policy names, table/column names, constraint names) is logged to the
 * console only, never shown in the UI.
 *
 * M4 (21 Aug 2026): err.message from supabase-js is the raw PostgREST
 * payload — surfacing it directly (as ~40 screens/hooks did, e.g.
 * `new row violates row-level security policy for table "workout_exercises"`)
 * hands a free schema map to anyone probing the app.
 */

const GENERIC = 'Се случи грешка. Обиди се повторно.';

const BY_CODE: Record<string, string> = {
  '42501': 'Немаш дозвола за оваа акција.',
  '23505': 'Веќе постои запис со истите податоци.',
  '23503': 'Записот е поврзан со други податоци и не може да се промени.',
  '23514': 'Внесените податоци не се валидни.',
  '23502': 'Недостасува задолжително поле.',
  '22P02': 'Внесените податоци не се во очекуван формат.',
  PGRST116: 'Записот не е пронајден.',
  PGRST301: 'Сесијата истече. Најави се повторно.',
};

interface ErrorLike {
  code?: unknown;
  status?: unknown;
  message?: unknown;
  name?: unknown;
}

export function toUserMessage(err: unknown, fallback: string = GENERIC): string {
  if (!err) return fallback;
  const e = (typeof err === 'object' ? err : { message: String(err) }) as ErrorLike;
  const code = typeof e.code === 'string' ? e.code : '';
  const status = typeof e.status === 'number' ? e.status : 0;
  const raw = typeof e.message === 'string' ? e.message : '';
  const lower = raw.toLowerCase();

  if (__DEV__) console.debug('[toUserMessage]', code || status || '', raw);

  if (code && BY_CODE[code]) return BY_CODE[code];

  // Auth / OTP
  if (code === 'otp_expired' || lower.includes('token has expired') || lower.includes('otp_expired')) {
    return 'Кодот истече. Побарај нов код.';
  }
  if (code === 'otp_disabled' || lower.includes('signups not allowed') || lower.includes('otp_disabled')) {
    return 'Оваа е-пошта не е регистрирана.';
  }
  if (lower.includes('invalid') && (lower.includes('otp') || lower.includes('token'))) {
    return 'Неточен или истечен код.';
  }
  if (code === 'over_email_send_rate_limit' || lower.includes('rate limit')) {
    return 'Премногу обиди. Почекај малку и обиди се повторно.';
  }
  if (status === 401 || lower.includes('jwt') || lower.includes('not authenticated')) {
    return 'Сесијата истече. Најави се повторно.';
  }
  if (status === 403 || lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'Немаш дозвола за оваа акција.';
  }

  // Network
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    e.name === 'TypeError'
  ) {
    return 'Нема интернет врска. Провери ја мрежата и обиди се повторно.';
  }
  if (status >= 500 || lower.includes('timeout') || lower.includes('timed out')) {
    return 'Серверот моментално не е достапен. Обиди се подоцна.';
  }

  return fallback;
}
