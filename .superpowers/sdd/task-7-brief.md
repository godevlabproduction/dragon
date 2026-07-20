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

