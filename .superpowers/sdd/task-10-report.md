# Task 10 Report: Exercise Details Screen

## Status: Complete

## Files changed
- `mobile/src/screens/exercises/ExerciseDetailScreen.tsx` — full rewrite: hero video/image
  area (react-native-youtube-iframe when `youtube_url` matches `YOUTUBE_REGEX`, else
  `thumbnail_url` image with a play-icon overlay), overlay back-chevron button, floating
  favorite pill ("Додади во омилени" / "Отстрани од омилени"), name (Montserrat 24,
  gold), difficulty + muscle-group badge row (surfaceHigh pills, uppercase bold labels),
  and "Инструкции за изведба" section with numbered gold-circle steps
  (ArchivoNarrow 16/24).
- `mobile/src/utils/storage.ts` — added `STORAGE_KEYS.FAVORITE_EXERCISES` (`favorites:exercises`)
  and `getFavoriteExerciseIds` / `toggleFavoriteExercise` helpers (local-only, no backend table).

## Data model note
The `exercises` table has no `instructions` column — only `description_mk TEXT | null`.
Steps are derived from it via `splitIntoSteps`: split on newlines if present (stripping any
pre-existing "1." prefixes), else split on sentence boundaries, else render the whole string
as one step; empty/null renders a "Нема достапен опис за оваа вежба." fallback.

## tsc
`npx tsc --noEmit`: 22 errors, identical (line-for-line diff) to
`.superpowers/sdd/tsc-baseline.txt`. Zero new errors; no errors in the touched files.

## Concerns
- `react-native-youtube-iframe` (2.3.0) and `react-native-webview` (13.8.6) are both
  present in package.json, so the YouTube branch is live code, not a fallback stub —
  untested at runtime (expo not run per constraints).
- The "Изведба" section heading in the brief was rendered as the code.html's literal
  copy, "Инструкции за изведба", per the exact-copy instruction.
- Favorite state is optimistic (flips immediately, reconciled after AsyncStorage write);
  no cross-screen favorite indicator exists yet (e.g. on `ExerciseCard`) since that was
  out of scope for this task.
- FAB "Додади во денешен план" intentionally omitted per brief.
