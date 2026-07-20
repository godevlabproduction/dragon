# Task 9: Exercise Library screen restyle — Report

## Implemented

- **`src/screens/exercises/ExercisesScreen.tsx`** — full restyle to the Stitch dark/gold theme:
  - Bold Montserrat "Вежби" header (matches `code.html` copy).
  - `SearchBar` wired to `useExercises`'s `search`/`setSearch`, placeholder "Пребарај вежби..." (per `code.html`).
  - `ChipTabs` now driven directly by `MUSCLE_GROUPS_MK` (which already starts with "Сите"); removed the old code's duplicate "Сите" bug (previously prepended a separate `ALL_GROUP` const on top of `MUSCLE_GROUPS_MK`, which itself starts with "Сите").
  - `PaywallBanner` (from `components/common`) shown for non-premium users with the exact design copy: title "Отклучи повеќе со Premium", description "Добиј пристап до 200+ напредни вежби и планови.", CTA "Види понуда" — it already navigates to `Upgrade` internally.
  - Exercise list renders `ExerciseCard` per exercise; removed the old in-screen detail `Modal` entirely — card tap now calls `navigation.navigate('ExerciseDetail', { exerciseId })` for unlocked exercises or `navigation.navigate('Upgrade')` for locked ones, using a typed `StackNavigationProp<RootStackParamList>`.
  - Locked-card logic: `locked = !isPremium && (index >= FREE_TIER_LIMITS.MAX_EXERCISES || !exercise.is_starter_exercise)`. Note: `useExercises` (untouched, per constraint to preserve data logic) already restricts free-tier queries to `is_starter_exercise` capped at 20, so in current production behavior no card in the free-tier's own result set will actually render locked — this expression is the correct, future-proof gating rule per the brief's spec and mirrors `FREE_TIER_LIMITS.MAX_EXERCISES`, but is effectively a no-op against today's hook. Flagged as a concern below.
  - Empty state restyled with a `lucide` `Search` icon (no emoji) and theme colors/fonts.
  - All hardcoded hex/`fontWeight` styling replaced with `COLORS`/`FONTS` tokens; flat 1px borders, radius 24, no shadows.

- **`src/components/ui/ExerciseCard.tsx`** — rewritten (was a plain text card with no image/lock support) to match `screen.png`:
  - 192px-tall thumbnail (`exercise.thumbnail_url`, `Image`) with a `Dumbbell` icon placeholder fallback when no thumbnail exists.
  - Muscle-group pill tag (black/60 backdrop, gold uppercase text) top-left over the image, using `exercise.muscle_groups[0]`.
  - `locked` prop: dims the image (opacity + scrim), centers a gold circular badge with a filled `Lock` icon (lucide), and dims the footer text to 50% opacity — mirrors the `premium-card` treatment in `code.html`.
  - Footer row: bold Montserrat title (left) + `Signal` icon with uppercase difficulty label (right).
  - Difficulty label mapping added: `beginner → ЛЕСНО`, `intermediate → СРЕДНО`, `advanced → ТЕШКО` (matches the DB's `DifficultyLevel` enum in `src/types/database.ts`, uppercase per brief — the design mock's own case, e.g. "Тешко"/"Елитно", was not literally reproduced since the brief explicitly mandates uppercase ЛЕСНО/СРЕДНО/ТЕШКО tied to the actual 3-value enum).
  - Radius 24, 1px border, `COLORS`/`FONTS` tokens only, no shadows.

- Deleted stray file `src/screens/exercises/testfile` via `rm`.

## Files changed

- `mobile/src/screens/exercises/ExercisesScreen.tsx` (rewritten)
- `mobile/src/components/ui/ExerciseCard.tsx` (rewritten)
- `mobile/src/screens/exercises/testfile` (deleted)

## tsc result

`npx tsc --noEmit` from `mobile/`: 22 errors, identical set to `.superpowers/sdd/tsc-baseline.txt` (compared via `grep -c "error TS"` on both — 22/22, and a line-diff shows only baseline's own multi-line wrapped detail differences, no new file/error surfaced). Zero errors in the two files touched.

## Self-review

- Confirmed `ExerciseCard` is only consumed by `ExercisesScreen` (grepped repo), so widening its props (`locked`) does not affect other screens.
- Confirmed `MUSCLE_GROUPS_MK` already includes `'Сите'` as its first entry — removed the screen's redundant `ALL_GROUP` duplication of the old code.
- Preserved `useExercises` and `SubscriptionContext` untouched — no data-fetching/filtering logic changed.
- Verified `ExerciseDetail` route param (`{ exerciseId: string }`) and `Upgrade` route both exist on `RootStackParamList`.
- Removed the old in-screen `Modal`-based detail view (superseded by the dedicated `ExerciseDetailScreen` route per the task's routing instructions); `ExerciseDetailScreen` already exists as a Task 10 placeholder.

## Concerns

1. **Locked-card logic is currently inert against production data**: since `useExercises` already caps/filters the free-tier query server-side to `is_starter_exercise` items only (max 20), no fetched exercise will ever satisfy the `locked` condition today — so in practice the free-tier list never shows a lock overlay, unlike the `screen.png` mock which shows locked cards interleaved with unlocked ones. Reproducing the mock's exact locked/unlocked mix would require changing `useExercises` to fetch the full catalog and mark items past the free limit as locked client-side, which conflicts with the explicit instruction to preserve existing data-fetching logic. Flagging for product/next-task decision rather than silently expanding scope.
2. `ExerciseCard`'s difficulty label casing (ЛЕСНО/СРЕДНО/ТЕШКО, uppercase) diverges from the literal mixed-case text in `screen.png`/`code.html` ("Тешко", "Елитно", "Напредно" — the mock actually shows 4 distinct labels for what is a 3-value DB enum). Followed the task brief's explicit instruction over the pixel-literal mock text.
3. Did not reproduce the top app bar (Dragon logo avatar + bell icon) from `code.html`/`screen.png` — that chrome is not present on any other restyled tab screen in this codebase (tab navigator has `headerShown: false` and no screen renders its own global app bar), so it was treated as out-of-scope shared chrome rather than something to add ad hoc to this one screen.
