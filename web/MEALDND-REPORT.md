# Meal-plans builder — drag-and-drop foods + multi-meal cells

## Status
Done. `npm run build` passes with 0 errors in the files I touched (tsc + vite build succeed; only the pre-existing >500 kB chunk-size advisory remains, unrelated).

## Files changed
- `src/pages/MealPlansPage.tsx` — added `@dnd-kit/core` wiring: `DndContext` around the whole builder, `FoodsSidebar` (search + scrollable food list), `DraggableFood` (useDraggable rows), `DroppableCell` (useDroppable per weekday×slot), a `DragOverlay` drag preview, drag state + `PointerSensor` (4px activation), and `handleDragStart`/`handleDragEnd`. Restructured the grid area into `.mp-build` (grid + sidebar side by side).
- `src/pages/MealPlansPage.css` — styles for `.mp-build`, `.mp-cell--over` (drop highlight), `.mp-foods*` sidebar, and `.mp-food*` draggable rows / overlay.

## What was NOT changed
- `src/lib/mealPlans.ts` — untouched. The existing `addItem(AddItemInput)` already accepts everything a drop needs (name/calories/macros per weekday+slot with auto sort_order), so no extension was required and the manual form stays compatible.
- `src/lib/foods.ts` — untouched. Uses existing `listFoods()` (all foods) and `searchFoods()` (min 2 chars).

## Feature summary
1. Foods sidebar (right of the grid, sticky, collapses below the grid under 1000px): search box over `foods` (min 2 chars, 250ms debounce) plus the full catalogue when the query is empty. Each row is draggable and shows `name_mk` + `{kcal_per_100} кал/100г`.
2. Each grid cell (weekday×slot) is a droppable; the cell highlights while a food hovers over it. A `DragOverlay` renders a clean drag preview.
3. Multi-meal cells already stacked all items (name + kcal/macros) with per-item edit/delete + `+ Додади` and per-cell / per-day-column kcal totals — preserved as-is.
4. Toolbar (Копирај ден / На сите денови / Дуплирај план / Додели на клиенти) and plan list unchanged and working.
5. Manual add/edit form (`MealEditor`, search-with-grams + manual name/calories/macros, decimal comma tolerated) unchanged.

## Drop behavior (one line)
Dropping a food onto a cell calls `addItem` for that weekday+slot at a default 100 g: name = `"<name_mk> 100 г"`, calories = `round(kcal_per_100)`, and protein/carbs/fat = the per-100 values as-is.
