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

