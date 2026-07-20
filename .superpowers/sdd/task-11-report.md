# Task 11: Workout Plan screen restyle — Report

## Status: Done

## Files changed
- `mobile/src/screens/program/ProgramScreen.tsx` — full restyle (rewrite)

## What changed
- Header "План" (Montserrat, `FONTS.heading`).
- Horizontal day selector: 7 pills built from `DAYS_OF_WEEK_SHORT_MK`, mapped to
  `weeklyPlan.workout_days` by `day_number` (1–7, Monday-start matching
  `useWeeklyPlan`'s `startOfWeek(..., { weekStartsOn: 1 })`). Selected pill =
  gold background (`COLORS.primary`) + black text (`COLORS.onPrimary`); each
  pill with plan data shows a small dot — gold for workout days, muted/dim for
  rest days. Tapping a pill updates `selectedDayNumber` local state (new
  interaction, no navigation). Defaults to today's day-of-week, and re-syncs to
  the first available plan day if the current selection has no data once the
  plan loads.
- Selected-day content:
  - No plan data for that day → fallback "Нема закажан тренинг" card.
  - Rest day (`is_rest_day`) → "Ден за одмор" card with muted copy.
  - Workout day → 24px-radius summary card (workout name in Montserrat bold,
    meta row with Clock/Dumbbell icons for duration + exercise count).
- Trainer note card: gated on `weeklyPlan.coach_notes` (real column on
  `weekly_plans`, confirmed in `supabase/migrations/001_initial_schema.sql`
  line 161/171 — "Trainer notes for this week"). Renders only when non-empty;
  no field was invented. Uses `Avatar` (initials "ДЈ", no image asset exists
  for Dragan in the codebase) + Brain icon + label, note text in
  `FONTS.body` (Archivo Narrow).
- Exercise list: each row = thumbnail (`exercise.thumbnail_url` with a
  Dumbbell-icon placeholder fallback, same pattern as `ExerciseCard`), name
  (`name_mk`), "`sets` × `reps`" in gold `bodyBold`, chevron; 1px divider
  between rows, no divider after the last row.
- CTA: gold pill "Започни тренинг" via existing `Button` (`variant="primary"`,
  `fullWidth`, radius overridden to 9999), navigates to the existing
  `WorkoutExecution` route with the same `{ workoutId }` param shape already
  used elsewhere (`RootStackParamList`), only enabled/wired when a workout
  exists for the selected day.
- All existing `useWeeklyPlan` data logic preserved untouched; old
  `ChipTabs`/`SearchBar`/`ActivityCard`/3-day-tab layout removed since the
  brief replaces it with the day-selector interaction.
- Tokens only: `COLORS`/`FONTS` from `utils/constants`, 1px borders, radius
  12/24/9999, no shadows, `lucide-react-native` icons (`Clock`, `Dumbbell`,
  `Brain`, `ChevronRight`), Macedonian Cyrillic copy from `code.html`.

## tsc summary
`npx tsc --noEmit`: 22 errors total — identical to baseline
(`.superpowers/sdd/tsc-baseline.txt`, 22 lines). Zero errors in
`ProgramScreen.tsx`. No baseline errors live in files touched by this task.

## Concerns
- No real hero/banner image field exists on `Workout`/`WorkoutExercise` in the
  schema, so the design's photo banner was intentionally omitted rather than
  inventing a field — summary card is text/meta only.
- No trainer avatar image asset exists anywhere in the codebase, so the
  trainer-note avatar uses initials-only fallback ("ДЈ") instead of a photo.
