### Task 10: Exercise Details (`_4`)

**Files:**
- Modify: `mobile/src/screens/exercises/ExerciseDetailScreen.tsx` (placeholder from Task 8)
- Reference: `_4/screen.png` + `code.html`

**Interfaces:**
- Consumes: route param `exerciseId`; exercise data via `useExercises` (or a direct supabase fetch by id following the hook pattern if the hook lacks single-fetch).

- [ ] **Step 1: Read design + data model** (`_4/screen.png`, `code.html`, `exercises` columns in `001_initial_schema.sql`, `useExercises`)

- [ ] **Step 2: Build the screen**

Top: video area — if `video_url` matches `YOUTUBE_REGEX` render `react-native-youtube-iframe`, else exercise image; overlay back-chevron button (dark circle). Below: exercise name Montserrat bold 24; favorite heart toggle (local state persisted to AsyncStorage key `favorites:exercises` — no backend table for favorites); badge row (difficulty, muscle group — surfaceHigh pills, uppercase bold labels); "Изведба" section: numbered step-by-step instructions from the exercise's Macedonian instructions field, each step number in a gold circle, body text ArchivoNarrow 16/24. The design's floating "Додади во денешен план" FAB is OMITTED — plans are trainer-managed in this app, so there is no user-facing "add to plan" capability to wire it to; do not fake it.

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; Library → card → details renders video/instructions; compare against `_4/screen.png`.

---

