/**
 * errorReporting.ts
 *
 * H4 (21 Aug 2026): componentDidCatch only console.error'd, and unhandled
 * promise rejections only console.warn'd — a crash loop, a broken query
 * after a schema change, or a bad OTA push would be completely invisible
 * in production, with store reviews as the only signal.
 *
 * DSN comes from app.json's extra.sentryDsn (the same pattern this project
 * already uses for eas.projectId — there's no working .env pipeline here,
 * see L3), and is intentionally empty by default: initSentry() is a no-op
 * until a real DSN is filled in, so this ships inert rather than half-broken.
 * To activate: create a project at sentry.io, put its DSN in app.json's
 * extra.sentryDsn, rebuild.
 *
 * Deliberately does NOT wire up the @sentry/react-native Expo config
 * plugin (source map upload, native auto-instrumentation) — that needs an
 * org slug + auth token from the developer's own Sentry account, a step
 * only they can do. This covers the JS-level SDK: init + error capture
 * from the two places that were previously silent.
 */

import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

const DSN = (Constants.expoConfig?.extra as { sentryDsn?: string } | undefined)?.sentryDsn ?? '';

let initialized = false;

export function initSentry(): void {
  if (!DSN || initialized) return;
  initialized = true;
  Sentry.init({
    dsn: DSN,
    // M1/M2 already strip PII from logs/storage · mirror that intent here
    // by not sending default PII (IP address, etc) automatically.
    sendDefaultPii: false,
    tracesSampleRate: __DEV__ ? 1.0 : 0.2,
    enabled: !__DEV__,
  });
}

export function captureException(error: unknown, context?: Record<string, unknown>): void {
  if (!DSN) return;
  Sentry.captureException(error, context ? { extra: context } : undefined);
}
