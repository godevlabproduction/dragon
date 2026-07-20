# Programs builder — 2-row layout refactor

## Status
DONE. `npm run build` → 0 errors (only the pre-existing chunk-size warning).

## Goal
Match the meal-plan builder's new layout in the Programs (workout) builder:
- Exercises drag-source sidebar on the RIGHT of the day grid (was on the left).
- 7 weekdays laid out in TWO rows (Понеделник–Четврток, then Петок–Недела) so the
  whole week fits a MacBook Air content width (~1190px) with no horizontal scroll and
  without shrinking the day cells.

## Files changed
- `src/pages/ProgramsPage.tsx`
- `src/pages/ProgramsPage.css`

## What changed

### ProgramsPage.tsx
- The builder still renders one `.pb-builder` flex row, but the week grid now comes
  FIRST and the exercises `<aside className="pb-sidebar">` is the LAST child — so the
  sidebar sits to the RIGHT of the grid (mirrors `.mp-build` → `.mp-foods`).
- The single 7-column `.pb-week` grid was replaced by a `.pb-weeks` flex column that
  renders `.pb-week` twice, mapping over `[PROGRAM_DAYS.slice(0, 4), PROGRAM_DAYS.slice(4)]`
  (row 1 = day_number 1–4, row 2 = day_number 5–7). All DayColumn props/behaviour kept.

### ProgramsPage.css
- `.pb-builder` changed from `display:grid` (`244px minmax(0,1fr)`, sidebar-first) to
  `display:flex; align-items:flex-start`. Grid area (`.pb-weeks`) is `flex:1 1 auto;
  min-width:0`; sidebar is `flex:none`. Stacks vertically under 1000px.
- `.pb-sidebar` given an explicit `width: 244px` (it previously relied on the grid track).
- New `.pb-weeks` flex column (gap between the two rows).
- `.pb-week` changed from `repeat(7, minmax(150px, 1fr))` with `min-width:980px` to
  `repeat(4, minmax(0, 1fr))` — both rows share a 4-column track, so cards keep the same
  comfortable size and row 2 fills the first 3 of its 4 columns. Removed the old
  `.pb-week-scroll` overflow-x wrapper (no more horizontal scroll).

## Preserved functionality
@dnd-kit drag from sidebar into a day, per-day "Додади вежба" picker, inline sets/reps
edit, remove, lazy day-workout creation via day_number, program list
(create/rename/delete/duplicate), rest-day hint, light design + tokens + Macedonian copy.

## Layout math (no horizontal scroll at 1440px)
Content width ≈ 1190px after the 250px nav. Layout is `pb-layout` = `300px` program
list + `pb-builder`. Inside `pb-builder`: 244px sidebar + gaps, leaving the week grid a
4-across track of comfortable cells that fit the middle width with no overflow.
