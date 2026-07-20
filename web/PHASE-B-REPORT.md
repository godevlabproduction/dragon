# Coach Web Dashboard — Phase B Report

Clients, Client-detail, and Exercises. Built on the Phase A foundation (tokens,
UI primitives, AppShell, OTP auth, trainer guard) against the live Supabase
project `orvynqqtcanhefrimium`. Macedonian UI, clean light data-dense design.

## Files created (only these — no shared/other-phase files touched)

| File | Exports |
|------|---------|
| `src/lib/clients.ts` | `useClients`, `useClientDetail`, `assignProgram`, `assignMealPlan`, `unassignMealPlan`, `saveCoachNote`, plus types + `currentWeekBounds`, `localDateString`, `photoTypeLabel`, `MEASUREMENT_FIELDS` |
| `src/lib/exercises.ts` | `useExercises` (with `createExercise`/`updateExercise`/`deleteExercise`), `MUSCLE_GROUPS_MK`, `DIFFICULTY_OPTIONS`, `difficultyLabel`, types |
| `src/pages/ClientsPage.tsx` | default export **`ClientsPage`** |
| `src/pages/ClientDetailPage.tsx` | default export **`ClientDetailPage`** |
| `src/pages/ExercisesPage.tsx` | default export **`ExercisesPage`** |

## Route wiring needed (in `src/App.tsx` — NOT edited by me)

```tsx
import ClientsPage from './pages/ClientsPage';
import ClientDetailPage from './pages/ClientDetailPage';
import ExercisesPage from './pages/ExercisesPage';

// replace the two PagePlaceholder routes + add the detail route:
<Route path="/clients" element={<ClientsPage />} />
<Route path="/clients/:id" element={<ClientDetailPage />} />   {/* NEW path */}
<Route path="/exercises" element={<ExercisesPage />} />
```

`/clients/:id` is a new path (not in `NAV_ITEMS`) — it just needs a `<Route>`, no
nav entry. ClientsPage rows navigate to it via `useNavigate`.

## What each page does

- **ClientsPage** — `profiles` where `is_trainer=false`, ordered by `full_name`.
  Searchable table (name, email/username, last-workout label, active-program
  badge, active-meal-plan badge). Row click → `/clients/:id`. Program/meal
  "active" is derived per-client in one batched query set (this week's
  `weekly_plans` by `start_date`, active `meal_plan_assignments`).
- **ClientDetailPage** — header + "Прати порака" (navigates to
  `/messages?client=:id` — button only, chat is a later phase). Program card
  (assign/replace from `programs` → creates `weekly_plans` + 7 `workout_days`,
  Mon/Wed/Fri = day numbers 1/3/5 carry workouts, rest are rest days; week 1,
  current Mon–Sun local dates) + editable weekly coach note
  (`weekly_plans.coach_notes`). Meal-plan card (assign/replace/remove from
  `meal_plans`, weekly compliance eaten/planned). Progress: recharts weight
  line chart + delta, latest body measurements with deltas, progress-photo grid
  (signed URLs from the private `progress-photos` bucket, 1h expiry), PR list
  (`get_prs`). Recent workouts (`workout_logs` + total kg from
  `workout_log_exercises.sets_completed`).
- **ExercisesPage** — `exercises` table (name mk/en, muscle-group badges,
  difficulty, "бесплатна" starter badge). Search + muscle-group `<select>`
  filter. Create/edit in a `Modal` form; delete with `window.confirm`. Splits
  the single "Видео URL" field into `youtube_url` vs `video_url` per the DB
  CHECK (direct `.mp4`/`r2.dev` → `video_url`, else `youtube_url`); FK-violation
  (23503) on delete surfaces the "used in a workout" message.

## Conventions / mirrored logic

- Program assignment mirrors mobile `TrainerClientDetailScreen`
  (`WORKOUT_DAY_NUMBERS = [1,3,5]`, `DAYS_OF_WEEK_MK`, replace = delete old plan
  then insert).
- Meal compliance mirrors mobile `useMealPlanBuilder.complianceFor`: planned =
  active plan's `meal_plan_items` with `weekday <= todayWd`, eaten =
  `nutrition_entries` this week with `meal_plan_item_id` in those. Weekday is
  Monday=0.
- Meal assign deactivates the current active assignment before inserting (the
  one-active-per-user unique index).
- Dates: local `YYYY-MM-DD` strings (no UTC shift).
- `get_prs` numerics coerced with `Number()` (RPC can return NUMERIC as string).

## Schema notes / surprises
- None. All tables/columns/RPCs matched the mobile app's usage
  (`weekly_plans`, `workout_days`, `programs`, `workouts`,
  `workout_logs`, `workout_log_exercises`, `meal_plans`, `meal_plan_items`,
  `meal_plan_assignments.is_active`, `nutrition_entries.meal_plan_item_id`,
  `progress_entries`, `body_measurements`, `progress_photos.storage_path`,
  `exercises`, `get_prs`). Types kept local in the lib files (not added to the
  shared `src/types/database.ts`) to avoid coupling with other phases.

## Build
- `npx tsc --noEmit` → **0 errors in my 5 files** (clients.ts, exercises.ts,
  ClientsPage, ClientDetailPage, ExercisesPage).
- The only repo-wide tsc error is `src/pages/ProgramsPage.tsx(144,13)` — a
  peer's file, not mine.
