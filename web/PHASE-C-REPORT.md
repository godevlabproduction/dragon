# Coach Web Dashboard — Phase C Report

Programs builder + Meal-plans builder. Mirrors the mobile ProgramBuilder /
ProgramDetail and MealPlanBuilder data operations against the same Supabase
project + trainer RLS. Light, data-dense layout using the Phase A tokens/UI
primitives.

**Build:** `npm run build` (tsc + vite) — **0 errors, full project builds** (no
peer files broke). All Phase C files are type-clean.

---

## Files created (only mine — no shared/Phase files touched)

### Data layer — `src/lib/`
- `programs.ts` — plain async CRUD functions over `programs`, `workouts`,
  `workout_exercises`, plus `listExercises()` for the picker.
  - `listPrograms`, `createProgram`, `updateProgram` (rename/edit), `deleteProgram`
  - `listWorkouts(programId)` (joins `workout_exercises → exercises`, sorted by `order_index`),
    `addWorkout`, `updateWorkout`, `deleteWorkout`
  - `addWorkoutExercise`, `updateWorkoutExercise`, `removeWorkoutExercise`,
    `reorderWorkoutExercises(ordered[])` (writes only rows whose index moved)
  - Types (`Program`, `Workout`, `WorkoutExercise`, `WorkoutWithExercises`, `Exercise`,
    `Difficulty`) declared locally — see "Schema notes".
- `foods.ts` — `searchFoods(query)` (name_mk ilike, ≥2 chars), `listFoods`,
  `createFood`/`updateFood`/`deleteFood` (custom trainer foods, `created_by = coach`),
  `Food` type.
- `mealPlans.ts` — **`useMealPlanBuilder()` hook**, a faithful web port of the mobile
  hook. Returns `plans`, `items`, `itemsFor(planId)`, `loading`, `refetch`,
  `createPlan`, `renamePlan`, `deletePlan`, `duplicatePlan`, `addItem`, `updateItem`,
  `deleteItem`, `copyDay`, `copyDayToAll`, `assign`, `assignToClients`.
  Also exports `MealSlot`, `MEAL_SLOTS`, `MealPlan`, `MealPlanItem`, `WEEKDAYS`,
  `DAYS_FULL_MK`, `DAYS_SHORT_MK`, `AddItemInput`.

### Pages — `src/pages/`
- `ProgramsPage.tsx` (+ `ProgramsPage.css`) — **default export `ProgramsPage`**.
  Master/detail: left = program list (create/rename/delete/select), right = selected
  program's workout cards, each listing its ordered exercises with sets×reps×rest,
  up/down reorder, edit/remove, and a searchable exercise picker to add. Create/edit
  program + workout + exercise in `Modal`s.
- `MealPlansPage.tsx` (+ `MealPlansPage.css`) — **default export `MealPlansPage`**.
  Left = plan list (create/duplicate/rename/delete). Right = **7-weekday × 4-slot grid**
  (Пон–Нед × појадок/ручек/ужина/вечера) in a horizontal-scroll container. Each cell
  lists its meals (name + kcal + macros) with inline edit/delete and an inline add
  editor (Пребарај food-combobox with grams→auto-macros, OR Рачно manual). Add editor
  stays open + clears after each save for fast bulk entry. Per-cell and per-day kcal
  totals shown. Toolbar: copy-day (од→во selects), "На сите денови", "Дуплирај план",
  "Додели на клиенти" (multi-select checklist from `profiles` where `is_trainer=false`
  → `assignToClients`).

---

## Route wiring needed (Phase A owner / App.tsx — I did NOT edit it)
`/programs` and `/meal-plans` routes currently render `PagePlaceholder`. Replace with:
```tsx
import ProgramsPage from './pages/ProgramsPage';
import MealPlansPage from './pages/MealPlansPage';
// <Route path="/programs" element={<ProgramsPage />} />
// <Route path="/meal-plans" element={<MealPlansPage />} />
```
Nav entries + paths already exist in `NAV_ITEMS`.

## Conventions followed
- Coach id from `useAuth().session.user.id` (web AuthContext exposes `session`, not `user`).
- Plain CSS classes + `index.css`/`ui.css` tokens (per-page `*.css` co-located, imported by the page).
- Macedonian copy, no emoji. Weekday 0 = Monday. Numeric inputs normalize `,`→`.` before `Number()`.
- Confirms/prompts via `window.confirm` / `window.prompt` / `window.alert` (admin-appropriate, no extra deps).

## Schema notes / surprises
- Web `src/types/database.ts` (shared with mobile, not mine to edit) has **no** `Food`,
  `MealPlan`, `MealPlanItem`, `MealSlot`, and its `Workout` type carries
  `program_id: string` + `week_number`/`day_number` that the mobile program-workout
  insert path does NOT set. To avoid coupling to those mismatched shapes I declared the
  types I need **locally** inside `programs.ts` / `foods.ts` / `mealPlans.ts`, matching the
  live table columns the mobile screens actually read/write (`workouts`:
  program_id, name, description, estimated_duration_minutes, created_by; no week/day).
- `meal_plan_items.calories` is `NOT NULL DEFAULT 0` — name-only meals store 0 (mirrored).
  `protein_g/carbs_g/fat_g` nullable. Partial unique index enforces one active
  `meal_plan_assignments` per user, so assign deactivates the current active row first.
- `foods` per-100g columns are `kcal_per_100`, `protein_per_100`, `carbs_per_100`,
  `fat_per_100`; seed rows have `created_by = null`.

## Verify
`cd personaltrainer/web && npm run build` → passes, 0 type errors. My five files
(programs.ts, foods.ts, mealPlans.ts, ProgramsPage.tsx, MealPlansPage.tsx) are clean.
