### Task 11: Workout Plan (`_5`)

**Files:**
- Modify: `mobile/src/screens/program/ProgramScreen.tsx`
- Reference: `_5/screen.png` + `code.html`

- [ ] **Step 1: Read design + current screen** (`_5/screen.png`, `code.html`, current file, `useWeeklyPlan`)

- [ ] **Step 2: Restyle**

Header "План"; horizontal day selector (7 pills from `DAYS_OF_WEEK_SHORT_MK`; selected = gold bg + black text; workout days show a small dot, rest days muted); selected-day content: rest day → rest card ("Ден за одмор" + muted copy); workout day → summary card (24px radius, workout title Montserrat bold, duration + exercise count meta row), "Забелешка од тренерот" card (if the plan has trainer notes field — check `weekly_plans`/`workout_days` schema; render only if data exists) with Dragan's avatar + note in ArchivoNarrow; exercise list (each row: thumbnail, name, "4 × 12" sets×reps in gold bodyBold, divider between rows); gold pill "Започни тренинг" → existing `WorkoutExecution` navigation.

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; compare against `_5/screen.png`.

---

