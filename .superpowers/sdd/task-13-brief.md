### Task 13: Progress (`_7`)

**Files:**
- Modify: `mobile/src/screens/progress/ProgressScreen.tsx`
- Reference: `_7/screen.png` + `code.html`

- [ ] **Step 1: Read design + current screen** (`useProgress`, `useWorkoutStats`, photo handling via `progress_photos` + `expo-image-picker`)

- [ ] **Step 2: Restyle**

Header "Напредок"; lifetime stats row (2 stat cards: вкупно тренинзи, вкупно кг подигнато — from `useWorkoutStats`); weight trend card: current weight large gold, delta badge (green ▼/red ▲), line chart via existing `react-native-chart-kit` with gold line `#FFD700`, transparent bg, no grid clutter; body-fat card same pattern if data exists in `body_measurements` (render only if entries exist); photo gallery section "Фотографии" — horizontal scroll of before/after photo cards with date labels, "+ Додади фотографија" card → existing photo add flow (image picker + upload). Keep all data logic.

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; compare against `_7/screen.png`.

---

