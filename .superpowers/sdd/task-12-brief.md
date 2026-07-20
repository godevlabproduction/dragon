### Task 12: Training Execution (`_6`)

**Files:**
- Modify: `mobile/src/screens/workout/WorkoutExecutionScreen.tsx`
- Modify: `mobile/src/navigation/AppNavigator.tsx` (set `headerShown: false` for WorkoutExecution; screen renders its own header)
- Reference: `_6/screen.png` + `code.html`

- [ ] **Step 1: Read design + current screen** (this screen has the most logic — timer, sets, logging; preserve ALL behavior, restyle only)

- [ ] **Step 2: Restyle**

Own dark header (X/close + workout name + progress). Current exercise video/image preview card; "Серија X од Y" with segmented progress bar (Y segments, completed = gold, current = gold outline, rest = surfaceHigh); reps + weight (кг) inputs as large numeric steppers — value Montserrat bold 32 centered, ± round buttons ≥48px hit area (surfaceHigh bg, white icon); rest timer view: huge countdown Montserrat ExtraBold, circular gold progress, "Пауза" and "+10с"/"Прескокни 10с" controls per design; gold pill "Следна серија"; ghost "Заврши тренинг". Keep existing workout-logging logic (`workout_logs` writes) untouched.

- [ ] **Step 3: Verify** — `npx tsc --noEmit`; run a workout in Expo end-to-end (start → log sets → rest timer → finish) and confirm logs still save; compare against `_6/screen.png`.

---

