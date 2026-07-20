# Customizable Home ("decorate your Home")

**Date**: 2026-07-17
**Status**: Approved by Filip
**Scope**: Turn the Home tab into a Samsung-Health-style customizable dashboard: 10 cards the user can show/hide and drag-reorder, layout saved per-user to the Supabase profile.

## Decisions
- **10 cards**, each toggleable + reorderable: `workout` (Денешен тренинг), `calories` (Калории денес), `hydration` (Хидратација), `macros` (Макроси), `weight` (Тежина), `streak` (Серија & ниво), `weekly` (Неделен напредок), `mealplan` (Оброци денес), `records` (Рекорди), `measurements` (Мерења).
- **Edit model**: show/hide toggle + true drag-reorder (react-native-reanimated + react-native-draggable-flatlist).
- **Persistence**: new `profiles.home_layout JSONB` column (ordered `[{key, visible}]`); syncs across devices.
- Standalone quick-action buttons removed — their actions live in the relevant cards.

## Data model
- `profiles.home_layout JSONB` nullable. Value = ordered array `[{ "key": string, "visible": boolean }]`; array order = display order.
- Null → `DEFAULT_HOME_LAYOUT`: all 10 keys present, visible = true for `workout, calories, hydration, macros, weekly`, false for the rest.
- **Merge-on-read** (`resolveLayout(saved)`): start from saved order; append any registry key missing from it as `{visible:false}`; drop keys not in the registry. Future-proofs new cards.

## Components / files
- `src/components/home/homeCards.tsx` — registry `HOME_CARDS: { key: HomeCardKey; label: string; icon: LucideIcon; Component: React.FC }[]`, plus `DEFAULT_HOME_LAYOUT` and `HomeCardKey` union. Single source of truth.
- `src/components/home/cards/*.tsx` — 10 compact card components, each pulls its own hook and taps through to its full screen:
  - `WorkoutCard` (today's workout hero + start CTA), `CaloriesCard`, `HydrationCard` (inline +250мл), `MacrosCard` (П/Ј/М bars), `WeightCard` (TrendLineChart mini + latest/delta), `StreakCard` (streak + level/XP), `WeeklyCard` (7 bars), `MealPlanCard` (today's plan items + check-off count), `RecordsCard` (top PRs), `MeasurementsCard` (latest + delta). Reuse existing hooks/components (TrendLineChart, gamification utils, usePrs, useMeasurements, useMealPlan, useHydration, useNutrition, useProgress, useWeeklyPlan).
- `src/hooks/useHomeLayout.ts` — `{ layout: {key,visible}[], visibleCards, save(next), loading }`. Reads `profile.home_layout`, applies `resolveLayout`, `save` upserts to profiles + `refreshProfile()`.
- `src/screens/home/HomeScreen.tsx` — rewritten: renders `visibleCards` in order via the registry Components; "Уреди почетна" button at bottom → navigate('HomeEdit').
- `src/screens/home/HomeEditScreen.tsx` — new stack screen: `DraggableFlatList` over the full resolved layout; each row = drag handle + icon + label + show/hide `Switch`. Header Зачувај/Откажи; Зачувај calls `save`.
- Navigation: add `HomeEdit` to `RootStackParamList` + register in `AppNavigator`.
- Types: add `home_layout?: HomeLayoutItem[] | null` to `Profile` (database.ts) and AuthContext's local Profile.

## One-time setup
- `npx expo install react-native-reanimated react-native-draggable-flatlist`
- Create `mobile/babel.config.js`: `presets: ['babel-preset-expo']`, `plugins: ['react-native-reanimated/plugin']` (plugin MUST be last).
- Wrap app root in `App.tsx` with `<GestureHandlerRootView style={{flex:1}}>`.
- Metro cache clear (`npx expo start -c`) after.

## SQL
`supabase/phase2d_home_layout.sql` (re-runnable): `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS home_layout JSONB;`. Applied via management API.

## Constraints
- NO git. Macedonian copy, no emoji. COLORS/FONTS tokens; glass/blur design system. 360×800. tsc must stay 0 errors (currently 0). Expo Go + TestFlight compatible.

## Testing
- SQL applied (idempotent). tsc clean. Manual at 360: cards render; edit mode drag + toggle; Зачувај persists; reopen app → layout restored from profile; new user gets default; hidden card disappears from Home.

## Out of scope
Per-card settings, resizing cards, coach-configured client Home, widget/lockscreen.
