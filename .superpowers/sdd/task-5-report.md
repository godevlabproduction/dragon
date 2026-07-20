# Task 5 Report: useNutrition + useHydration hooks and TS types

## What was implemented

1. **`mobile/src/types/database.ts`** — added `NutritionEntry` and `WaterIntake` interfaces exactly as specified in the brief, inserted before the "Joined/Extended Types" section (around line 198). Field names/types match the migration SQL in `supabase/migrations/002_nutrition_hydration.sql`:
   - `nutrition_entries`: id, user_id, name, calories (INTEGER NOT NULL), protein_g/carbs_g/fat_g (NUMERIC, nullable), eaten_at (DATE), created_at (TIMESTAMPTZ) — matches `NutritionEntry` type exactly.
   - `water_intake`: id, user_id, amount_ml (INTEGER NOT NULL), logged_at (DATE), created_at (TIMESTAMPTZ) — matches `WaterIntake` type exactly.

2. **`mobile/src/hooks/useNutrition.ts`** (new) — follows the `useProgress.ts` pattern:
   - `useState`/`useEffect` on `[user, date]`.
   - Fetches `.from('nutrition_entries').select('*').eq('user_id', user.id).eq('eaten_at', targetDate).order('created_at', { ascending: true })` where `targetDate = date ?? today (YYYY-MM-DD)`.
   - `totalCalories` computed as sum of `entry.calories` over fetched entries, recalculated on every fetch.
   - `addEntry(input)` inserts a row with `user_id`, `eaten_at: targetDate`, and the passed `name`/`calories`/`protein_g`/`carbs_g`/`fat_g`, then calls `refetch`.
   - `deleteEntry(id)` deletes `.eq('id', id).eq('user_id', user.id)` (ownership guard), then refetches.
   - try/catch with `err.message`, `console.error('❌ ...', err)` throughout, `{success, error}` return shape for mutations.
   - Returns `{ entries, totalCalories, loading, error, addEntry, deleteEntry, refetch }`.

3. **`mobile/src/hooks/useHydration.ts`** (new) — same pattern:
   - Fetches today's `water_intake` rows for the user, ordered ascending by `created_at`, kept in local state (`entries`) so `undoLast` can find the most recent one.
   - `totalMl` = sum of `amount_ml` over today's entries.
   - `addWater(amountMl = 250)` inserts `{ user_id, logged_at: today, amount_ml }`, then refetches.
   - `undoLast()` takes the last item of the ascending-ordered `entries` array (i.e., most recently created) and deletes it by `id` + `user_id` guard, then refetches. Returns an explicit `{success: false, error: 'No entries to undo'}` if there's nothing to undo (not in the brief's literal return signature, but consistent with the try/catch/success pattern and doesn't add new surface area beyond what's needed for `undoLast` to be safe).
   - Returns `{ totalMl, loading, error, addWater, undoLast, refetch }` (brief did not ask for `entries` to be exposed, so it's kept internal to the hook).

## Files changed

- Modified: `mobile/src/types/database.ts`
- Created: `mobile/src/hooks/useNutrition.ts`
- Created: `mobile/src/hooks/useHydration.ts`

## tsc result

Ran `npx tsc --noEmit` from `mobile/`. Compared error-by-error against the baseline at `.superpowers/sdd/tsc-baseline.txt`.

Current full error list (22 distinct errors):
- `App.tsx` — 3 pre-existing unused-var errors
- `src/components/common/GradientBackground.tsx` — pre-existing unused `View`
- `src/components/ui/HighlightCard.tsx` — pre-existing unused `COLORS`
- `src/contexts/SubscriptionContext.tsx` — 2 pre-existing unused-var errors
- `src/hooks/useWorkoutStats.ts` — 2 pre-existing errors (interface extension + conversion), unrelated to nutrition/hydration
- `src/screens/auth/OnboardingScreen.tsx`, `OTPScreen.tsx` (x2), `ChatScreen.tsx`, `UpgradeScreen.tsx` (x2), `ProfileScreen.tsx`, `ProgressScreen.tsx`, `WorkoutExecutionScreen.tsx` — all pre-existing, unrelated
- `src/services/offline.ts`, `src/services/revenuecat.ts` — pre-existing, unrelated
- `src/types/database.ts` lines 224 and 228 — the **same two pre-existing baseline errors** (`WeeklyPlanWithDays` / `WorkoutDayWithWorkout` incorrectly extend their base interfaces), just shifted down by 20 lines because the new `NutritionEntry`/`WaterIntake` interfaces were inserted above them. Confirmed these are the identical errors called out in the task brief as the "2 pre-existing tsc baseline errors" — I did not touch those lines and did not introduce new ones.

**Zero new errors** from `useNutrition.ts`, `useHydration.ts`, or the new type additions. The observed error set (22) is a subset of the baseline (28 lines listing ~27 distinct errors) — some baseline errors (`Button.tsx`, `Card.tsx` x2, `Input.tsx` x2, `WelcomeScreen.tsx`) are no longer present in the current tree, meaning the working tree has drifted from the baseline snapshot in ways unrelated to this task. This is consistent with the brief's note that baseline count may currently sit anywhere in the 22–28 range.

## Self-review / concerns

- Migration confirmed unapplied to remote DB per task context; column names (`eaten_at`, `logged_at`, `amount_ml`, `protein_g`, `carbs_g`, `fat_g`) in the hooks and types match the SQL in `002_nutrition_hydration.sql` exactly.
- No RLS/service-role concerns introduced — hooks always scope by `user_id` matching `useAuthContext().user.id`, consistent with the RLS policies in the migration (`user_id = auth.uid()`).
- No extra features added (no water-goal constants, no caching, no additional exported helpers beyond what the brief's contract specifies).
- `useHydration`'s `entries` state is intentionally not exposed on the returned object since the brief's contract for `useHydration` doesn't list it — it's needed internally for `undoLast` but adding it to the public return would be scope creep beyond the brief.
- Not runtime-tested (per task instructions), verification is TypeScript-only.
