# Stitch Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the entire FitCoach MK mobile app to the Stitch "FitCoach MK Identity" design system and add nutrition + hydration tracking with Supabase backend.

**Architecture:** Theme-first: update the design tokens and shared components once, then restyle each screen using existing data hooks, then add the two new features (nutrition log, hydration) with a new Supabase migration and two new hooks. The app stays runnable after every task.

**Tech Stack:** React Native 0.74 / Expo 51, TypeScript, StyleSheet (no Tailwind), React Navigation 6, Supabase, lucide-react-native icons, expo-google-fonts.

**Spec:** `docs/superpowers/specs/2026-07-02-stitch-redesign-design.md`
**Design source:** `~/Downloads/stitch_fitcoach_mk_management_suite/` — each screen folder (`_1`…`_9`, `premium`) has `code.html` (Tailwind reference) and `screen.png` (visual truth). `fitcoach_mk_identity/DESIGN.md` is the design system.

## Global Constraints

- **NEVER run any git commands.** The user manages all version control themselves. Where a normal plan would commit, instead run the type check and stop.
- All user-facing copy is Macedonian Cyrillic (match existing copy and the Stitch screens).
- No new UI libraries; StyleSheet only. Stitch HTML is reference, never ported directly.
- Colors come ONLY from `COLORS` in `src/utils/constants.ts` — no hardcoded hex in components/screens (exception: rgba overlay values).
- Fonts: Montserrat = headlines/buttons/big numbers; ArchivoNarrow = body/data/labels.
- Verification per task: `cd mobile && npx tsc --noEmit` passes, and (for visual tasks) screen compared against its `screen.png` in Expo.
- Working directory for all mobile commands: `/Users/filipmicevski/Desktop/Work/Projects/Dragon/personaltrainer/mobile`.
- Readiness score is OUT of scope. Video call is icon-only. No web admin changes.

---

### Task 1: Theme tokens + font loading

**Files:**
- Modify: `mobile/src/utils/constants.ts` (COLORS, FONTS, BORDER_RADIUS, SHADOWS)
- Modify: `mobile/App.tsx` (font loading)
- Modify: `mobile/package.json` (via npm install)

**Interfaces:**
- Produces: `COLORS` keys used by every later task: `background`, `surface`, `surfaceHigh`, `border`, `primary`, `onPrimary`, `text`, `textSecondary`, `textMuted`, `success`, `error`, plus legacy keys kept working. `FONTS.heading`, `FONTS.headingBold`, `FONTS.body`, `FONTS.bodyBold` font-family names.

- [ ] **Step 1: Install Archivo Narrow font package**

Run: `npm install @expo-google-fonts/archivo-narrow`
Expected: added to `package.json` dependencies.

- [ ] **Step 2: Update COLORS and FONTS in `constants.ts`**

