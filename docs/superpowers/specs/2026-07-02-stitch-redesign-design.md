# Stitch Redesign — FitCoach MK / Dragon Mobile App

**Date:** 2026-07-02
**Source designs:** `~/Downloads/stitch_fitcoach_mk_management_suite/` (10 screens as `code.html` + `screen.png`, plus `fitcoach_mk_identity/DESIGN.md` and `dragon_app_feature_checklist.md`)
**Target:** `personaltrainer/mobile` (React Native / Expo 51, StyleSheet-based, Supabase backend)

## Goal

Redesign all existing mobile screens to match the Stitch "FitCoach MK Identity" design system, and reach full feature parity with the designs — including new nutrition and hydration tracking with real backend support.

## Decisions Made

- **Approach:** theme-first, then screen-by-screen restyle, then new features. App stays working after every step.
- **Nutrition:** simple manual log — meal name + calories, optional protein/carbs/fat. No food database.
- **Hydration:** tap-to-add water counter, +250ml increments, daily total.
- **Readiness score:** dropped. The Home stat grid uses calorie and hydration cards; the readiness slot is reserved for a future widget.
- **No Tailwind/NativeWind:** Stitch HTML is a visual reference only; implementation uses the app's existing StyleSheet patterns.
- **Video call in chat:** decorative icon only, no functionality.
- **No web admin changes.**

## Phase 1: Design Foundation

### Theme (`src/utils/constants.ts`)

- **Colors:** background `#131313`; card surface `#1C1B1B`; elevated/border `#2A2A2A`; highest surface `#353534`; primary gold `#FFD700`; on-primary black `#090909`; text `#FFFFFF`; secondary text `#E5E2E1` (on-surface) and muted variant `#D0C6AB` (on-surface-variant, used for captions/labels); success `#27C96D`; error `#FF4B4B`. Depth via tonal layering + 1px borders, not shadows.
- **Typography:** Montserrat for headlines (already installed; bold, uppercase for hero titles and labels), Archivo Narrow for body/data (add `@expo-google-fonts/archivo-narrow`). Replace `'System'` values in `FONTS` with real family names and load fonts at app start.
- **Radii:** 12px standard for cards/buttons/inputs, 24px for large summary containers, pill (9999) for primary workout actions.
- **Buttons:** minimum 56px height for primary actions.

### Shared components (restyled once)

- `Button` — primary: solid `#FFD700`, black Montserrat bold text, no shadow; secondary: transparent with 2px white border; ghost: white text only.
- `Card` / `StatCard` / `MetricCard` — dark surface + subtle 1px border; large gold Montserrat numbers for key metrics.
- `BottomBar` — 5 tabs (Почетна, Вежби, План, Напредок, Профил), gold active state, matching the Stitch nav.
- `Input` — dark background, 2px bottom border that turns gold on focus.
- Progress bars — track `#2A2A2A`, gold indicator; segmented style for workout sets.
- `PaywallBanner`, `SearchBar`, `ChipTabs`, `Avatar`, `Divider` restyled to match.

## Phase 2: Screens (visual restyle, existing hooks unchanged)

Each screen is matched against its Stitch `screen.png` during implementation.

| # | Stitch | App screen | Notes |
|---|--------|-----------|-------|
| 1 | `_2` Welcome | `auth/WelcomeScreen` | Full-bleed image + dark gradient, logo, gold login / outlined register, value-prop list |
| 2 | `_1` Home Dashboard | `home/HomeScreen` | Greeting header w/ avatar, Premium badge, bell; hero workout card (image bg, 40% overlay, gold play); 2-col stat grid: Калории денес + Хидратација (new features); gold pill "Започни тренинг"; outlined "Дневник на исхрана" → NutritionScreen; weekly bar mini-chart from workout logs |
| 3 | `_3` Library | `exercises/ExercisesScreen` | Search, muscle-group chips, upsell banner, cards w/ difficulty + muscle tags, lock icons for free users |
| 4 | `_4` Exercise Details | new screen if none exists | Video/image player (YouTube iframe), favorite toggle, badges, step-by-step MK instructions |
| 5 | `_5` Workout Plan | `program/ProgramScreen` | Horizontal day selector w/ rest indicators, summary card, Trainer's Note, sets×reps list, gold Start |
| 6 | `_6` Training Execution | `workout/WorkoutExecutionScreen` | Video preview, "Серија X од Y" segmented progress, reps + kg inputs w/ large ± steppers (48px+ hit area), rest countdown w/ pause/skip, gold "Следна серија", ghost finish |
| 7 | `_7` Progress | `progress/ProgressScreen` | Lifetime stats, weight + body-fat trend cards (gold lines), before/after photo gallery, add-photo action |
| 8 | `_8` Chat | `chat/ChatScreen` | Header w/ avatar + live dot + decorative video/info icons; gold user bubbles, dark trainer bubbles; premium paywall overlay for free users |
| 9 | `premium` Paywall | `home/UpgradeScreen` | Hero, Free-vs-Premium comparison, monthly/yearly selector w/ savings badge, gold upgrade CTA, cancel-anytime note. RevenueCat wiring unchanged |
| 10 | `_9` Profile | `profile/ProfileScreen` | Avatar w/ premium badge, quick stats, settings menu, logout, app version |

## Phase 3: New Features & Backend

### Migration `supabase/migrations/002_nutrition_hydration.sql`

Both tables RLS-protected (users access only their own rows):

```sql
nutrition_entries: id uuid pk, user_id uuid → auth.users, name text not null,
  calories int not null, protein_g numeric null, carbs_g numeric null,
  fat_g numeric null, eaten_at date not null default current_date,
  created_at timestamptz default now()

water_intake: id uuid pk, user_id uuid → auth.users, amount_ml int not null,
  logged_at date not null default current_date, created_at timestamptz default now()
```

Each water tap inserts a row (+250ml default); undo deletes the last row.

### Mobile

- **`NutritionScreen`** (Дневник на исхрана, pushed from Home): today's calorie total header; today's entries list (thin dividers); delete entries; add-entry form (name, calories, optional macros) with gold-focus inputs; simple previous-day navigation.
- **Hydration on Home:** today's total in liters; tap opens inline stepper — +250ml per tap, undo last.
- **Hooks:** `useNutrition`, `useHydration`, following existing hook patterns (Supabase queries, loading/error state, offline-aware where practical).
- Home's Калории денес card reads today's nutrition total.

## Error Handling & Verification

- Reuse existing `ErrorMessage`, `EmptyState`, `LoadingSpinner` patterns on all screens.
- No test infrastructure exists in the mobile app; verification is manual via Expo, comparing each screen against its Stitch `screen.png`.

## Out of Scope

- Readiness score computation or UI
- Video calling
- Food database / external nutrition APIs
- Web admin changes
- Git operations (user manages version control)
