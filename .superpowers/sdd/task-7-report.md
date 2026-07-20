# Task 7 Report: Home Dashboard + Hydration Widget

## Implemented

Rebuilt `mobile/src/screens/home/HomeScreen.tsx` from scratch (visual rebuild, business logic
preserved/extended) per `_1/screen.png` + `_1/code.html`:

1. **Header** — avatar with 2px gold ring (`profile.avatar_url` or initials fallback), "Добредојде
   назад," (muted label) + "Здраво, {име}!" (Montserrat bold), gold PREMIUM pill (shown only when
   `isPremium`), `MessageCircle` icon → `navigation.navigate('Chat')`, `Bell` icon (static, no
   handler existed before — matches design, no notification feature to wire up yet).
2. **Hero workout card** — `ImageBackground` (stock gym photo placeholder, same pattern as
   `ProgressScreen.tsx`'s Unsplash `ImageBackground` usage since no workout image field exists in
   the `Workout` type) with 40% black overlay, gold uppercase "ДЕНЕШЕН ТРЕНИНГ" label, workout title
   (28px Montserrat bold), meta row (`Clock` + minutes, `Dumbbell` + exercise count from
   `workout_exercises.length`), gold circular `Play` button. Tapping the card (or "Започни тренинг")
   navigates to `WorkoutExecution` with `{ workoutId }`. Rest day / no plan → card shows "Ден за
   одмор" copy, no play button, tap disabled.
3. **Stat grid** — Калории денес (`Flame`, `useNutrition().totalCalories`) and Хидратација
   (`Droplet`, `totalMl / 1000` → e.g. "1,5л"). Tapping the hydration card toggles an inline row
   with "+250мл" gold button (`addWater(250)`) and "Врати" outlined ghost button (`undoLast()`).
   Readiness circle intentionally omitted per plan.
4. Gold pill "Започни тренинг" (same handler as hero card tap).
5. Outline "Дневник на исхрана" → `navigation.navigate('Nutrition')`.
6. **Неделен напредок card** — heading + "ВИДИ СЀ" gold link → `navigation.navigate('Progress')`,
   7 mini bars (П В С Ч П С Н) filled gold for days in the current week (Mon–Sun) with a
   `workout_logs` row where `completed_at IS NOT NULL`, `COLORS.surfaceHigh` otherwise.
7. `useFocusEffect` (from `@react-navigation/native`) refetches nutrition, hydration, and the
   weekly-bar completion data whenever the screen regains focus (e.g. returning from Nutrition).

## Deviation from brief (flagged, with reasoning)

- **`useWorkoutStats` not used for the weekly bars.** The brief's Interfaces section lists it as a
  consumed hook, but reading its implementation (`src/hooks/useWorkoutStats.ts`) shows it only
  returns an aggregate `WorkoutStats` object (`sessions`, `totalMinutes`, `calories`, etc.) with no
  per-log/per-day data and no date filtering — it cannot answer "which of the 7 weekdays has a
  completed workout." Rather than modify the hook (constraint: keep hooks unchanged) or fake the
  per-day mapping from an aggregate number, I added a small direct `supabase.from('workout_logs')`
  query scoped to the current Mon–Sun week, mirroring the query style already inside
  `useWorkoutStats` itself and `WorkoutExecutionScreen.tsx` (which also queries `supabase` directly
  from a screen). This was also required to avoid a `noUnusedLocals` tsc error had I imported the
  hook without using its return value.
- **No `Settings` icon** — replaced with `MessageCircle` (chat entry point) per brief instruction 1,
  since the design only shows bell + premium pill and the brief explicitly asks for chat icon
  addition next to the bell.
- Bell icon has no `onPress` — no notifications feature/route exists yet in this task's scope; kept
  as a static icon matching the design, same as the original screen's bell had no handler either.

## Bug caught and fixed during self-review

`refetchNutrition`/`refetchHydration` (returned by `useNutrition`/`useHydration`) are plain
functions re-created on every render of those hooks (not wrapped in `useCallback` internally).
Putting them directly into the `useFocusEffect`'s inner `useCallback` dependency array would have
caused the effect to re-fire (and re-fetch, and re-render, and re-create the functions...) on every
render — an infinite request loop, not just "refetch on focus". Fixed by stashing the latest
function references in refs (`refetchNutritionRef`, `refetchHydrationRef`) updated every render,
and keeping the `useFocusEffect` callback's dependency array limited to the one genuinely stable
callback (`fetchWeekCompletion`, memoized on `profile?.id`).

## Files changed

- `mobile/src/screens/home/HomeScreen.tsx` (full rewrite)

## tsc result

`npx tsc --noEmit` from `mobile/`: output matches `tsc-baseline.txt` **exactly** (22 errors, same
set, byte-for-byte after sorting) — zero new errors, zero errors removed. Note: the task brief
stated the baseline had "1 baseline error" in `HomeScreen.tsx` that should disappear after the
rewrite (making the total 21) — but the actual `tsc-baseline.txt` file provided contains no
`HomeScreen.tsx` entries at all (verified via `grep -i home` and full baseline listing), so the
correct/observed post-change total is 22 (unchanged), not 21. Flagging this discrepancy for
visibility; no HomeScreen-related errors exist before or after in reality.

## Self-review / concerns

- `Nutrition` and `Chat` routes are already registered on the root stack in `AppNavigator.tsx`
  (Task 8 work), so `navigation.navigate('Nutrition' / 'Chat')` type-checks fine via the existing
  `as any`-free calls (kept consistent with other untyped `navigation.navigate('Program' as never)`
  style calls already in the codebase for tab routes).
- `WorkoutExecution` navigation uses `(navigation as any).navigate('WorkoutExecution', { workoutId })`
  because the bottom-tab `useNavigation()` return type here doesn't statically know about the root
  stack's modal screens; this mirrors the fact the untyped route only requires `{ workoutId: string }`
  per `WorkoutExecutionScreen.tsx`'s own local `RouteParams` type (root `RootStackParamList` agrees:
  `WorkoutExecution: { workoutId: string }`).
- Did **not** touch `src/screens/nutrition/NutritionScreen.tsx` per instructions (another agent's
  concurrent work).
- Hero image is a placeholder Unsplash URL (no `image_url` field exists on the `Workout`/`Exercise`
  types in the schema) — same approach `ProgressScreen.tsx` already uses for its background photo.
- Did not run Expo; verification was `tsc --noEmit` only, plus a visual diff against `screen.png`
  description while writing styles (colors, radii, spacing all pulled from `COLORS`/`FONTS`
  tokens, no shadows/elevation, flat 1px borders, radius 12/24/pill 9999 per constraints).