Replace the `COLORS` and `FONTS` objects (keep every existing key so old references don't break; change values):

```ts
export const COLORS = {
  // Stitch FitCoach MK identity
  background: '#131313',      // deep black base
  surface: '#1C1B1B',         // cards / containers (Level 1)
  surfaceHigh: '#2A2A2A',     // elevated surface
  surfaceHighest: '#353534',
  border: '#2A2A2A',          // 1px card borders
  primary: '#FFD700',         // vibrant gold — primary actions ONLY
  onPrimary: '#090909',       // text on gold
  text: '#FFFFFF',
  textSecondary: '#E5E2E1',   // on-surface
  textMuted: '#D0C6AB',       // on-surface-variant, captions/labels
  success: '#27C96D',
  error: '#FF4B4B',
  warning: '#F59E0B',
  info: '#3B82F6',

  // Legacy aliases (keep old references compiling; map to new palette)
  primaryDark: '#E9C400',
  primaryLight: '#FFE16D',
  secondary: '#FFD700',
  secondaryLight: '#FFE16D',
  accent: '#FFD700',
  black: '#090909',
  darkGray: '#2A2A2A',
  gray: '#8A8782',
  lightGray: '#B5B2AD',
  white: '#FFFFFF',
  card: '#1C1B1B',
  textLight: '#E5E2E1',
  premium: '#FFD700',
  premiumDark: '#E9C400',
  free: '#8A8782',
  locked: '#2A2A2A',
};

export const FONTS = {
  heading: 'Montserrat_700Bold',
  headingBold: 'Montserrat_800ExtraBold',
  headingMedium: 'Montserrat_600SemiBold',
  body: 'ArchivoNarrow_400Regular',
  bodyMedium: 'ArchivoNarrow_500Medium',
  bodyBold: 'ArchivoNarrow_700Bold',
  // Legacy aliases
  regular: 'ArchivoNarrow_400Regular',
  medium: 'ArchivoNarrow_500Medium',
  bold: 'Montserrat_700Bold',
  light: 'ArchivoNarrow_400Regular',
  sizes: { xs: 12, sm: 14, md: 16, lg: 18, xl: 20, xxl: 24, xxxl: 32, hero: 40 },
  weights: { light: '300', regular: '400', medium: '500', semibold: '600', bold: '700' },
};
```

Also update `BORDER_RADIUS` to `{ sm: 4, md: 8, lg: 12, xl: 16, xxl: 24, full: 9999 }` and flatten `SHADOWS` per the design system's "tonal layering": set `card` and `small` to no-shadow (`shadowOpacity: 0, elevation: 0`) and keep only a soft floating shadow: `floating: { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.5, shadowRadius: 24, elevation: 8 }`. Keep the `button` key but zero it out too (flat buttons).

- [ ] **Step 3: Load fonts in `App.tsx`**

```tsx
import { useFonts, Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold } from '@expo-google-fonts/montserrat';
import { ArchivoNarrow_400Regular, ArchivoNarrow_500Medium, ArchivoNarrow_700Bold } from '@expo-google-fonts/archivo-narrow';
```

Inside `App`, before the providers:

```tsx
const [fontsLoaded] = useFonts({
  Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold,
  ArchivoNarrow_400Regular, ArchivoNarrow_500Medium, ArchivoNarrow_700Bold,
});
if (!fontsLoaded) return null;
```

Also change `<StatusBar style="auto" />` to `<StatusBar style="light" />`.

- [ ] **Step 4: Type check**

Run: `npx tsc --noEmit`
Expected: no errors. (If old code referenced removed keys, add them back as aliases rather than editing consumers in this task.)

- [ ] **Step 5: Smoke test in Expo**

Run: `npx expo start` and confirm the app boots and fonts render (any screen). Stop the server.

---

### Task 2: Core shared components (Button, Card, Input)

**Files:**
- Modify: `mobile/src/components/common/Button.tsx`
- Modify: `mobile/src/components/common/Card.tsx`
- Modify: `mobile/src/components/common/Input.tsx`

**Interfaces:**
- Consumes: Task 1 `COLORS`/`FONTS`.
- Produces: `Button` props unchanged (`variant: 'primary' | 'secondary' | 'danger' | 'outline' | 'gradient'`) but restyled — later tasks use `primary` (gold pill) and `outline` (2px white border). `Card` and `Input` keep their existing prop signatures.

- [ ] **Step 1: Restyle Button**

Keep the component API identical. Style changes:
- base: `minHeight: 56`, `borderRadius: 12` (pass `style={{ borderRadius: 999 }}` at call sites that need pills), no shadow, `paddingVertical: SPACING.md`.
- `primary`: `backgroundColor: COLORS.primary`, text `color: COLORS.onPrimary`, `fontFamily: FONTS.heading`, `fontSize: 16`, no shadow.
- `secondary` and `outline`: transparent background, `borderWidth: 2, borderColor: COLORS.white`, white Montserrat text. (Map both variants to this so existing call sites converge on the Stitch secondary style.)
- `danger`: `backgroundColor: COLORS.error`, white text.
- `gradient`: remove the LinearGradient branch — render identically to `primary` (keeps call sites compiling, converges on flat gold).
- disabled: `backgroundColor: COLORS.surfaceHigh, opacity: 0.6`.
- `ActivityIndicator` color: `COLORS.onPrimary` for filled variants, `COLORS.white` for bordered.

- [ ] **Step 2: Restyle Card**

Read `Card.tsx` first, keep its API. Set: `backgroundColor: COLORS.surface`, `borderWidth: 1`, `borderColor: COLORS.border`, `borderRadius: 12`, remove drop shadows.

- [ ] **Step 3: Restyle Input**

Read `Input.tsx` first, keep its API. Set: `backgroundColor: COLORS.surface`, no side/top borders, `borderBottomWidth: 2`, `borderBottomColor: COLORS.border`, focused → `borderBottomColor: COLORS.primary` (track focus with local state via `onFocus`/`onBlur` if not already present), text `fontFamily: FONTS.body`, `color: COLORS.text`, placeholder `COLORS.textMuted`, `borderRadius: 12` on top corners is fine (`borderTopLeftRadius/RightRadius: 12`).

- [ ] **Step 4: Type check**

Run: `npx tsc --noEmit`
Expected: no errors.

---

### Task 3: Remaining shared components + BottomBar

**Files:**
- Modify: `mobile/src/components/navigation/BottomBar.tsx`
- Modify: `mobile/src/components/ui/StatCard.tsx`, `MetricCard.tsx`, `SearchBar.tsx`, `ChipTabs.tsx`, `ExerciseCard.tsx`, `ScreenContainer.tsx`
- Modify: `mobile/src/components/common/PaywallBanner.tsx`, `Avatar.tsx`, `Divider.tsx`, `CircularProgress.tsx`
- Modify: `mobile/src/navigation/MainNavigator.tsx` (tab labels)

**Interfaces:**
- Consumes: Task 1 tokens.
- Produces: same component APIs, Stitch visuals. BottomBar labels: Почетна, Вежби, План, Напредок, Профил.

- [ ] **Step 1: Restyle BottomBar**

Replace hardcoded `#6C63FF`/light colors:

```ts
const ACTIVE_COLOR = COLORS.primary;    // #FFD700
const INACTIVE_COLOR = COLORS.textMuted;
```

- `safe`: `backgroundColor: COLORS.background`, `borderTopColor: COLORS.border`.
- Active tab per Stitch `_1/screen.png`: the focused item sits in a rounded `#2A2A2A` container — replace the thin `activeBar` with a rounded background behind the focused icon+label (`backgroundColor: COLORS.surfaceHigh, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 6`).
- `LABELS`: change `Home: 'Почетна'` and `Progress: 'Напредок'` (others already match).
- Label font: `fontFamily: FONTS.bodyMedium`, size 12.
- Update the matching `tabBarLabel` options in `MainNavigator.tsx` ('Дома'→'Почетна', 'Прогресија'→'Напредок').

- [ ] **Step 2: Restyle stat/metric/list components**

For each of `StatCard`, `MetricCard` (both `ui/` and `common/` variants if both exist), `ExerciseCard`, `SearchBar`, `ChipTabs`, `PaywallBanner`, `Avatar`, `Divider`, `CircularProgress`, `ScreenContainer`: read the file, keep the API, apply tokens:
- Containers: `COLORS.surface` bg, 1px `COLORS.border`, radius 12 (24 for large summary containers).
- Key metric numbers: `fontFamily: FONTS.heading`, `color: COLORS.primary`, large size.
- Labels/captions: `fontFamily: FONTS.body`, `color: COLORS.textMuted`.
- ChipTabs: inactive chip `COLORS.surfaceHigh` bg + `COLORS.textSecondary` text; active chip `COLORS.primary` bg + `COLORS.onPrimary` text; pill radius.
- SearchBar: `COLORS.surface` bg, `COLORS.textMuted` placeholder/icon, radius 12.
- CircularProgress: track `COLORS.surfaceHigh`, fill `COLORS.primary`.
- ScreenContainer: `backgroundColor: COLORS.background`, horizontal padding 20.
- Remove all drop shadows; no hardcoded hex.

- [ ] **Step 3: Type check + visual smoke test**

Run: `npx tsc --noEmit`, then `npx expo start` — tab bar should be black with gold active tab in a dark rounded container.

---

### Task 4: Supabase migration — nutrition + hydration

**Files:**
- Create: `supabase/migrations/002_nutrition_hydration.sql`

**Interfaces:**
- Produces: tables `nutrition_entries` and `water_intake` used by Task 5 hooks.

- [ ] **Step 1: Write the migration**

Read `supabase/migrations/001_initial_schema.sql` first to copy its RLS/policy style exactly. Content:

```sql
-- Nutrition entries: simple manual meal log
CREATE TABLE nutrition_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  calories INTEGER NOT NULL CHECK (calories >= 0),
  protein_g NUMERIC(6,1),
  carbs_g NUMERIC(6,1),
  fat_g NUMERIC(6,1),
  eaten_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_nutrition_entries_user_date ON nutrition_entries(user_id, eaten_at);

ALTER TABLE nutrition_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own nutrition entries" ON nutrition_entries
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Water intake: one row per tap (+250ml default); undo = delete last row
CREATE TABLE water_intake (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_ml INTEGER NOT NULL CHECK (amount_ml > 0),
  logged_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_water_intake_user_date ON water_intake(user_id, logged_at);

ALTER TABLE water_intake ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own water intake" ON water_intake
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
```

Adjust naming/policy syntax to match 001 if it differs (e.g., separate SELECT/INSERT/DELETE policies).

- [ ] **Step 2: Apply the migration**

Check how the project applies migrations (look at `supabase/supabase` dir and root docs). If Supabase CLI is linked: `npx supabase db push` from `personaltrainer/supabase`. If not, STOP and ask the user to run the SQL in the Supabase dashboard SQL editor; do not proceed to Task 5 until applied.

---

### Task 5: useNutrition + useHydration hooks and TS types

**Files:**
- Modify: `mobile/src/types/database.ts` (add row types)
- Create: `mobile/src/hooks/useNutrition.ts`
- Create: `mobile/src/hooks/useHydration.ts`

**Interfaces:**
- Consumes: Task 4 tables; existing `supabase` client (`src/services/supabase`), `useAuthContext`.
- Produces:
  - `useNutrition(date?: string)` → `{ entries: NutritionEntry[], totalCalories: number, loading: boolean, error: string | null, addEntry(input: { name: string; calories: number; protein_g?: number; carbs_g?: number; fat_g?: number }): Promise<{success: boolean; error?: string}>, deleteEntry(id: string): Promise<{success: boolean; error?: string}>, refetch(): Promise<void> }`
  - `useHydration()` → `{ totalMl: number, loading: boolean, error: string | null, addWater(amountMl?: number): Promise<{success: boolean; error?: string}>, undoLast(): Promise<{success: boolean; error?: string}>, refetch(): Promise<void> }` (today only; default amount 250)

- [ ] **Step 1: Add types to `database.ts`**

```ts
export interface NutritionEntry {
  id: string;
  user_id: string;
  name: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  eaten_at: string; // YYYY-MM-DD
  created_at: string;
}

export interface WaterIntake {
  id: string;
  user_id: string;
  amount_ml: number;
  logged_at: string; // YYYY-MM-DD
  created_at: string;
}
```

- [ ] **Step 2: Write `useNutrition.ts`**

Follow the `useProgress.ts` pattern exactly (state, fetch on `[user, date]`, try/catch with `err.message`, console.error with ❌). Query: `.from('nutrition_entries').select('*').eq('user_id', user.id).eq('eaten_at', date ?? today).order('created_at', { ascending: true })`. `totalCalories` = sum over entries. `addEntry` inserts with `eaten_at` = the hook's date, then refetches. `deleteEntry` deletes by id + `user_id` guard, then refetches.

- [ ] **Step 3: Write `useHydration.ts`**

Same pattern. Fetch today's rows, keep them in state (needed for undo), expose `totalMl` sum. `addWater(amountMl = 250)` inserts then refetches. `undoLast` deletes the most recent row by `created_at` (keep fetched rows ordered ascending; delete last id), then refetches.

- [ ] **Step 4: Type check**

Run: `npx tsc --noEmit`
Expected: no errors.

---

### Task 6: Welcome screen (`_2`)

**Files:**
- Modify: `mobile/src/screens/auth/WelcomeScreen.tsx`
- Reference: `~/Downloads/stitch_fitcoach_mk_management_suite/_2/screen.png` + `code.html`

- [ ] **Step 1: Read the design + current screen**

Read `_2/screen.png` (visual truth), skim `_2/code.html` for exact copy strings, read current `WelcomeScreen.tsx`.

- [ ] **Step 2: Restyle**

Layout per the design: full-bleed background image (use existing asset in `mobile/assets` or the auth background in the screen; dark gradient overlay via `expo-linear-gradient`, rgba(0,0,0,…) stops so bottom is near-black), Dragon logo/brand mark top or center, headline in Montserrat ExtraBold uppercase, value-proposition rows (icon + text: персонализирани тренинзи, план за исхрана, следење напредок — match the exact copy in `code.html`), gold primary `Button` "Најави се" → `navigation.navigate('Login')`, outline `Button` "Регистрирај се" → `navigate('SignUp')`. Keep existing navigation wiring untouched.

- [ ] **Step 3: Verify**

`npx tsc --noEmit` passes; compare in Expo against `_2/screen.png`.

---

### Task 7: Home Dashboard (`_1`) + hydration widget

**Files:**
- Modify: `mobile/src/screens/home/HomeScreen.tsx`
- Reference: `_1/screen.png` + `code.html`

**Interfaces:**
- Consumes: `useNutrition()` → `totalCalories`; `useHydration()` → `totalMl`, `addWater`, `undoLast`; existing `useWeeklyPlan`, `useWorkoutStats`, `useAuthContext`, `SubscriptionContext`.
- Produces: navigation calls `navigation.navigate('Nutrition')` and a chat entry point `navigation.navigate('Chat')` (routes added in Task 8).

- [ ] **Step 1: Read design + current screen**

Read `_1/screen.png`, `_1/code.html`, current `HomeScreen.tsx` and the hooks it uses.

- [ ] **Step 2: Rebuild layout per design**

Top to bottom:
1. **Header:** avatar (gold ring), "Добредојде назад," small muted + "Здраво, {име}!" Montserrat bold; gold PREMIUM pill (only if subscribed); bell icon; add a `MessageCircle` icon next to the bell → `navigation.navigate('Chat')` (chat entry point; route exists after Task 8).
2. **Hero workout card:** today's workout from `useWeeklyPlan` — image background (exercise/asset image), 40% black overlay, gold uppercase label "ДЕНЕШЕН ТРЕНИНГ" (bodyBold, letterSpacing 1), workout title Montserrat bold 28, meta row (clock icon + мин, dumbbell icon + вежби count), gold circular play button bottom-right → same action as "Започни тренинг". Rest day → keep card with rest-day copy, no play button.
3. **Stat grid (2 columns, 12px gutter):** Калории денес card (flame icon gold, `totalCalories` formatted, caption "Калории денес") and Хидратација card (droplet icon gold, `totalMl / 1000` formatted as e.g. "1.5л", caption "Хидратација"). Tapping the hydration card opens a small modal/inline row with "+250мл" gold button (`addWater()`) and "Врати" ghost button (`undoLast()`). Readiness circle from the design is intentionally omitted — let the two cards fill the row.
4. **Gold pill button** "Започни тренинг" (existing start-workout navigation).
5. **Outline button** "Дневник на исхрана" → `navigation.navigate('Nutrition')`.
6. **Неделен напредок card:** heading + "ВИДИ СЀ" gold link (→ Progress tab), 7 mini bars (П В С Ч П С Н) from workout logs via `useWorkoutStats` — bar filled gold for days with a completed workout, `COLORS.surfaceHigh` otherwise.

- [ ] **Step 3: Verify**

`npx tsc --noEmit` (Nutrition/Chat routes may error until Task 8 — if so, do Task 8's route registration first, then re-check); compare against `_1/screen.png` in Expo.

---

### Task 8: Navigation routes + NutritionScreen

**Files:**
- Modify: `mobile/src/navigation/types.ts`
- Modify: `mobile/src/navigation/AppNavigator.tsx`
- Create: `mobile/src/screens/nutrition/NutritionScreen.tsx`

**Interfaces:**
- Consumes: `useNutrition(date)` from Task 5.
- Produces: root routes `Nutrition: undefined`, `Chat: undefined`, `ExerciseDetail: { exerciseId: string }` available app-wide.

- [ ] **Step 1: Add routes**

In `types.ts` `RootStackParamList` add:

```ts
Nutrition: undefined;
Chat: undefined;
ExerciseDetail: { exerciseId: string };
```

In `AppNavigator.tsx` register inside the authed branch:

```tsx
<Stack.Screen name="Nutrition" component={NutritionScreen} />
<Stack.Screen name="Chat" component={ChatScreen} />
<Stack.Screen name="ExerciseDetail" component={ExerciseDetailScreen} />
```

All `headerShown: false` (screens render their own dark headers — the default stack header clashes with the theme). `ExerciseDetailScreen` is created in Task 10; to keep tsc green now, create it in this task as a minimal placeholder that Task 10 fills in (dark `ScreenContainer` + back button + exercise name from route params via existing `useExercises`).

- [ ] **Step 2: Build NutritionScreen**

New file, dark themed, own header (back chevron + title "Дневник на исхрана" Montserrat bold). Content:
- **Day navigation row:** ‹ / › chevrons around a date label (default today; › disabled at today). Feeds `useNutrition(date)`.
- **Total header:** large gold Montserrat number `{totalCalories}` + caption "калории вкупно".
- **Entries list:** FlatList of entries — name (bodyMedium white), calories right-aligned (gold bodyBold), optional macros line muted ("П 30г • Ј 40г • М 12г"), thin `COLORS.border` dividers, trash icon → `deleteEntry(id)`. Empty state via existing `EmptyState` component ("Нема внесови за овој ден").
- **Add form:** gold pill button "Додади оброк" opens a modal with `Input`s: Име (required), Калории (required, numeric), Протеини/Јаглехидрати/Масти (optional, numeric, grams), gold submit "Зачувај" → `addEntry(...)`, validation: name non-empty, calories a non-negative integer; show `ErrorMessage` on failure.
- Loading via `LoadingSpinner`; only allow adding on today's date (hide add button for past days).

- [ ] **Step 3: Verify**

`npx tsc --noEmit`; in Expo: Home → Дневник на исхрана opens, add/delete entries works, Home's Калории денес updates after going back (refetch on focus — use `useFocusEffect` in HomeScreen for nutrition/hydration refetch if totals look stale).

---

### Task 9: Exercise Library (`_3`)

**Files:**
- Modify: `mobile/src/screens/exercises/ExercisesScreen.tsx`
- Reference: `_3/screen.png` + `code.html`
- Also: delete stray file `mobile/src/screens/exercises/testfile`

- [ ] **Step 1: Read design + current screen** (`_3/screen.png`, `code.html`, current file + `useExercises`)

- [ ] **Step 2: Restyle**

Header "Вежби" Montserrat bold; `SearchBar` (placeholder from `code.html`, e.g. "Пребарај вежби…"); `ChipTabs` with `MUSCLE_GROUPS_MK`; `PaywallBanner` for free users ("Отклучи повеќе со Premium" copy per design, gold accent) → `navigate('Upgrade')`; exercise grid/list per `screen.png` using `ExerciseCard`: thumbnail image, difficulty tag (uppercase label-bold, e.g. ЛЕСНО/ТЕШКО), muscle-group tag, lock overlay icon for gated exercises (free users beyond `FREE_TIER_LIMITS.MAX_EXERCISES`). Card tap → `navigation.navigate('ExerciseDetail', { exerciseId })` (unlocked) or `navigate('Upgrade')` (locked).

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; compare against `_3/screen.png`.

---

### Task 10: Exercise Details (`_4`)

**Files:**
- Modify: `mobile/src/screens/exercises/ExerciseDetailScreen.tsx` (placeholder from Task 8)
- Reference: `_4/screen.png` + `code.html`

**Interfaces:**
- Consumes: route param `exerciseId`; exercise data via `useExercises` (or a direct supabase fetch by id following the hook pattern if the hook lacks single-fetch).

- [ ] **Step 1: Read design + data model** (`_4/screen.png`, `code.html`, `exercises` columns in `001_initial_schema.sql`, `useExercises`)

- [ ] **Step 2: Build the screen**

Top: video area — if `video_url` matches `YOUTUBE_REGEX` render `react-native-youtube-iframe`, else exercise image; overlay back-chevron button (dark circle). Below: exercise name Montserrat bold 24; favorite heart toggle (local state persisted to AsyncStorage key `favorites:exercises` — no backend table for favorites); badge row (difficulty, muscle group — surfaceHigh pills, uppercase bold labels); "Изведба" section: numbered step-by-step instructions from the exercise's Macedonian instructions field, each step number in a gold circle, body text ArchivoNarrow 16/24. The design's floating "Додади во денешен план" FAB is OMITTED — plans are trainer-managed in this app, so there is no user-facing "add to plan" capability to wire it to; do not fake it.

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; Library → card → details renders video/instructions; compare against `_4/screen.png`.

---

### Task 11: Workout Plan (`_5`)

**Files:**
- Modify: `mobile/src/screens/program/ProgramScreen.tsx`
- Reference: `_5/screen.png` + `code.html`

- [ ] **Step 1: Read design + current screen** (`_5/screen.png`, `code.html`, current file, `useWeeklyPlan`)

- [ ] **Step 2: Restyle**

Header "План"; horizontal day selector (7 pills from `DAYS_OF_WEEK_SHORT_MK`; selected = gold bg + black text; workout days show a small dot, rest days muted); selected-day content: rest day → rest card ("Ден за одмор" + muted copy); workout day → summary card (24px radius, workout title Montserrat bold, duration + exercise count meta row), "Забелешка од тренерот" card (if the plan has trainer notes field — check `weekly_plans`/`workout_days` schema; render only if data exists) with Dragan's avatar + note in ArchivoNarrow; exercise list (each row: thumbnail, name, "4 × 12" sets×reps in gold bodyBold, divider between rows); gold pill "Започни тренинг" → existing `WorkoutExecution` navigation.

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; compare against `_5/screen.png`.

---

### Task 12: Training Execution (`_6`)

**Files:**
- Modify: `mobile/src/screens/workout/WorkoutExecutionScreen.tsx`
- Modify: `mobile/src/navigation/AppNavigator.tsx` (set `headerShown: false` for WorkoutExecution; screen renders its own header)
- Reference: `_6/screen.png` + `code.html`

- [ ] **Step 1: Read design + current screen** (this screen has the most logic — timer, sets, logging; preserve ALL behavior, restyle only)

- [ ] **Step 2: Restyle**

Own dark header (X/close + workout name + progress). Current exercise video/image preview card; "Серија X од Y" with segmented progress bar (Y segments, completed = gold, current = gold outline, rest = surfaceHigh); reps + weight (кг) inputs as large numeric steppers — value Montserrat bold 32 centered, ± round buttons ≥48px hit area (surfaceHigh bg, white icon); rest timer view: huge countdown Montserrat ExtraBold, circular gold progress, "Пауза" and "+10с"/"Прескокни 10с" controls per design; gold pill "Следна серија"; ghost "Заврши тренинг". Keep existing workout-logging logic (`workout_logs` writes) untouched.

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; run a workout in Expo end-to-end (start → log sets → rest timer → finish) and confirm logs still save; compare against `_6/screen.png`.

---

### Task 13: Progress (`_7`)

**Files:**
- Modify: `mobile/src/screens/progress/ProgressScreen.tsx`
- Reference: `_7/screen.png` + `code.html`

- [ ] **Step 1: Read design + current screen** (`useProgress`, `useWorkoutStats`, photo handling via `progress_photos` + `expo-image-picker`)

- [ ] **Step 2: Restyle**

Header "Напредок"; lifetime stats row (2 stat cards: вкупно тренинзи, вкупно кг подигнато — from `useWorkoutStats`); weight trend card: current weight large gold, delta badge (green ▼/red ▲), line chart via existing `react-native-chart-kit` with gold line `#FFD700`, transparent bg, no grid clutter; body-fat card same pattern if data exists in `body_measurements` (render only if entries exist); photo gallery section "Фотографии" — horizontal scroll of before/after photo cards with date labels, "+ Додади фотографија" card → existing photo add flow (image picker + upload). Keep all data logic.

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; compare against `_7/screen.png`.

---

### Task 14: Chat (`_8`)

**Files:**
- Modify: `mobile/src/screens/chat/ChatScreen.tsx`
- Reference: `_8/screen.png` + `code.html`

- [ ] **Step 1: Read design + current screen** (`useChat`, `SubscriptionContext` gating)

- [ ] **Step 2: Restyle**

Own header: back chevron, Dragan's avatar with green live dot (`COLORS.success`), name Montserrat bold + "Онлајн" muted caption, decorative Video and Info icons (no onPress action). Messages: user bubbles gold bg + black text, radius 16 with tail corner 4; trainer bubbles `COLORS.surfaceHigh` + white text; timestamps muted 11px. Input bar: dark surface pill input + gold circular send button. **Paywall overlay for free users:** full-screen 70% black backdrop over the chat, centered card: lock icon, "Разговорот е достапен со Premium" heading, gold "Надгради на Premium" → `navigate('Upgrade')`, ghost "Затвори" → `navigation.goBack()`. Keep message send/receive logic untouched.

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; open via Home header chat icon; test both free (overlay) and premium (chat) states if possible; compare against `_8/screen.png`.

---

### Task 15: Premium Paywall (`premium`)

**Files:**
- Modify: `mobile/src/screens/home/UpgradeScreen.tsx`
- Modify: `mobile/src/navigation/AppNavigator.tsx` (Upgrade: `headerShown: false`, screen renders own close button)
- Reference: `premium/screen.png` + `code.html`

- [ ] **Step 1: Read design + current screen** (RevenueCat wiring is stubbed for Expo Go — preserve as-is)

- [ ] **Step 2: Restyle**

X close top-right; hero: headline per design ("Стани најдобрата верзија од себе" — take exact copy from `code.html`) Montserrat ExtraBold, supporting image/backdrop if the design uses one; feature comparison list (rows: feature name + check gold for Premium / muted dash for Free, matching `PRICING` and existing feature copy); plan selector: two selectable cards (Месечно / Годишно), selected = gold 2px border + gold radio, yearly shows "-30%" gold badge (use existing `PRICING` values for amounts); gold pill "Надгради на Premium" (existing purchase handler); "Откажи во секое време" muted caption. Keep purchase/restore logic untouched.

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; compare against `premium/screen.png`.

---

### Task 16: Profile (`_9`) + final sweep

**Files:**
- Modify: `mobile/src/screens/profile/ProfileScreen.tsx`
- Reference: `_9/screen.png` + `code.html`

- [ ] **Step 1: Read design + current screen**

- [ ] **Step 2: Restyle**

Centered avatar (gold ring) + verified/premium badge; name Montserrat bold + email muted; quick stats row (2 cards: дневна цел %, вкупно тренинзи); menu list card (`COLORS.surface`, dividers): Претплата, Лични податоци, Приватност, Врати купувања — each row icon + label + chevron, wiring to existing handlers where they exist (subscription → Upgrade, restore purchases → existing RevenueCat restore stub); red "Одјави се" row → existing logout; app version caption bottom (`expo-constants`).

- [ ] **Step 3: Final sweep**

- Grep the app for leftover hardcoded colors: `grep -rnE "#[0-9a-fA-F]{6}" mobile/src --include='*.tsx' | grep -v constants.ts | grep -v rgba` — fix any stragglers in screens/components touched by this redesign (leave auth screens Login/SignUp/OTP/Onboarding untouched unless they visibly clash; they're out of the 10 designs but should at least not crash — verify they render).
- `npx tsc --noEmit` passes.
- Full Expo walkthrough: Welcome → login → all 5 tabs → nutrition → exercise detail → workout execution → chat → paywall, each compared against its `screen.png`.

---

## Task Order & Dependencies

1 → 2 → 3 (foundation, serial) → 4 → 5 (backend, serial) → 6..16 screens (mostly independent; 7 depends on 5 and pairs with 8; 9 before 10).
