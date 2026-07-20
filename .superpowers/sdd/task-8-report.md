# Task 8 Report: Navigation routes + NutritionScreen

## Implemented

1. **`src/navigation/types.ts`** — added `Nutrition: undefined`, `Chat: undefined`, `ExerciseDetail: { exerciseId: string }` to `RootStackParamList`.

2. **`src/navigation/AppNavigator.tsx`** — imported `NutritionScreen`, `ChatScreen` (existing, unmodified), `ExerciseDetailScreen`; registered all three inside the authed branch with `headerShown: false` (each screen renders its own dark header).

3. **`src/screens/nutrition/NutritionScreen.tsx`** (new) — dark-themed screen:
   - Own header: back chevron (`ChevronLeft`, `navigation.goBack()`) + "Дневник на исхрана" title (Montserrat bold).
   - Day navigation row: ‹/› chevrons around a date label (`formatChatDate` → Денес/Вчера/date), `›` disabled (dimmed + `disabled`) when `currentDate === today`. Local date math (no UTC/timezone dependency beyond `toISOString().split('T')[0]`, matching the existing hook's convention) feeds `useNutrition(currentDate)`.
   - Total header: large gold `{totalCalories}` (Montserrat ExtraBold, `FONTS.sizes.hero`) + "калории вкупно" caption.
   - Entries `FlatList`: name (bodyMedium white) + optional macros line ("П Xг • Ј Xг • М Xг") on the left, calories (gold bodyBold) right-aligned, trash icon (`Trash2`) → `deleteEntry(id)`, 1px `COLORS.border` dividers via `ItemSeparatorComponent`.
   - Empty state via `EmptyState` ("Нема внесови за овој ден") when `entries.length === 0`.
   - Add flow: gold pill `Button` "Додади оброк" — only rendered when `isToday` (hidden for past days) — opens a bottom-sheet `Modal` with `Input`s (Име*, Калории*, Протеини/Јаглехидрати/Масти optional, all grams, numeric keyboard). Validation: non-empty trimmed name, calories must be a non-negative integer (`Number.isInteger` check) — otherwise sets `formError` shown via `ErrorMessage`; on `addEntry` failure, shows returned error the same way.
   - Loading via `LoadingSpinner`; errors from the hook via `ErrorMessage`.

4. **`src/screens/exercises/ExerciseDetailScreen.tsx`** (new, minimal placeholder per brief) — dark `SafeAreaView` layout, back-chevron header, exercise name resolved via `useExercises()` (no filter) `.find(e => e.id === exerciseId)` against `route.params.exerciseId`, `LoadingSpinner` while the exercises hook loads. Task 10 will flesh out full detail (video, sets, description).

## Files changed
- `mobile/src/navigation/types.ts`
- `mobile/src/navigation/AppNavigator.tsx`
- `mobile/src/screens/nutrition/NutritionScreen.tsx` (new)
- `mobile/src/screens/exercises/ExerciseDetailScreen.tsx` (new)

`ChatScreen.tsx` was only imported/registered, not modified.

## tsc result

`npx tsc --noEmit` from `mobile/` produces exactly the same 22 errors as the baseline file (`.superpowers/sdd/tsc-baseline.txt`) — verified via diff of sorted error lines, zero difference. Zero new errors introduced.

## Self-review

- All colors/fonts pulled from `COLORS`/`FONTS` tokens; no hardcoded hex besides the modal's semi-transparent black overlay (`rgba(0,0,0,0.6)`), which is a standard scrim, not a themed surface color.
- No shadows/elevation added; flat design, 1px borders (`COLORS.border`) for header/dividers/add-button-container.
- Radii: modal sheet uses `BORDER_RADIUS.xxl` (24) top corners; buttons/inputs already handle their own radius internally (12/pill) per their existing component styles — not re-specified here.
- Reused existing shared components (`Button`, `Input`, `LoadingSpinner`, `EmptyState`, `ErrorMessage`) exactly per their real prop signatures (verified by reading each file first) rather than guessing an API.
- Macedonian copy matches the brief verbatim: "Дневник на исхрана", "калории вкупно", "Нема внесови за овој ден", "Додади оброк", "Зачувај", labels "Име", "Калории", "Протеини (г)", "Јаглехидрати (г)", "Масти (г)".
- Kept existing routes/registrations (Upgrade, WorkoutExecution) untouched; only additive changes in `AppNavigator.tsx`/`types.ts`.
- Did not touch `HomeScreen` (explicitly out of scope for this task per instructions) — the `useFocusEffect` refetch-on-return wiring mentioned in the brief's Step 3 is deferred to the HomeScreen task.

## Concerns

- No runtime/Expo verification was performed (per instructions — nutrition DB tables aren't applied remotely yet), so the screen has not been visually confirmed in a running app; only static/type-level checks (`tsc`) were done.
- `formatChatDate` (from `utils/formatters.ts`, using `date-fns` `parseISO`) is reused for the day label instead of a bespoke formatter; it correctly yields "Денес"/"Вчера" for the boundary cases and a `d MMM` MK-locale date otherwise, but wasn't originally written with a nutrition day-picker in mind — flagging in case a different label format was intended.
- `ExerciseDetailScreen` resolves the exercise by loading the *entire* exercise list via `useExercises()` and finding by id client-side (no single-exercise fetch hook exists yet); this is acceptable for a Task 10 placeholder but is not how the real detail screen should fetch data — Task 10 should likely add a dedicated single-record fetch.

## Fix note (review round 1)

Reviewer findings addressed in `mobile/src/screens/nutrition/NutritionScreen.tsx`:

1. **CRITICAL — addDays local/UTC mix:** rewrote `addDays` to be fully UTC-based: parses y/m/d from the string and uses `new Date(Date.UTC(y, m - 1, d + amount)).toISOString().split('T')[0]`. Previously it parsed local midnight but serialized via `toISOString()` (UTC), which in UTC+ timezones (Macedonia, UTC+2) made ‹ jump 2 days and permanently stuck ›. Now matches useNutrition's UTC-based today.
2. **IMPORTANT — day label mismatch:** removed the `formatChatDate` dependency (its isToday/isYesterday are local-day based). The label is now computed in the screen: 'Денес' when `currentDate === todayStr`, 'Вчера' when it equals `addDays(todayStr, -1)`, else `format(parseISO(currentDate), 'd MMM', { locale: mk })`. `utils/formatters.ts` untouched.
3. **MINOR — macro validation:** optional protein/carbs/fat inputs are now parsed via a `parseMacro` helper — empty → undefined, valid non-negative finite number → value, otherwise a validation error ('Внесете важечки број на грамови за макронутриентите.') is shown and nothing is submitted (no NaN sent).
4. **MINOR — delete confirmation:** trash icon now calls `Alert.alert('Избриши оброк?', ...)` with 'Откажи' (cancel) and 'Избриши' (destructive → `deleteEntry(id)`).

rgba scrim left as is per instructions.

**tsc after fixes:** `npx tsc --noEmit` = exactly the 22 baseline errors (sorted diff against `tsc-baseline.txt` is empty). Zero new errors.
