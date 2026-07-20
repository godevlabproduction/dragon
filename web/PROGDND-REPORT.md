# Programs weekly drag-and-drop builder

## Status
DONE. `npm run build` (tsc + vite) passes with 0 errors. All touched files are type-clean.

## Files changed
- `src/lib/programs.ts` — added `day_number` to `Workout`; added `PROGRAM_DAYS` / `dayLabel`;
  added `getWeeklyWorkouts`, `ensureDayWorkout` (lazy per-day workout), `addExerciseToDay`
  (ensure day → append `workout_exercises` with defaults sets=3, reps='10', rest=60,
  order_index = current count), and `duplicateProgram` (deep-copy program + workouts + exercises).
  Existing program/workout CRUD, `updateWorkoutExercise`, `removeWorkoutExercise` retained.
- `src/pages/ProgramsPage.tsx` — rebuilt as a `@dnd-kit/core` weekly grid: program list
  (create / rename / delete / duplicate) + `DndContext` wrapping an exercises sidebar
  (search + muscle-group filter, `useDraggable` rows) and a 7-day grid (`useDroppable` per day,
  Понеделник…Недела). Inline sets/reps saved on blur (optimistic), per-exercise remove,
  per-day "Додади вежба" picker modal, `DragOverlay` preview.
- `src/pages/ProgramsPage.css` — new sidebar + week-grid styles, kept program-list and modal styles.

## Build-clean
My files (`programs.ts`, `ProgramsPage.tsx`, `ProgramsPage.css`): 0 type errors. Peer-owned
MealPlansPage.tsx / mealPlans.ts / foods.ts untouched.

## Drop behavior
Dragging an exercise from the sidebar onto a weekday column lazily creates that day's `workout`
(named by weekday, `day_number` 1–7) if none exists, then appends a `workout_exercises` row with
default sets/reps at the end of that day; the grid reloads to show it.
